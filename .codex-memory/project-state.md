# Project State

## Objective

Maintain OneImage as a browser-first image workbench and keep its provenance path deployable through GitHub Actions to pxed.

## Current Phase

Image generation surfaces are the active iteration front: staged wait experience for both images
(PR #67) and video (PR #69 — VIDEO_STAGES ladder + 16:9 shimmer preview with an explicit `video`
prop, never inferred from an absent size), timeout refund with honest ledger semantics (PR #68),
video timeout retry UX (PR #70 — generateVideo surfaces timedOut; the modal shows the billing note
and a retry button), the elapsed-time echo into the completion toast (PR #71 — the route
returns elapsedMs, the toast appends a humanized 耗时 segment), the reference-picker
disabled state (PR #72 — edit=false models render a dimmed reference section naming the
edit-capable models instead of silently hiding it), the generation sign-in gate (PR #73 —
imagegen/videogen/caption answer anonymous calls with 401 auth_required before the rate limiter
and ledger; both modals hand off to the login modal via onNeedAuth; capabilities/quota stay
public), the review close-out (PR #74 — captionImage.needsAuth consumed in the regenerate
prefill, shared requireAuth/unauthorized helpers in auth-routes.ts, badge row keyed on
modelInfo, reference disabled state gated on capsLoaded via referenceReady, invalid-token 401
case), and the spend-auth policy decisions (PR #75 — smart-erase joins the sign-in gate with
the same auth_required envelope, all three ledgers key on user:{id} instead of IP,
requireAuth returns SafeUser, MI-GAN 标准 tier degrades to the on-device worker behind the
auth wall). SSRF host-guard hardening + auth session contract tests (`a04b533`). 576 tests green.

## Current Branch

`main` is at PR #75's squash (`248b743`), deployed to pxed (CI run `45081814965` — verify/package/
deploy-pxed all green). Online: anonymous smart-erase/imagegen/videogen POST return 401
auth_required, capabilities/quota/healthz stay 200. Spend ledgers are user-keyed; owner
decisions from the PR #74 review are both resolved (no longer pending).

## Last Verified

2026-11-23 Asia/Shanghai: 576 tests, TypeScript, frontend/server builds pass. Actions run
`44867922422` verify/package/deploy-pxed succeeded for `a04b533`. Public healthz/capabilities/site
all 200. Same day: PR #68 (`fe687cf`) fixed the double subUsage defect (placeholder count +
excluded.count literal-0 no-op) that made every upstream-timeout refund a 500, added lama warm
maintenance backoff (15 min doubling to a 4 h cap), and pinned the videogen no-refund timeout
semantics; PR #67 (`604cda8`) shipped the staged wait experience (four-stage ladder normalized to
the model's own timeoutMs, live elapsed counter, Gemini-style shimmer preview).

2026-10-21 Asia/Shanghai: Actions `39472672171` verify/package/deploy-pxed all succeeded; pxed
revision matches and oneimage/nginx are RUNNING. Public health/capabilities returned 200. Public
browser regression sent `original.png` before export and an `edited` filename after export; the card
explicitly states C2PA/SynthID is not visible-watermark detection.
Earlier the same day: 84 tests, TypeScript, frontend/server builds pass. Browser QA confirms
desktop crop resize/move, native touch resize with 32px target, 390px mobile fit, mosaic blocks in
preview and full-resolution PNG export, outside-mask pixel preservation, and mosaic undo/redo/reset.

2026-10-19 Asia/Shanghai: 82 tests, TypeScript, frontend/server builds pass. Browser QA confirms
global/local slider targeting, local-on-global pixel composition, same-file reset, current-editor
input into compress tool (`200x120` retained), and 390px mobile without horizontal overflow.
Actions `39193251326` verify/package/deploy-pxed all succeeded. Public health/capabilities returned
200; 320x180 PNG rotation/local sharpening/WebP export produced 180x320; 390px mobile had no
horizontal overflow or browser exceptions.

2026-10-18 Asia/Shanghai: smoke-test found a preview aspect-ratio display bug; fix `5137eb7` deployed
through Actions run `39121790162` (verify/package/deploy-pxed all green). Passed 81 OneImage tests,
TypeScript, frontend build, and local browser check. Public smoke: pxed revision matches;
Supervisor/Nginx RUNNING; health/capabilities 200; valid PNG upload, 1:1 crop overlay measured at
ratio 1.0, local region/sharpen/rotate/mirror/export passed; 390px mobile has no horizontal overflow;
no browser exceptions.

Earlier 2026-10-15 Asia/Shanghai: Online smoke test of production `image.mangoqwq.com` (release `d3dad4c`).
Passed: `/healthz` 200; `/api/v1/capabilities` 200 (`provenance.enabled=true`, provider `openai`,
`maxInputBytes=26214400`); JSON error envelope for non-multipart, signature/MIME mismatch, and AVIF
input (all `400 invalid-input`); happy path JPEG/PNG/WebP return `200` with real C2PA and SynthID
evidence; the per-client limiter returns `429` after 30 requests in a window (verified on the origin
and through nginx). Failed: uploads above roughly 200 KB over Cloudflare are throttled to ~60-90 KB/s
and end in a Cloudflare `502` or a client timeout. The app itself is fast (12 MB in ~5 s on loopback)
and nginx locally is fast (5 MB in ~2 s), so the constraint is the Cloudflare->origin tunnel leg.

Earlier: Actions run `38632226498` verify/package/deploy all succeeded for the rate-limiter and tool-contract fixes (`3a31e16`, `70ea40e`). 56 local tests pass, gateway 25/25.

Earlier the same day: Actions run `38621428349` verify/package/deploy all succeeded for two post-review commits (`69d4572` dead-code removal, `22b19a8` shared input-format policy). tsc, frontend build, server build, and 46 local tests pass. Live `image.mangoqwq.com`: `/healthz` 200, PNG upload passes the MIME gate to the provider, AVIF upload returns `400 invalid-input`.

## Active Risks

- OpenAI key is intentionally retained as a dedicated test key per owner instruction; rotate before production use.
- AI image generation provider, pricing, quota, and policy selection remain P1 product work.
- Large uploads through the Cloudflare tunnel to pxed are throttled (~60-90 KB/s) and fail with `502`
  above a few hundred KB. App and nginx are both fast locally, so this is host/tunnel-side and outside
  the repo-only change scope.
- The repository Nginx template now uses `client_max_body_size 26m` and forwards the Cloudflare client
  address; pxed was already updated to the same body limit during the prior smoke-test repair.
- The OneImage app's stdout is not captured on pxed: `fd 1` is a pipe and `out.log` has been frozen
  since 2026-10-15 08:53 +0800, so request logs are unavailable (host-side observability gap; the pipe
  could eventually fill and block the process).
- The pxed release parent (`/personal/pxed/oneimage`) is on NFS with a quota that can fail at `close(2)`;
  the receiver keeps the Supervisor entrypoint (`$root/run.sh`) as an atomic symlink, cleans stale
  temporary symlinks, and excludes active `current`/entrypoint releases from retention cleanup.

## Active Blockers

None for the current P0 deployment milestone.

## Current Focus

Select and contract-test the first AI image generation provider with explicit cost and quota controls.

## Next Milestone

Select and contract-test the first AI image generation provider with explicit cost and quota controls.

## Key Artifacts

- Production: `https://image.mangoqwq.com`
- Server: `tencent-lh` (`/opt/oneimage`, systemd `oneimage.service` `:8877`, nginx `:3302`; migrated off decommissioned `pxed` on 2026-11-25)
- Gateway package: `providers/content-provenance-gateway/` at v3 baseline `f6b4a23`
- Canonical docs: `01.项目/OneImage/OneImage 文档索引.md`, `01.项目/OneImage/OneImage 开发文档.md`

## 2026-12-04 生产生图 504 根因修复与 tencent-lh CI 对齐

- **mesh 直连与同源媒体路由 (`server/imagegen-providers.ts`)**：`upstreamFetch` 对私网/mesh `baseUrl`（如 `http://10.144.144.32:3000/v1`）自动注入 `directDispatcher`（绕过 `HTTPS_PROXY` 香港代理与 Cloudflare 100s 边缘限制）；`resolveMediaUrl` 保留同源私有 `baseUrl` URL，避免误改写至 `mediaOrigin`。
- **失败可观测性 (`server/imagegen-route.ts`, `server/videogen-route.ts`)**：catch 错误日志补充 `provider` / `model` / `ms` / `upstreamStatus`。
- **CI/CD 对齐 tencent-lh**：`deploy/oneimage-run.sh` 默认 `ONEIMAGE_ROOT=/opt/oneimage` 与 `/usr/bin/node`；`deploy/oneimage-deploy-receiver.sh` 改为 `systemctl restart oneimage.service`；`.github/workflows/ci.yml` 的 `deploy-pxed` 迁为 `deploy-production`（`DEPLOY_HOST` / `DEPLOY_KEY` / `DEPLOY_KNOWN_HOSTS`）。
- **外部宿主根因（`tebi`）**：`ip-pool` `Prober` 共享 `ssl.SSLContext` 消除每 client ~1.29MB RSS 泄漏导致的 `:9101` OOM 闪断；MangoApi 不可逆禁用前 先快照+双向 dry-run 后停用 0 成功死渠道（`#362/#367/#433/#305`）。

## 2026-11-12 LaMa 服务端化部署 + 宿主终局判定

- 线上 main `8087b5bc`（PR #49 服务端 LaMa 智能修复 + PR #50 真实 warm 探针/诚实门）。生产 `.env`：`ONEIMAGE_LAMA_MODEL_PATH=/var/lib/oneimage/lama_int8qdq2.onnx`（59MB INT8 量化，sha256 校验过）。
- **宿主终局（实测）**：Linux ORT 上该模型 run 阶段激活峰值 ~499MB（FFC fp32 频域分支结构性），pxed 4GB 宿主极限 free 405MB（停 19 服务后）——端到端不可达。capabilities 反映真实 warm 态：warm 不落 → 档位自动隐藏 + route 503 `smart_erase_warming`。**ECI 升配 4→8GB 或迁宿主后零代码自动点亮**。
- `/proc/meminfo` 在 ECI 宿主被 lxcfs 虚拟化（Slab=0 假象），真实水位只看 `/proc/zoneinfo`。
- 影子实例已撤；19 个曾停服务已全部恢复（49 RUNNING）。详见 vault §16.50。
- **本机点亮验证（11-12）**：生产同款 bundle 本机 200/2.9s、洞外 bit-exact True、capabilities 动态翻转实测——P0 修复经真实 IPC 验证，「升配即点亮」为实测事实（详见 vault §16.50 追记）。
- **2026-11-13 全天（九批迭代 + 资产上云，PR #51–65，测试 443→476）**：
  - **LaMa 服务端化上线（诚实门形态）**：INT8 qdq2 模型（59MB）常驻 child + pool 生命周期（kind 泛化、per-engine warm 门、维护循环 15 分钟单次）+ route engine 参数 + capabilities/healthz 实时 warm 态 + 前端服务端优先/浏览器回退。pxed 风暴相位 warm 不落（诚实门隐藏档位、浏览器兜底），平静窗口自动点亮；lama 档待 owner 升配（fp32 499MB run 峰值数学死局已定案）。
  - **MI-GAN 服务档（标准层上服务器）**：int8 模型 10MB（45MB create/902ms，品质合理）+ arena 关闭（Linux BFC 高水位钉死问题）+ 256 probe（存活阈值 126→55MB）——风暴相位同样未落，维护循环重试中。
  - **深度 review 全收口**：P0×1（pool result 处理器缺失）+ P1×5（prewarm 挂死/CBOR 匿名 DoS/估算全分辨率/sharpen 每帧/尺寸估算口径）+ P2×16（字节封顶/解压炸弹/原子合并/手势门控/看门狗/CVE 依赖 scrypt 等）+ P3×8，两项有意不做（useWorkingSet/BottomDock context，decisions.md）。
  - **性能**：编辑器渲染热点全收口（sharpen scratch/预览直写主画布/笔画 O(1)/水印图章 O(1)）+ vendor 拆分（回访部署 -55% 传输）。
  - **资产上云**：三模型资产归档 MangoDrive `/OneImage/models/`（SHA-256 全字节验证）；pxed 保留运行时三件套 97MB + fp32 升级路径（400MB，>100MB 过不了 CF 限制且 mesh 不可达——定案留 pxed）；Temp 不留副本。
  - **流程教训**：squash 合并后必须 git diff 核对 main 树；cherry-pick 冲突中断留空分支；job 级 concurrency 缩进错位=幽灵 job；分支名 typo 导致 PR head 指错；PR amend 前确认未被合并。
  - **文档**：vault §16.50–16.63 全链沉淀 + README 双引擎说明。
