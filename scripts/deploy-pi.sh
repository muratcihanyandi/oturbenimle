#!/usr/bin/env bash
# Build on the Pi (arm64, native = fast), push to GHCR, then pull that image back
# down and restart the container. Run this ON the Raspberry Pi.
#
#   ./scripts/deploy-pi.sh                 # build + push :latest and :<sha> + deploy
#   ./scripts/deploy-pi.sh --no-push       # build + deploy locally, skip GHCR
#   ./scripts/deploy-pi.sh --deploy-only   # just pull :latest and restart
set -euo pipefail
cd "$(dirname "$0")/.."

IMAGE_REPO="${IMAGE_REPO:-ghcr.io/muratcihanyandi/oturbenimle}"
TAG="${TAG:-latest}"
SHA="$(git rev-parse --short HEAD 2>/dev/null || echo dev)"
MODE="${1:-}"

if [ "$MODE" != "--deploy-only" ]; then
  echo "==> Build ${IMAGE_REPO}:${TAG} (+ :${SHA})"
  docker build --target runtime \
    -t "${IMAGE_REPO}:${TAG}" -t "${IMAGE_REPO}:${SHA}" .

  if [ "$MODE" != "--no-push" ]; then
    echo "==> Push to GHCR"
    docker push "${IMAGE_REPO}:${SHA}"
    docker push "${IMAGE_REPO}:${TAG}"
  fi
fi

echo "==> Pull from GHCR and restart"
export OTURBENIMLE_IMAGE="${IMAGE_REPO}:${TAG}"
docker compose pull
docker compose up -d --remove-orphans

echo "==> Waiting for health"
for _ in $(seq 1 30); do
  if curl -fsS http://127.0.0.1:3050/health >/dev/null 2>&1; then
    echo "OK: http://127.0.0.1:3050/health"
    exit 0
  fi
  sleep 2
done
echo "WARN: health endpoint did not answer in 60s" >&2
docker compose ps
exit 1
