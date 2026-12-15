#!/usr/bin/env bash
set -e

echo "=== [1/4] Installing Docker & Docker Compose (if missing) ==="
if ! command -v docker &> /dev/null; then
  curl -fsSL https://get.docker.com | sh
  systemctl enable --now docker
fi

echo "=== [2/4] Building & Starting Playwright Scraper + n8n ==="
docker compose up -d --build

echo "=== [3/4] Waiting for n8n container to initialize ==="
sleep 10

if [ -f "./workflows/workflow.json" ]; then
  echo "=== [4/4] Importing workflow.json into n8n ==="
  docker exec -u node n8n-lead-scraper n8n import:workflow --input=/backup/workflows/workflow.json
fi

source .env
echo ""
echo "Deployment complete!"
echo "Open n8n at: http://${VPS_HOST}:5678"