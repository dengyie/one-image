#!/usr/bin/env bash
set -euo pipefail

root="${ONEIMAGE_ROOT:-/opt/oneimage}"
release_root="$root/releases"
incoming="$root/incoming"
current="$root/current"
service_unit="oneimage.service"
health_url="http://127.0.0.1:8877/healthz"
capabilities_url="http://127.0.0.1:8877/api/v1/capabilities"

sha=''
archive=''
checksum=''

# GitHub Actions uses a forced-command SSH key. In that mode sshd does not
# pass argv; it exposes the requested command through SSH_ORIGINAL_COMMAND.
if [ "$#" -eq 0 ] && [ -n "${SSH_ORIGINAL_COMMAND:-}" ]; then
  # Accept only the two CI release streams. The forced key cannot open a
  # shell, SFTP subsystem, arbitrary path, or arbitrary command.
  case "$SSH_ORIGINAL_COMMAND" in
    upload\ *\ archive|upload\ *\ checksum)
      read -r action upload_sha upload_kind extra <<< "$SSH_ORIGINAL_COMMAND"
      case "$upload_sha" in ''|*[!0-9a-f]*) echo "invalid upload sha" >&2; exit 2 ;; esac
      test "${#upload_sha}" -eq 40
      test -z "${extra:-}"
      case "$upload_kind" in
        archive) upload_path="/tmp/oneimage-${upload_sha}.tar.gz" ;;
        checksum) upload_path="/tmp/oneimage-${upload_sha}.tar.gz.sha256" ;;
        *) echo "invalid upload kind" >&2; exit 2 ;;
      esac
      umask 077
      cat > "$upload_path"
      test -s "$upload_path"
      exit 0
      ;;
  esac
  read -r -a original_args <<< "$SSH_ORIGINAL_COMMAND"
  if [ "${#original_args[@]}" -ne 7 ] || [ "${original_args[0]}" != "/usr/local/sbin/oneimage-deploy" ]; then
    echo "invalid forced command" >&2
    exit 2
  fi
  original_args[2]=${original_args[2]#\'}
  original_args[2]=${original_args[2]%\'}
  original_args[4]=${original_args[4]#\'}
  original_args[4]=${original_args[4]%\'}
  original_args[6]=${original_args[6]#\'}
  original_args[6]=${original_args[6]%\'}
  set -- "${original_args[@]:1}"
fi

while [ "$#" -gt 0 ]; do
  case "$1" in
    --sha) sha=${2:?missing --sha value}; shift 2 ;;
    --archive) archive=${2:?missing --archive value}; shift 2 ;;
    --checksum) checksum=${2:?missing --checksum value}; shift 2 ;;
    *) echo "unknown argument" >&2; exit 2 ;;
  esac
done
case "$sha" in
  ''|*[!0-9a-f]*) echo "invalid release sha" >&2; exit 2 ;;
esac
test "${#sha}" -eq 40
case "$archive" in /tmp/oneimage-*.tar.gz) ;; *) echo "archive must be a CI /tmp release" >&2; exit 2 ;; esac
case "$checksum" in /tmp/oneimage-*.tar.gz.sha256) ;; *) echo "checksum must be a CI /tmp release" >&2; exit 2 ;; esac
test "$(basename "$archive").sha256" = "$(basename "$checksum")"
test -f "$archive"
test -f "$checksum"
grep -F "  $(basename "$archive")" "$checksum" >/dev/null
(cd /tmp && sha256sum -c "$(basename "$checksum")")

mkdir -p "$release_root" "$incoming"
stage=$(mktemp -d "$incoming/${sha}.XXXXXX")
rollback=''
probe_health=''
probe_caps=''
cleanup() { rm -rf "$stage"; rm -f "$root/run.sh.new" "$current.new" "$probe_health" "$probe_caps"; }
trap cleanup EXIT
while IFS= read -r entry; do
  case "$entry" in
    ''|\./) ;;
    /*|../*|*/../*|*/..|*\\*) echo "unsafe archive entry: $entry" >&2; exit 1 ;;
  esac
done < <(tar -tzf "$archive")
tar -xzf "$archive" -C "$stage"
test "$(cat "$stage/REVISION")" = "$sha"
test -s "$stage/dist/index.html"
test -s "$stage/index.cjs"
test -s "$stage/package.json"
test -s "$stage/package-lock.json"
chmod +x "$stage/run.sh"
chmod 0755 "$root"
chmod 0711 "$release_root" "$incoming" "$stage"
find "$stage/dist" -type d -exec chmod 0755 {} +
find "$stage/dist" -type f -exec chmod 0644 {} +
# The release archive ships a production node_modules built on the CI runner
# (see the package job), so the constrained host never runs an install. Only
# older archives without it fall back to a host npm ci.
if [ -d "$stage/node_modules" ]; then
  echo "release ships node_modules; skipping host npm ci"
else
  cd "$stage"
  npm ci --omit=dev --ignore-scripts --no-audit --no-fund
  cd - >/dev/null
fi

release="$release_root/$sha"
if [ -e "$release" ]; then
  rm -rf "$stage"
else
  mv "$stage" "$release"
fi
test -s "$release/run.sh"
# Keep the service entrypoint tied to the exact release being started via an
# atomic symlink to the validated file inside that release directory.
rm -f "$root/run.sh.new"
ln -s "$release/run.sh" "$root/run.sh.new"
mv -Tf "$root/run.sh.new" "$root/run.sh"
if [ -L "$current" ]; then rollback=$(readlink "$current"); fi
rm -f "$current.new"
ln -s "$release" "$current.new"
mv -Tf "$current.new" "$current"

rollback_current() {
  if [ -n "$rollback" ]; then
    rm -f "$current.new"
    ln -s "$rollback" "$current.new"
    mv -Tf "$current.new" "$current"
  else
    rm -f "$current"
  fi
  if [ -n "$rollback" ] && [ -s "$rollback/run.sh" ]; then
    rm -f "$root/run.sh.new"
    ln -s "$rollback/run.sh" "$root/run.sh.new"
    mv -Tf "$root/run.sh.new" "$root/run.sh"
  fi
  systemctl restart "$service_unit" || true
}

if ! systemctl restart "$service_unit"; then
  rollback_current
  exit 1
fi
# Even on hosts with a local curlrc proxy, loopback health/capabilities checks
# must bypass the proxy so local readiness reflects only the OneImage process.
curl_probe() { curl --noproxy '*' "$@"; }
# A cold start (ORT model prewarm + SQLite open) can take several seconds
# before the first HTTP response lands, so probe with a bounded retry budget
# and fail closed (rollback) when the app never becomes healthy.
probe_health=$(mktemp /tmp/oneimage-health.XXXXXX.json)
probe_caps=$(mktemp /tmp/oneimage-caps.XXXXXX.json)
health_code=''
for attempt in $(seq 1 20); do
  health_code=$(curl_probe --silent --max-time 10 -o "$probe_health" -w '%{http_code}' "$health_url" 2>/dev/null) || health_code=''
  if [ "$health_code" = 200 ] || [ "$health_code" = 503 ]; then
    grep -Eq '"status":"(ok|degraded)"' "$probe_health" 2>/dev/null && break
  fi
  [ "$attempt" -lt 20 ] && sleep 2
done
case "$health_code" in 200|503) ;; *) rollback_current; exit 1 ;; esac
grep -Eq '"status":"(ok|degraded)"' "$probe_health" || { rollback_current; exit 1; }
capabilities_ok=''
for attempt in $(seq 1 10); do
  if curl_probe --fail --silent --show-error --max-time 5 "$capabilities_url" >"$probe_caps" 2>/dev/null \
    && grep -q '"maxInputBytes"' "$probe_caps"     && grep -q '"smartErase"' "$probe_caps"; then
    capabilities_ok=1
    break
  fi
  [ "$attempt" -lt 10 ] && sleep 2
done
if [ -z "$capabilities_ok" ]; then
  rollback_current
  exit 1
fi
rm -f "$archive" "$checksum"
active_release=$(readlink -f "$current" 2>/dev/null || true)
active_entrypoint=$(readlink -f "$root/run.sh" 2>/dev/null || true)
find "$release_root" -mindepth 1 -maxdepth 1 -type d -printf '%T@ %p\n' \
  | sort -nr | tail -n +4 | cut -d' ' -f2- \
  | while IFS= read -r candidate; do
      [ "$candidate" = "$active_release" ] && continue
      [ "$candidate" = "${active_entrypoint%/run.sh}" ] && continue
      rm -rf "$candidate"
    done
printf 'deployed %s\n' "$sha"
