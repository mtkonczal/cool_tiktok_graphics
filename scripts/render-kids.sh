#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
Rscript scripts/export-kids-data.R
Rscript scripts/export-stock-data.R
npx tsc --noEmit
npx remotion render src/kids/KidsCharts.tsx KidsIncome out/third-kid-graphics/2026-10-20-three-kids-by-income-no-ci.mp4 --concurrency=2 --muted --log=error
npx remotion render src/kids/KidsCharts.tsx KidsHistory out/third-kid-graphics/2026-10-20-three-kids-history-morph-comparison.mp4 --concurrency=2 --muted --log=error

npx remotion render src/kids/KidsCharts.tsx StockOwnership out/third-kid-graphics/2026-10-19-stock-ownership.mp4 --concurrency=2 --muted --log=error

npx remotion render src/kids/KidsCharts.tsx KidsTitle out/third-kid-graphics/2026-10-20-third-kid-title.mp4 --concurrency=2 --muted --log=error
