#!/usr/bin/env bash
# Smoke-tests the Docker image, including the entrypoint's volume ownership fix.
# Usage: scripts/docker-smoke-test.sh [image]   (default: s3mulator:test)
set -euo pipefail

IMAGE="${1:-s3mulator:test}"
PORT="${SMOKE_PORT:-5300}"
URL="http://127.0.0.1:$PORT"
VOL="s3mulator-smoke-$$"
C="s3mulator-smoke-$$"
LOG="$(mktemp)"

cleanup() {
  docker rm -f "$C" >/dev/null 2>&1 || true
  docker volume rm -f "$VOL" >/dev/null 2>&1 || true
  rm -f "$LOG"
}
trap cleanup EXIT

fail() {
  echo "FAIL: $*" >&2
  docker logs "$C" 2>&1 | tail -20 >&2 || true
  exit 1
}

wait_healthy() {
  for _ in $(seq 1 30); do
    [ "$(docker inspect -f '{{.State.Health.Status}}' "$C")" = healthy ] && return 0
    [ "$(docker inspect -f '{{.State.Running}}' "$C")" = true ] || fail "container exited"
    sleep 1
  done
  fail "container did not become healthy"
}

# Lists files in the volume not owned by node, using the image's own find
not_node_owned() {
  docker run --rm --user 0 --entrypoint find -v "$VOL:/data" "$IMAGE" /data ! -user node
}

stop() {
  local start end
  start=$(date +%s)
  docker stop "$C" >/dev/null
  end=$(date +%s)
  [ $((end - start)) -lt 5 ] || fail "docker stop took $((end - start))s"
  docker rm "$C" >/dev/null
}

echo "--- fresh volume with S3_BUCKETS"
docker run -d --name "$C" -p "$PORT:5300" -v "$VOL:/data" -e S3_BUCKETS=documents "$IMAGE" >/dev/null
wait_healthy
curl -fsS -X PUT --data-binary hello "$URL/documents/test.txt" >/dev/null
[ "$(curl -fsS "$URL/documents/test.txt")" = hello ] || fail "read back"
docker exec "$C" ps -o user,args | grep -q '^node .*node dist/server.js' || fail "server is not running as node"
docker exec "$C" ps -o pid,args | grep -q '^ *1 .*node dist/server.js' || fail "server is not PID 1"
stop
docker volume rm "$VOL" >/dev/null

echo "--- root-owned volume (as written by a root-run s3mulator)"
docker run -d --name "$C" -p "$PORT:5300" -v "$VOL:/data" --user 0 --entrypoint node "$IMAGE" dist/server.js >/dev/null
wait_healthy
curl -fsS -X PUT "$URL/old" >/dev/null
curl -fsS -X PUT --data-binary nested "$URL/old/a/b/c.txt" >/dev/null
stop
[ -n "$(not_node_owned)" ] || fail "setup did not leave root-owned files"
not_node_owned | grep -q '/data/old/a/b/c.txt.meta.json' || fail "setup did not write nested metadata"

echo "--- --user 1000:1000 on a root-owned volume fails and changes nothing"
before=$(not_node_owned)
if docker run --rm --user 1000:1000 -v "$VOL:/data" "$IMAGE" >"$LOG" 2>&1; then
  fail "--user run did not fail"
fi
grep -q 'storage is not writable' "$LOG" || { cat "$LOG"; fail "missing writability error"; }
[ "$(not_node_owned)" = "$before" ] || fail "--user run changed ownership"

echo "--- memory mode leaves the volume alone"
docker run -d --name "$C" -p "$PORT:5300" -v "$VOL:/data" -e S3_MEMORY=true "$IMAGE" >/dev/null
wait_healthy
curl -fsS -X PUT "$URL/mem" >/dev/null
stop
[ "$(not_node_owned)" = "$before" ] || fail "memory mode changed ownership"

echo "--- root-owned volume is fixed on start"
docker run -d --name "$C" -p "$PORT:5300" -v "$VOL:/data" "$IMAGE" >/dev/null
wait_healthy
docker logs "$C" 2>&1 | grep -q 'Fixing ownership of /data' || fail "ownership was not fixed"
[ "$(curl -fsS "$URL/old/a/b/c.txt")" = nested ] || fail "existing object unreadable"
curl -fsS -X PUT --data-binary new "$URL/old/a/b/d.txt" >/dev/null
[ "$(curl -fsS "$URL/old/a/b/d.txt")" = new ] || fail "new object unreadable"
[ -z "$(not_node_owned)" ] || fail "files still not owned by node"
stop

echo "--- a correct volume skips the chown"
docker run -d --name "$C" -p "$PORT:5300" -v "$VOL:/data" "$IMAGE" >/dev/null
wait_healthy
! docker logs "$C" 2>&1 | grep -q 'Fixing ownership' || fail "chown ran on a correct volume"
stop

echo "All Docker smoke tests passed"
