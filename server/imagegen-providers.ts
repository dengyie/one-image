import { lookup as dnsLookup } from 'node:dns/promises'
import { isIP } from 'node:net'
import { Agent } from 'undici'
import type { ImagegenProviderConfig, ImagegenModelSpec } from './imagegen-config'
import { sniffBase64Image } from './image-meta'

// - "openai-images": POST {baseUrl}/images/generations — OpenAI gpt-image-*,
//   xAI grok-2-image*, and OpenAI-compatible aggregators (new-api etc., which
//   also front Gemini/DALL-E style models). With a reference image the call
//   moves to POST {baseUrl}/images/edits (multipart, or the per-model
//   `editsStyle` JSON dialect).
// - "openai-chat-image": POST {baseUrl}/chat/completions — models an
//   aggregator only exposes on its chat surface and that answer with the
//   produced file inside the message (markdown/`images[]`), e.g. xAI
//   grok-imagine-* behind new-api. A reference image becomes a multimodal
//   message part.
// - "gemini": POST {baseUrl}/v1beta/models/{model}:generateContent — Google
//   Generative Language API image-out models, direct or behind a gateway. A
//   reference image becomes an `inlineData` part; the reply's image arrives as
//   an `inlineData` part (native Google) or as a markdown data:/http URL inside
//   a text part (gateway envelope), and both are accepted.
// - "openai-chat-video" (per-model dialect only): same chat surface, but the
//   message carries the produced *video* (markdown link, `<video src>`); the
//   route returns the raw bytes. Video never flows through the image result
//   path — generateVideo() is a separate entry point with its own route.
//
// Image-to-image is only offered for models whose spec says `edit`, because a
// model that does not accept pixels answers with a text refusal or a 5xx only
// after the upstream was paid for.

export interface GeneratedImage {
  mimeType: string
  base64: string
  // Read from the returned container, never from the requested `size`: models
  // routinely ignore it (gpt-image answered 1254×1254 for 1024×1024), and
  // reporting the request back would be a lie.
  width?: number
  height?: number
}

export interface ImageInput {
  mimeType: string
  base64: string
}

export interface ImagegenParams {
  model: string
  prompt: string
  n: number
  size?: string
  // Image-to-image reference. Only models the operator listed in `editModels`
  // ever receive one; the route rejects the rest before any upstream spend.
  image?: ImageInput
}

export interface ImagegenResult {
  images: GeneratedImage[]
  revisedPrompt?: string
  // Requested images that no fan-out call produced (already counted as spend).
  failed?: number
}

/** A finished video: raw bytes plus the container type we actually sniffed. */
export interface VideoGenResult {
  mimeType: string
  bytes: Buffer
}

export class ImagegenUpstreamError extends Error {
  readonly status: number
  readonly upstreamStatus: number

  constructor(message: string, upstreamStatus: number, status: number) {
    super(message)
    this.name = 'ImagegenUpstreamError'
    this.upstreamStatus = upstreamStatus
    this.status = status
  }
}

const MAX_IMAGE_BYTES = 32 * 1024 * 1024
// Videos are a different order of magnitude from the images this server had
// carried so far; the cap still has to leave headroom under any proxy in the
// path, and a generated clip is minutes at most.
const MAX_VIDEO_BYTES = 64 * 1024 * 1024
// base64 inflates by 4/3, so 32 MiB of image ≈ 44 MB of characters.
const MAX_B64_JSON_LENGTH = 44_000_000

function truncate(text: string, max: number): string {
  return text.length <= max ? text : `${text.slice(0, max)}…`
}

// The download URL comes from the upstream response body, i.e. from data an
// upstream operator does not fully control (aggregators echo model-provider
// URLs). Guard the server-side fetch: https for anything that leaves the
// operator's own host, no loopback/private hosts, and the provider key must
// never travel to a host other than the configured baseUrl.
export function assertSafeImageUrl(rawUrl: string, provider: ImagegenProviderConfig, kind: '图片' | '视频' = '图片'): URL {
  let url: URL
  try {
    url = new URL(rawUrl)
  } catch {
    throw new ImagegenUpstreamError(`上游返回的${kind}地址无法解析`, 0, 502)
  }
  const sameHost = url.host === new URL(provider.baseUrl).host
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && sameHost)) {
    throw new ImagegenUpstreamError(`上游返回了不被允许的${kind}地址（${url.protocol}//${url.host}）`, 0, 502)
  }
  if (isPrivateHost(url.hostname)) {
    throw new ImagegenUpstreamError(`上游返回了指向内网/回环地址的${kind}链接，已拒绝`, 0, 502)
  }
  return url
}

// WHATWG URL keeps brackets on IPv6 hostnames and normalizes mapped v4 to
// hex (https://[::ffff:127.0.0.1]/ -> "[::ffff:7f00:1]"), so the guard has to
// strip brackets and understand v6 forms instead of string-matching the
// dotted shape.
export function isPrivateHost(hostname: string): boolean {
  const host = hostname.toLowerCase().startsWith('[')
    ? hostname.toLowerCase().slice(1, hostname.toLowerCase().length - 1)
    : hostname.toLowerCase()
  if (host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.internal')) return true
  if (host.includes(':')) return isPrivateV6(host)
  if (host === '0.0.0.0') return true
  const v4 = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/)
  if (v4) return isPrivateV4Octets(Number(v4[1]), Number(v4[2]))
  // Kubernetes cluster-internal names and mDNS — unresolvable on the public
  // internet, so a public upstream has no legitimate reason to return them.
  if (host.endsWith('.svc') || host.endsWith('.cluster.local') || host.endsWith('.local')) return true
  // A dot-less single-label name has no TLD and can only resolve through the
  // server's own DNS search suffix — i.e. into the intranet.
  if (!host.includes('.')) return true
  return false
}

function isPrivateV4Octets(a: number, b: number): boolean {
  if (a === 127 || a === 10 || a === 0 || a === 169 || a === 192) return true
  if (a === 172 && b >= 16 && b <= 31) return true
  return a >= 224
}

function isPrivateV6(host: string): boolean {
  if (host === '::' || host === '::1') return true
  if (/^fe[89ab][0-9a-f]?:/.test(host)) return true
  if (host.startsWith('fc') || host.startsWith('fd')) return true
  // NAT64 well-known prefix (64:ff9b::/96 & 64:ff9b:1::/48)
  if (host.startsWith('64:ff9b:')) return true
  // IPv4-mapped (::ffff:...) and IPv4-translated (::ffff:0:...)
  const mappedPrefix = host.startsWith('::ffff:0:') ? '::ffff:0:' : host.startsWith('::ffff:') ? '::ffff:' : null
  if (mappedPrefix) {
    const tail = host.slice(mappedPrefix.length)
    if (tail.includes('.')) return isPrivateHost(tail)
    const groups = tail.split(':')
    if (groups.length === 2) {
      const hi = Number.parseInt(groups[0], 16)
      const lo = Number.parseInt(groups[1], 16)
      if (Number.isFinite(hi) && Number.isFinite(lo)) {
        return isPrivateV4Octets((hi >> 8) & 255, hi & 255)
      }
    }
  }
  return false
}

export async function assertResolvedHostPublic(
  url: URL,
  provider: ImagegenProviderConfig,
  kind: '图片' | '视频' = '图片',
  lookupImpl: (hostname: string, options: { all: true }) => Promise<{ address: string }[]> = dnsLookup,
): Promise<void> {
  const rawHost = url.hostname.toLowerCase()
  const host = rawHost.startsWith('[') && rawHost.endsWith(']') ? rawHost.slice(1, -1) : rawHost
  if (!host || isIP(host) !== 0) return
  const baseOrigin = new URL(provider.baseUrl).origin
  const mediaOrigin = provider.mediaOrigin ? new URL(provider.mediaOrigin).origin : null
  if (url.origin === baseOrigin || (mediaOrigin && url.origin === mediaOrigin)) return
  try {
    const records = await lookupImpl(host, { all: true })
    for (const record of records) {
      if (isPrivateHost(record.address)) {
        throw new ImagegenUpstreamError(`上游返回的${kind}地址解析到了内网/回环地址，已拒绝`, 0, 502)
      }
    }
  } catch (err) {
    if (err instanceof ImagegenUpstreamError) throw err
    // Let proxy-only DNS environments or downstream fetch handle resolution errors.
  }
}

// The AbortSignal caps upstream time, not bytes: a hostile or broken upstream
// streaming gigabytes inside one timeout window would otherwise OOM the
// process through arrayBuffer()/json()/text(). Every upstream body read goes
// through these caps.
const MAX_UPSTREAM_JSON_BYTES = 64 * 1024 * 1024
const MAX_UPSTREAM_ERROR_BYTES = 64 * 1024

// Streams the body under a hard byte cap; returns an empty buffer when the
// cap trips (callers decide whether that is an error or a truncated error
// message).
async function readBodyCapped(
  response: Response,
  capBytes: number,
  options?: { allowPartialOnError?: boolean }
): Promise<Buffer> {
  const rawLength = response.headers.get('content-length')
  const declaredLength = rawLength !== null && rawLength.trim() !== '' ? Number(rawLength) : NaN
  if (Number.isFinite(declaredLength) && declaredLength > capBytes) {
    void response.body?.cancel().catch(() => {})
    return Buffer.alloc(0)
  }
  const body = response.body
  if (!body) return Buffer.alloc(0)
  const chunks: Buffer[] = []
  let total = 0
  try {
    for await (const chunk of body as unknown as AsyncIterable<Uint8Array>) {
      total += (chunk as Uint8Array).byteLength
      if (total > capBytes) {
        await body.cancel().catch(() => {})
        return Buffer.alloc(0)
      }
      chunks.push(Buffer.from(chunk as Uint8Array))
    }
  } catch (err) {
    if (!options?.allowPartialOnError) throw err
    // Partial read for best-effort upstream error reporting only.
  }
  return Buffer.concat(chunks)
}

async function readUpstreamError(response: Response): Promise<string> {
  const text = (await readBodyCapped(response, MAX_UPSTREAM_ERROR_BYTES, { allowPartialOnError: true })).toString('utf8')
  try {
    const parsed = JSON.parse(text) as { error?: { message?: string } | string; message?: string }
    if (typeof parsed.error === 'string') return truncate(parsed.error, 300)
    const message = parsed.error?.message ?? parsed.message
    if (typeof message === 'string' && message.length > 0) return truncate(message, 300)
  } catch {
    // fall through to raw text
  }
  return truncate(text, 300) || `HTTP ${response.status}`
}

function clientStatusFor(upstreamStatus: number): number {
  // Upstream 4xx is normalized to 502: model-level errors (unsupported size,
  // unknown upstream model) are not something the client can fix, and the
  // operator's key/quota wording must not become a client-facing contract.
  // Only 429 propagates so clients can back off.
  if (upstreamStatus === 429) return 429
  return 502
}

// Media downloads throw on cap trips; the message names the surface's limit.
async function readMediaWithCap(response: Response, capBytes: number, message: string): Promise<Buffer> {
  const bytes = await readBodyCapped(response, capBytes)
  if (bytes.byteLength === 0 || bytes.byteLength > capBytes) {
    throw new ImagegenUpstreamError(message, 0, 502)
  }
  return bytes
}

// Chat-dialect replies carry inline base64 media, so the cap is the video
// ceiling; a tripped cap parses as null and surfaces as "nothing usable".
async function readJsonCapped(response: Response): Promise<unknown> {
  const text = (await readBodyCapped(response, MAX_UPSTREAM_JSON_BYTES)).toString('utf8')
  if (text.length === 0) return null
  try {
    return JSON.parse(text)
  } catch {
    return null
  }
}

// The operator's outbound path to the gateway (a proxy tunnel on the deploy
// host) intermittently drops connection *establishment*: TLS EOF,
// ConnectTimeout, ETIMEDOUT. Those failures happen before any bytes reach the
// upstream, so the request was neither processed nor billed there — one
// immediate retry is safe (no double generation, no double spend) and covers
// the repeatedly observed "transient, passes on retry" pattern. Real upstream
// errors arrive as HTTP responses and are never retried. ECONNRESET and
// "Other side closed" are deliberately NOT retried: they can fire mid-response
// after the upstream has already generated and billed, and re-issuing would
// double-spend the user.
function isConnectPhaseFailure(err: unknown): boolean {
  if (!(err instanceof TypeError)) return false
  const cause = (err as { cause?: unknown }).cause
  const text = `${err.message} ${cause instanceof Error ? `${cause.name}: ${cause.message}` : ''}`
  return /ConnectTimeoutError|socket disconnected before secure TLS|ECONNREFUSED|ETIMEDOUT|ENOTFOUND|connect timeout/i.test(text)
}

// A media origin or private/mesh baseUrl must be reached directly. The server
// sets a global ProxyAgent from HTTPS_PROXY for its public upstreams, and
// routing private/loopback hosts through that proxy depends on the proxy's own
// policy (or fails outright) — so private hosts get their own direct agent.
const directDispatcher = new Agent({ connectTimeout: 30_000 })

function withPrivateDirectDispatcher(url: string, init: RequestInit): RequestInit {
  let parsed: URL
  try {
    parsed = new URL(url)
  } catch {
    return init
  }
  if (!isPrivateHost(parsed.hostname)) return init
  if ((init as { dispatcher?: unknown }).dispatcher !== undefined) return init
  return { ...init, dispatcher: directDispatcher } as RequestInit & { dispatcher?: Agent }
}

async function upstreamFetch(fetchImpl: typeof fetch, url: string, init: RequestInit): Promise<Response> {
  const effectiveInit = withPrivateDirectDispatcher(url, init)
  try {
    return await fetchImpl(url, effectiveInit)
  } catch (err) {
    if (!isConnectPhaseFailure(err)) throw err
  }
  return fetchImpl(url, effectiveInit)
}

// Fan-out concurrency for the one-image-per-call dialects. Above this, extra
// parallel calls add upstream pressure without shortening the wall clock, and
// n itself is capped at 4 by the route.
const FANOUT_LIMIT = 3

const MAX_MEDIA_REDIRECTS = 5

async function fetchMediaWithSafeRedirects(
  initialUrl: URL,
  provider: ImagegenProviderConfig,
  kind: '图片' | '视频',
  signal: AbortSignal,
  fetchImpl: typeof fetch
): Promise<Response> {
  const baseOrigin = new URL(provider.baseUrl).origin
  const mediaOrigin = provider.mediaOrigin ? new URL(provider.mediaOrigin).origin : null
  const isConfiguredOrigin = (url: URL): boolean =>
    (url.protocol === 'https:' || url.protocol === 'http:') &&
    (url.origin === baseOrigin || (mediaOrigin !== null && url.origin === mediaOrigin))
  let currentUrl = initialUrl
  for (let hop = 0; hop <= MAX_MEDIA_REDIRECTS; hop++) {
    // Caller already validated `initialUrl` via `resolveMediaUrl` (which allows
    // configured private/mesh `baseUrl` & `mediaOrigin`); external URLs also
    // verify DNS resolution before connecting to block DNS-rebinding/wildcard SSRF.
    if (fetchImpl === globalThis.fetch) {
      await assertResolvedHostPublic(currentUrl, provider, kind)
    }
    const apiKey = currentUrl.origin === baseOrigin ? provider.apiKey : null
    const response = await upstreamFetch(fetchImpl, currentUrl.toString(), {
      headers: apiKey ? { Authorization: `Bearer ${apiKey}` } : {},
      redirect: 'manual',
      signal,
    })
    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get('location')
      if (!location) return response
      void response.body?.cancel().catch(() => {})
      let nextUrl: URL
      try {
        nextUrl = new URL(location, currentUrl)
      } catch {
        throw new ImagegenUpstreamError(`上游返回的重定向${kind}地址无法解析`, 0, 502)
      }
      currentUrl = isConfiguredOrigin(nextUrl)
        ? nextUrl
        : assertSafeImageUrl(nextUrl.toString(), provider, kind)
      continue
    }
    return response
  }
  throw new ImagegenUpstreamError(`下载生成${kind}失败：重定向次数过多`, 0, 502)
}

async function fetchImageBytes(url: URL, provider: ImagegenProviderConfig, signal: AbortSignal, fetchImpl: typeof fetch): Promise<GeneratedImage> {
  const response = await fetchMediaWithSafeRedirects(url, provider, '图片', signal, fetchImpl)
  if (!response.ok) {
    if (response.status === 401 || response.status === 403) {
      throw new ImagegenUpstreamError(`下载生成结果失败：上游媒体链接拒绝访问（HTTP ${response.status}）`, response.status, 502)
    }
    throw new ImagegenUpstreamError(`下载生成结果失败：HTTP ${response.status}`, response.status, 502)
  }
  const buffer = await readMediaWithCap(response, MAX_IMAGE_BYTES, '生成结果超过 32MB 上限')
  return withImageMeta(buffer.toString('base64'), mimeOf(response.headers.get('content-type')))
}

function mimeOf(contentType: string | null | undefined): string {
  const mime = contentType?.split(';')[0]?.trim() ?? ''
  return mime.startsWith('image/') ? mime : 'image/png'
}

// Video download path: same guards as the image one, a larger byte ceiling and
// a container-sniffed mime instead of image dimensions.
async function fetchVideoBytes(url: URL, provider: ImagegenProviderConfig, signal: AbortSignal, fetchImpl: typeof fetch): Promise<VideoGenResult> {
  const response = await fetchMediaWithSafeRedirects(url, provider, '视频', signal, fetchImpl)
  if (!response.ok) {
    throw new ImagegenUpstreamError(`下载生成视频失败：HTTP ${response.status}`, response.status, 502)
  }
  // A misrouted model or a chatty reply can hand back an image where the clip
  // should be. Fail loudly before reading the body: wrapping PNG bytes as
  // video/mp4 would bill the user for an unplayable file with no explanation.
  const declaredType = response.headers.get('content-type')?.split(';')[0]?.trim() ?? ''
  if (declaredType.startsWith('image/')) {
    throw new ImagegenUpstreamError('上游返回的不是视频而是图片', 0, 502)
  }
  const buffer = await readMediaWithCap(response, MAX_VIDEO_BYTES, '生成视频超过 64MB 上限')
  return { mimeType: sniffVideoMime(buffer, response.headers.get('content-type')), bytes: buffer }
}

function decodeVideoDataUrl(ref: string): VideoGenResult {
  const match = ref.match(/^data:([^;,]+)?(;base64)?,(.*)$/is)
  if (!match || !match[2]) {
    throw new ImagegenUpstreamError('上游返回了无法解码的内联视频', 0, 502)
  }
  const mimeType = match[1] ?? ''
  // Inline base64 in a video reply is an image unless proven otherwise;
  // guessing a container for unlabeled bytes would hand the player image
  // data as video/mp4.
  if (!mimeType.startsWith('video/')) {
    throw new ImagegenUpstreamError('上游返回的不是视频而是图片', 0, 502)
  }
  const bytes = Buffer.from(match[3].replace(/\s+/g, ''), 'base64')
  if (bytes.byteLength > MAX_VIDEO_BYTES) {
    throw new ImagegenUpstreamError('生成视频超过 64MB 上限', 0, 502)
  }
  return { mimeType: sniffVideoMime(bytes, mimeType), bytes }
}

// Video containers carry their type in the bytes (mp4 `ftyp` box, webm EBML
// magic), which is more trustworthy than an aggregator's Content-Type. The
// header only wins when the bytes are neither.
export function sniffVideoMime(buffer: Buffer, contentType: string | null | undefined): string {
  if (buffer.length > 8 && buffer.toString('latin1', 4, 8) === 'ftyp') return 'video/mp4'
  if (buffer.length > 4 && buffer[0] === 0x1a && buffer[1] === 0x45 && buffer[2] === 0xdf && buffer[3] === 0xa3) return 'video/webm'
  const mime = contentType?.split(';')[0]?.trim() ?? ''
  if (mime.startsWith('video/')) return mime
  return 'video/mp4'
}

// Every adapter funnels its result through here so the reported size is the
// size of the bytes we are actually handing back. The container wins over the
// declared mime as well: `b64_json` has no content-type, and a few upstreams
// label a JPEG as PNG.
function withImageMeta(base64: string, declaredMime: string): GeneratedImage {
  const meta = sniffBase64Image(base64)
  return {
    mimeType: meta?.mimeType ?? declaredMime,
    base64,
    ...(meta ? { width: meta.width, height: meta.height } : {}),
  }
}

/**
 * Runs `task` for 0..count-1 with at most `limit` in flight and never rejects.
 * A settled array keeps input order, which matters for multi-image batches.
 */
async function mapConcurrent<T>(
  count: number,
  limit: number,
  task: (index: number) => Promise<T>,
): Promise<PromiseSettledResult<T>[]> {
  const results: PromiseSettledResult<T>[] = new Array(count)
  let cursor = 0
  const worker = async (): Promise<void> => {
    for (;;) {
      const index = cursor++
      if (index >= count) return
      try {
        results[index] = { status: 'fulfilled', value: await task(index) }
      } catch (reason) {
        results[index] = { status: 'rejected', reason }
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, count) }, worker))
  return results
}

/**
 * Fan-out for the dialects that produce one file per call. Parallel calls keep
 * n=4 inside the ~100s edge budget (one slow call would otherwise multiply the
 * wall clock), and allSettled keeps the successes when one call fails — the
 * operator already paid for them. `failed` is what is missing from the request,
 * not the number of rejected calls, so it reads correctly in the UI.
 */
async function collectFanOut(
  count: number,
  limit: number,
  task: (index: number) => Promise<GeneratedImage[]>,
): Promise<ImagegenResult> {
  const settled = await mapConcurrent(count, limit, task)
  const images: GeneratedImage[] = []
  let firstError: unknown
  for (const result of settled) {
    if (result.status === 'fulfilled') images.push(...result.value)
    else firstError ??= result.reason
  }
  const capped = images.slice(0, count)
  if (capped.length === 0) {
    throw firstError ?? new ImagegenUpstreamError('上游返回中没有图片数据', 0, 502)
  }
  const failed = count - capped.length
  return failed > 0 ? { images: capped, failed } : { images: capped }
}

// Aggregators that front a self-hosted backend hand back the file URL from
// that backend's point of view — "*my* localhost:8000" — which resolves to
// nothing for the caller. When the operator declared where the backend is
// actually reachable, re-point it there. Only the path and query survive: the
// origin comes from operator config, never from the response, so a bad or
// hostile upstream cannot steer the fetch to a host of its choosing.
export function resolveMediaUrl(rawUrl: string, provider: ImagegenProviderConfig, kind: '图片' | '视频' = '图片'): URL {
  let url: URL
  try {
    url = new URL(rawUrl)
  } catch {
    throw new ImagegenUpstreamError(`上游返回了无法解析的${kind}地址`, 0, 502)
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new ImagegenUpstreamError(`上游返回了不受支持的${kind}地址（${url.protocol}）`, 0, 502)
  }
  const baseUrl = new URL(provider.baseUrl)
  if (url.host === baseUrl.host && url.protocol === baseUrl.protocol) {
    return url
  }
  if (!isPrivateHost(url.hostname)) return assertSafeImageUrl(rawUrl, provider, kind)
  if (!provider.mediaOrigin) {
    throw new ImagegenUpstreamError(`上游返回了指向内网/回环地址的${kind}链接，且未配置 mediaOrigin，已拒绝`, 0, 502)
  }
  const origin = new URL(provider.mediaOrigin)
  // Assign path/search on a URL that already carries the operator's origin
  // instead of resolving a relative reference: a pathname like "//evil.example"
  // is protocol-relative and would otherwise swap in the upstream's host.
  const target = new URL(origin.origin)
  target.pathname = url.pathname.startsWith('/') ? url.pathname : `/${url.pathname}`
  target.search = url.search
  if (target.host !== origin.host) {
    throw new ImagegenUpstreamError(`上游返回的${kind}地址试图跳出 mediaOrigin，已拒绝`, 0, 502)
  }
  return target
}

interface OpenAIImagesResponse {
  data?: { b64_json?: string; url?: string; revised_prompt?: string }[]
  error?: { message?: string }
}

async function readOpenAIImagesPayload(response: Response): Promise<OpenAIImagesResponse | null> {
  return (await readJsonCapped(response)) as OpenAIImagesResponse | null
}

function extensionOf(mimeType: string): string {
  if (mimeType === 'image/jpeg') return 'jpg'
  if (mimeType === 'image/webp') return 'webp'
  return 'png'
}

// Both the generation and the edit surface answer with `data[]`; decoding and
// the "nothing usable" verdict are shared so the two paths cannot drift. The
// result is capped at the requested count — the quota is charged per requested
// image, so a chatty upstream returning extra entries must not hand the client
// more files than it paid for, and an under-delivering one reports `failed`
// just like the fan-out dialects do.
async function collectOpenAIImages(
  payload: OpenAIImagesResponse | null,
  provider: ImagegenProviderConfig,
  n: number,
  signal: AbortSignal,
  fetchImpl: typeof fetch
): Promise<ImagegenResult> {
  const data = payload?.data
  if (!Array.isArray(data) || data.length === 0) {
    throw new ImagegenUpstreamError('上游返回中没有图片数据', 0, 502)
  }
  const candidates = data
    .filter((item) => (typeof item.b64_json === 'string' && item.b64_json.length > 0) || (typeof item.url === 'string' && item.url.length > 0))
    .slice(0, n)
  if (candidates.length === 0) {
    throw new ImagegenUpstreamError('上游返回的条目既无 b64_json 也无 url', 0, 502)
  }
  const settled = await mapConcurrent(candidates.length, FANOUT_LIMIT, async (idx) => {
    const item = candidates[idx]!
    if (typeof item.b64_json === 'string' && item.b64_json.length > 0) {
      if (item.b64_json.length > MAX_B64_JSON_LENGTH) {
        throw new ImagegenUpstreamError('生成结果超过 32MB 上限', 0, 502)
      }
      return withImageMeta(item.b64_json, 'image/png')
    }
    if (typeof item.url === 'string' && item.url.length > 0) {
      return fetchImageBytes(resolveMediaUrl(item.url, provider), provider, signal, fetchImpl)
    }
    return null
  })
  const images: GeneratedImage[] = []
  let firstError: unknown
  for (const entry of settled) {
    if (entry.status === 'fulfilled') {
      if (entry.value) images.push(entry.value)
    } else {
      firstError ??= entry.reason
    }
  }
  if (images.length === 0) {
    if (firstError) throw firstError
    throw new ImagegenUpstreamError('上游返回的条目既无 b64_json 也无 url', 0, 502)
  }
  const revisedPrompt = data.find((item) => typeof item.revised_prompt === 'string')?.revised_prompt
  const failed = n - images.length
  return {
    images,
    revisedPrompt: revisedPrompt || undefined,
    ...(failed > 0 ? { failed } : {}),
  }
}

async function generateOpenAIImages(
  provider: ImagegenProviderConfig,
  params: ImagegenParams,
  spec: ImagegenModelSpec,
  signal: AbortSignal,
  fetchImpl: typeof fetch
): Promise<ImagegenResult> {
  if (params.image) return editOpenAIImages(provider, params, spec, params.image, signal, fetchImpl)
  const body: Record<string, unknown> = { model: params.model, prompt: params.prompt, n: params.n }
  if (params.size) body.size = params.size
  if (spec.responseFormat) body.response_format = spec.responseFormat
  const response = await upstreamFetch(fetchImpl, `${provider.baseUrl}/images/generations`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${provider.apiKey}`,
    },
    body: JSON.stringify(body),
    signal,
  })
  if (!response.ok) {
    throw new ImagegenUpstreamError(await readUpstreamError(response), response.status, clientStatusFor(response.status))
  }
  return collectOpenAIImages(await readOpenAIImagesPayload(response), provider, params.n, signal, fetchImpl)
}

// The edit surface answers with the same { data: [...] } envelope as
// generations. The OpenAI form takes the reference as multipart/form-data:
// the boundary comes from FormData itself, and a hand-written Content-Type
// would drop it so the upstream would see a single unparseable field. The
// xAI upstream instead wants a JSON body with the reference as an embedded
// data URL, and a gateway (new-api) that fronts it answers the multipart form
// with "no channel for this model" — so the dialect comes from config.
async function editOpenAIImages(
  provider: ImagegenProviderConfig,
  params: ImagegenParams,
  spec: ImagegenModelSpec,
  image: ImageInput,
  signal: AbortSignal,
  fetchImpl: typeof fetch
): Promise<ImagegenResult> {
  let body: BodyInit
  let contentType: string | undefined
  const endpoint = `${provider.baseUrl}/images/edits`
  // Backends that split generation vs editing by capability-named models
  // receive the declared edit-surface name here; the picker model id stays
  // what the user selected and what the route billed against.
  const upstreamModel = spec.editModelId ?? params.model
  if (spec.editsStyle === 'xai-json') {
    body = JSON.stringify({
      model: upstreamModel,
      prompt: params.prompt,
      n: params.n,
      ...(params.size ? { size: params.size } : {}),
      ...(spec.responseFormat ? { response_format: spec.responseFormat } : {}),
      image: {
        url: `data:${image.mimeType};base64,${image.base64}`,
        type: 'image_url',
      },
    })
    contentType = 'application/json'
  } else {
    const form = new FormData()
    form.set('model', upstreamModel)
    form.set('prompt', params.prompt)
    form.set('n', String(params.n))
    if (params.size) form.set('size', params.size)
    if (spec.responseFormat) form.set('response_format', spec.responseFormat)
    const bytes = new Uint8Array(Buffer.from(image.base64, 'base64'))
    form.set('image', new Blob([bytes], { type: image.mimeType }), `reference.${extensionOf(image.mimeType)}`)
    // Only the key is set by hand: fetch writes the multipart boundary itself.
    body = form
  }
  const response = await upstreamFetch(fetchImpl, endpoint, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${provider.apiKey}`,
      ...(contentType ? { 'Content-Type': contentType } : {}),
    },
    body,
    signal,
  })
  if (!response.ok) {
    throw new ImagegenUpstreamError(await readUpstreamError(response), response.status, clientStatusFor(response.status))
  }
  return collectOpenAIImages(await readOpenAIImagesPayload(response), provider, params.n, signal, fetchImpl)
}

interface GeminiResponse {
  candidates?: {
    content?: {
      parts?: { inlineData?: { mimeType?: string; data?: string }; text?: string }[]
    }
  }[]
  error?: { message?: string }
}

async function generateGemini(
  provider: ImagegenProviderConfig,
  params: ImagegenParams,
  spec: ImagegenModelSpec,
  signal: AbortSignal,
  fetchImpl: typeof fetch
): Promise<ImagegenResult> {
  let revisedText: string | undefined
  // The Gemini surface mounts at /v1beta, one level above the OpenAI-style
  // /v1 the other dialects need in their baseUrl. A single gateway provider
  // carries both, so the /v1 suffix is normalized away here instead of
  // forcing the config to pick one prefix and break the other dialect.
  const geminiBase = provider.baseUrl.replace(/\/v1\/?$/, '')
  // generateContent has no per-request image count; n>1 fans out into
  // parallel calls (bounded by the pool) so n stays inside the edge timeout.
  const generateOnce = async (): Promise<GeneratedImage[]> => {
    const parts: Record<string, unknown>[] = [{ text: params.prompt }]
    if (params.image) parts.push({ inlineData: { mimeType: params.image.mimeType, data: params.image.base64 } })
    const response = await upstreamFetch(fetchImpl, `${geminiBase}/v1beta/models/${encodeURIComponent(params.model)}:generateContent`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': provider.apiKey,
      },
      body: JSON.stringify({
        contents: [{ role: 'user', parts }],
        ...(spec.generationConfig ?? {}),
      }),
      signal,
    })
    if (!response.ok) {
      throw new ImagegenUpstreamError(await readUpstreamError(response), response.status, clientStatusFor(response.status))
    }
    const payload = (await readJsonCapped(response)) as GeminiResponse | null
    const out = payload?.candidates?.[0]?.content?.parts ?? []
    let found = false
    const produced: GeneratedImage[] = []
    // Gateways in front of Gemini often unwrap the returned image into a text
    // part as markdown/HTML around a data: or http(s) URL instead of an
    // `inlineData` part; collect those refs and resolve them the same way the
    // chat surface does.
    const refs: string[] = []
    for (const part of out) {
      if (part.inlineData?.data) {
        produced.push(withImageMeta(part.inlineData.data, part.inlineData.mimeType ?? 'image/png'))
        found = true
      } else if (typeof part.text === 'string' && part.text.length > 0) {
        const refsInText = extractChatImageRefs({ content: part.text })
        if (refsInText.length > 0) refs.push(...refsInText)
        else if (!revisedText) revisedText = part.text
      }
    }
    if (!found && refs.length > 0) {
      // The quota is charged per requested image, so a prompt-injected or
      // chatty envelope listing more refs than asked for must not turn into
      // that many server-side downloads.
      for (const ref of refs.slice(0, params.n)) {
        produced.push(
          ref.startsWith('data:')
            ? decodeDataUrl(ref)
            : await fetchImageBytes(resolveMediaUrl(ref, provider), provider, signal, fetchImpl),
        )
      }
      found = produced.length > 0
    }
    if (!found) {
      // Say what the model actually replied: a 200 with text-only parts is how
      // a missing `responseModalities` config, a safety refusal and an
      // image-incapable model all look from here.
      const hint = revisedText ? `：模型回复「${truncate(revisedText, 120)}」` : '（可能被安全策略拦截、缺少 responseModalities 配置或模型不支持生图）'
      throw new ImagegenUpstreamError(`上游返回中没有图片数据${hint}`, 0, 502)
    }
    return produced
  }
  const result = await collectFanOut(params.n, FANOUT_LIMIT, generateOnce)
  return { ...result, revisedPrompt: revisedText }
}

// Aggregators expose some image models only on the chat surface: the request
// is an ordinary completion and the produced file comes back inside the
// message, either as markdown/`<img>` in the text or as an `images[]` entry.
// There is no per-request count and no size parameter, and an editing request
// sends the reference alongside the prompt as a multimodal message, which the
// same surface accepts.
const MARKDOWN_IMAGE = /!\[[^\]]*\]\(\s*<?([^)\s>]+)>?\s*\)/g
// Video replies come back as plain markdown links (`[video](http://…)`) — no
// `!` prefix — so the video mode matches the bare-link form as well.
const MARKDOWN_LINK = /\[[^\]]*\]\(\s*<?([^)\s>]+)>?\s*\)/g
const HTML_IMAGE = /<img\b[^>]*\bsrc\s*=\s*["']([^"']+)["']/gi
const HTML_VIDEO_SRC = /<(?:video|source)\b[^>]*\bsrc\s*=\s*["']([^"']+)["']/gi

interface ChatMessage {
  content?: unknown
  images?: unknown
}

export function extractChatImageRefs(message: ChatMessage, options: { video?: boolean } = {}): string[] {
  const refs: string[] = []
  const add = (value: unknown) => {
    if (typeof value !== 'string') return
    const trimmed = value.trim()
    if (trimmed.length === 0) return
    // Video mode only accepts http(s) and inline *video* data URLs: an image
    // data URL in a video reply is a misroute, and wrapping its bytes as
    // video/mp4 would hand the player an unplayable file.
    const inlinePrefix = options.video ? /^(https?:\/\/|data:video\/)/i : /^(https?:\/\/|data:image\/)/i
    if (inlinePrefix.test(trimmed) && !refs.includes(trimmed)) refs.push(trimmed)
  }
  const content = message.content
  if (typeof content === 'string') {
    for (const match of content.matchAll(MARKDOWN_IMAGE)) add(match[1])
    if (options.video) {
      for (const match of content.matchAll(MARKDOWN_LINK)) add(match[1])
      for (const match of content.matchAll(HTML_VIDEO_SRC)) add(match[1])
    }
    for (const match of content.matchAll(HTML_IMAGE)) add(match[1])
  } else if (Array.isArray(content)) {
    for (const part of content) {
      if (part && typeof part === 'object') {
        const typed = part as { type?: unknown; image_url?: unknown; text?: unknown }
        if (typed.type === 'image_url') {
          const url = typed.image_url
          add(typeof url === 'string' ? url : (url as { url?: unknown })?.url)
        }
      }
    }
  }
  if (Array.isArray(message.images)) {
    for (const entry of message.images) {
      if (typeof entry === 'string') add(entry)
      else if (entry && typeof entry === 'object') {
        const item = entry as { url?: unknown; image_url?: unknown; b64_json?: unknown }
        // Inline base64 in `images[]` is an *image* convention; a video entry
        // carries a URL, and guessing a container mime for unlabeled base64
        // would hand the player image bytes as video/mp4.
        if (typeof item.b64_json === 'string' && item.b64_json.length > 0 && !options.video) add(`data:image/png;base64,${item.b64_json}`)
        else if (typeof item.image_url === 'string') add(item.image_url)
        else if (item.image_url && typeof item.image_url === 'object') add((item.image_url as { url?: unknown }).url)
        else add(item.url)
      }
    }
  }
  return refs
}

function decodeDataUrl(ref: string): GeneratedImage {
  const match = ref.match(/^data:([^;,]+)?(;base64)?,(.*)$/is)
  if (!match || !match[2]) {
    throw new ImagegenUpstreamError('上游返回了无法解码的内联图片', 0, 502)
  }
  const mimeType = match[1] && match[1].startsWith('image/') ? match[1] : 'image/png'
  const base64 = match[3].replace(/\s+/g, '')
  if (base64.length > MAX_B64_JSON_LENGTH) {
    throw new ImagegenUpstreamError('生成结果超过 32MB 上限', 0, 502)
  }
  return withImageMeta(base64, mimeType)
}

export function buildChatUserMessage(params: ImagegenParams): { role: 'user'; content: unknown } {
  const image = params.image
  if (!image) return { role: 'user', content: params.prompt }
  return {
    role: 'user',
    content: [
      { type: 'text', text: params.prompt },
      { type: 'image_url', image_url: { url: `data:${image.mimeType};base64,${image.base64}` } },
    ],
  }
}

async function generateOpenAIChatImage(
  provider: ImagegenProviderConfig,
  params: ImagegenParams,
  signal: AbortSignal,
  fetchImpl: typeof fetch
): Promise<ImagegenResult> {
  const generateOnce = async (): Promise<GeneratedImage[]> => {
    const response = await upstreamFetch(fetchImpl, `${provider.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${provider.apiKey}`,
      },
      body: JSON.stringify({
        model: params.model,
        messages: [buildChatUserMessage(params)],
        stream: false,
      }),
      signal,
    })
    if (!response.ok) {
      throw new ImagegenUpstreamError(await readUpstreamError(response), response.status, clientStatusFor(response.status))
    }
    const payload = (await readJsonCapped(response)) as
      | { choices?: { message?: ChatMessage }[]; error?: { message?: string } }
      | null
    const message = payload?.choices?.[0]?.message
    const refs = (message ? extractChatImageRefs(message) : []).slice(0, params.n)
    if (refs.length === 0) {
      throw new ImagegenUpstreamError('上游返回中没有图片数据（模型可能只回了文字或拒绝了参考图）', 0, 502)
    }
    const produced: GeneratedImage[] = []
    for (const ref of refs) {
      produced.push(ref.startsWith('data:')
        ? decodeDataUrl(ref)
        : await fetchImageBytes(resolveMediaUrl(ref, provider), provider, signal, fetchImpl))
    }
    return produced
  }
  return collectFanOut(params.n, FANOUT_LIMIT, generateOnce)
}

export function generateImages(
  provider: ImagegenProviderConfig,
  params: ImagegenParams,
  signal: AbortSignal,
  fetchImpl: typeof fetch = fetch
): Promise<ImagegenResult> {
  const spec = provider.modelSpecs.find((m) => m.id === params.model)
  if (!spec) {
    return Promise.reject(new ImagegenUpstreamError(`模型 ${params.model} 不在该服务的可用列表中`, 0, 400))
  }
  // Defence in depth: video never flows through the image result path.
  if (spec.dialect === 'openai-chat-video') {
    return Promise.reject(new ImagegenUpstreamError(`模型 ${params.model} 是视频模型，请使用视频生成入口`, 0, 400))
  }
  // Defence in depth: the route refuses image input for models whose spec says
  // `edit: false`, but an adapter must never quietly send the reference to a
  // model that was not declared able to accept it.
  if (params.image && !spec.edit) {
    return Promise.reject(new ImagegenUpstreamError(`模型 ${params.model} 不接受参考图`, 0, 400))
  }
  if (spec.dialect === 'gemini') {
    return generateGemini(provider, params, spec, signal, fetchImpl)
  }
  if (spec.dialect === 'openai-chat-image') {
    return generateOpenAIChatImage(provider, params, signal, fetchImpl)
  }
  return generateOpenAIImages(provider, params, spec, signal, fetchImpl)
}

// Video entry point, wired to its own route. The chat reply carries the clip
// as a media URL (markdown link / `<video src>`), which the same mediaOrigin
// machinery as images re-points at the operator-reachable origin before the
// bytes are fetched. No size, no count, no reference image: one prompt, one
// clip — the upstream has no per-request count and the result is too heavy to
// fan out casually.
export async function generateVideo(
  provider: ImagegenProviderConfig,
  params: { model: string; prompt: string },
  signal: AbortSignal,
  fetchImpl: typeof fetch = fetch
): Promise<VideoGenResult> {
  const spec = provider.modelSpecs.find((m) => m.id === params.model)
  if (!spec || spec.dialect !== 'openai-chat-video') {
    throw new ImagegenUpstreamError(`模型 ${params.model} 不是该服务的视频模型`, 0, 400)
  }
  const response = await upstreamFetch(fetchImpl, `${provider.baseUrl}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${provider.apiKey}`,
    },
    body: JSON.stringify({
      model: params.model,
      messages: [{ role: 'user', content: params.prompt }],
      stream: false,
    }),
    signal,
  })
  if (!response.ok) {
    throw new ImagegenUpstreamError(await readUpstreamError(response), response.status, clientStatusFor(response.status))
  }
  const payload = (await readJsonCapped(response)) as
    | { choices?: { message?: ChatMessage }[]; error?: { message?: string } }
    | null
  const message = payload?.choices?.[0]?.message
  const refs = (message ? extractChatImageRefs(message, { video: true }) : []).slice(0, 1)
  if (refs.length === 0) {
    // A 200 with text-only content is how a refusal, a safety block and a
    // text-only model all look from here — quote the reply so the operator
    // can tell them apart without re-running the spend.
    const text = typeof message?.content === 'string' ? message.content : ''
    const hint = text ? `：模型回复「${truncate(text, 120)}」` : ''
    throw new ImagegenUpstreamError(`上游返回中没有视频数据${hint}`, 0, 502)
  }
  const ref = refs[0]
  return ref.startsWith('data:')
    ? decodeVideoDataUrl(ref)
    : fetchVideoBytes(resolveMediaUrl(ref, provider, '视频'), provider, signal, fetchImpl)
}

// Image → text caption for the 换源重绘 prefill. The picture is *described*,
// never sent to a pixel-level edit surface: the description feeds a fresh
// text-to-image generation, so nothing embedded in the source pixels can
// leak into the result (the measured reason the i2i route stays detectable,
// 开发文档 §16.44). Same envelope as the gemini image dialect, but a
// text-only generationConfig — a text-only reply is the expected outcome
// here, and any image part in the reply is simply ignored.
const CAPTION_PROMPT =
  '请为文生图模型详细描述这张图片，供它重绘一张画面相同的新图。依次说明：主体与姿态、构图与视角、场景与背景元素、艺术风格、色调与光线、材质与细节。只输出描述文字本身，不要任何前言或解释。'

export async function captionImage(
  provider: ImagegenProviderConfig,
  image: ImageInput,
  signal: AbortSignal,
  fetchImpl: typeof fetch = fetch
): Promise<string> {
  const model = provider.captionModel
  const spec = model ? provider.modelSpecs.find((m) => m.id === model) : undefined
  if (!model || !spec || spec.dialect === 'openai-chat-video') {
    throw new ImagegenUpstreamError('该服务未配置可用的图片描述模型', 0, 503)
  }
  if (spec.dialect === 'gemini') return captionViaGemini(provider, spec, model, image, signal, fetchImpl)
  return captionViaChat(provider, model, image, signal, fetchImpl)
}

// Image → text over the OpenAI chat surface (aggregators serve their VLMs
// here). The text reply IS the caption — image refs in the message are
// ignored, since the caller wants a description, not a picture.
async function captionViaChat(
  provider: ImagegenProviderConfig,
  model: string,
  image: ImageInput,
  signal: AbortSignal,
  fetchImpl: typeof fetch
): Promise<string> {
  const response = await upstreamFetch(fetchImpl, `${provider.baseUrl}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${provider.apiKey}`,
    },
    body: JSON.stringify({
      model,
      messages: [buildChatUserMessage({ model, prompt: CAPTION_PROMPT, n: 1, image })],
      stream: false,
    }),
    signal,
  })
  if (!response.ok) {
    throw new ImagegenUpstreamError(await readUpstreamError(response), response.status, clientStatusFor(response.status))
  }
  const payload = (await readJsonCapped(response)) as
    | { choices?: { message?: ChatMessage }[]; error?: { message?: string } }
    | null
  const message = payload?.choices?.[0]?.message
  const text = chatMessageText(message)
  if (!text) {
    throw new ImagegenUpstreamError('上游返回中没有图片描述（可能被安全策略拦截或模型不支持看图）', 0, 502)
  }
  return text.slice(0, 4000)
}

function chatMessageText(message: ChatMessage | undefined): string {
  if (!message) return ''
  if (typeof message.content === 'string') return message.content.trim()
  if (Array.isArray(message.content)) {
    // Some gateways omit the `type` discriminator on text parts; any part
    // carrying a plain text string counts, payload-bearing parts have no
    // text field to begin with.
    return (message.content as { text?: unknown }[])
      .map((part) => (part && typeof part.text === 'string' ? part.text : ''))
      .filter((part) => part.trim().length > 0)
      .join('\n')
      .trim()
  }
  return ''
}

// Image → text over the native gemini surface. Same envelope as the image
// dialect, but the generationConfig travels unchanged: gateways in front of
// Gemini route on it (a TEXT-only body can come back "no channel for this
// model" while the configured body routes fine), and the parser below simply
// ignores any image part the model may return.
async function captionViaGemini(
  provider: ImagegenProviderConfig,
  spec: ImagegenModelSpec,
  model: string,
  image: ImageInput,
  signal: AbortSignal,
  fetchImpl: typeof fetch
): Promise<string> {
  const geminiBase = provider.baseUrl.replace(/\/v1\/?$/, '')
  const response = await upstreamFetch(
    fetchImpl,
    `${geminiBase}/v1beta/models/${encodeURIComponent(model)}:generateContent`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': provider.apiKey,
      },
      body: JSON.stringify({
        contents: [
          {
            role: 'user',
            parts: [{ text: CAPTION_PROMPT }, { inlineData: { mimeType: image.mimeType, data: image.base64 } }],
          },
        ],
        generationConfig: spec.generationConfig ?? { responseModalities: ['TEXT'] },
      }),
      signal,
    },
  )
  if (!response.ok) {
    throw new ImagegenUpstreamError(await readUpstreamError(response), response.status, clientStatusFor(response.status))
  }
  const payload = (await readJsonCapped(response)) as GeminiResponse | null
  const parts = payload?.candidates?.[0]?.content?.parts ?? []
  const text = parts
    .map((part) => (typeof part.text === 'string' ? part.text : ''))
    .filter((part) => part.trim().length > 0)
    .join('\n')
    .trim()
  if (!text) {
    // Quote whatever the model did say: a 200 without usable text is how a
    // refusal, a safety block and an image-only envelope all look from here.
    const anyText = parts.map((part) => (typeof part.text === 'string' ? part.text : '')).join(' ').trim()
    const hint = anyText ? `：模型回复「${truncate(anyText, 120)}」` : '（可能被安全策略拦截或模型不支持看图）'
    throw new ImagegenUpstreamError(`上游返回中没有图片描述${hint}`, 0, 502)
  }
  return text.slice(0, 4000)
}
