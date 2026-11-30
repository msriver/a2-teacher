#!/usr/bin/env bash
# 최신 코드로 업데이트하고 봇을 재시작한다: ./deploy/update.sh
set -euo pipefail
cd "$(dirname "$0")/.."

git pull --ff-only
npm ci --omit=dev
# 커맨드 정의(src/commands.js)가 바뀌었을 때만 다시 등록해도 되지만, 매번 해도 문제없다
npm run deploy
sudo systemctl restart a2-teacher
sleep 2
systemctl --no-pager --lines=5 status a2-teacher
