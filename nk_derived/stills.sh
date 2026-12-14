#!/usr/bin/env bash
# Render NKSpeedrun checkpoint stills at the given times (seconds) and tile
# them into one strip. Usage: nk_derived/stills.sh OUTDIR "16.5 31 48" [props-json]
set -euo pipefail
out=$1; times=$2; props=${3:-'{}'}
mkdir -p "$out"
npx remotion bundle src/index.ts --out-dir "$out/bundle" --log=error >/dev/null
files=()
for t in $times; do
  f=$(python3 -c "print(round($t*30))")
  npx remotion still "$out/bundle" NKSpeedrun "$out/t$t.png" --frame="$f" --props="$props" --log=error
  files+=("$out/t$t.png")
done
args=(); filt=""; n=0
for f in "${files[@]}"; do args+=(-i "$f"); filt+="[$n]scale=432:-1[v$n];"; n=$((n+1)); done
for i in $(seq 0 $((n-1))); do filt+="[v$i]"; done
if [ "$n" -eq 1 ]; then ffmpeg -y -v error -i "${files[0]}" -vf scale=432:-1 "$out/strip.jpg"; else ffmpeg -y -v error "${args[@]}" -filter_complex "${filt}hstack=$n" "$out/strip.jpg"; fi
echo "$out/strip.jpg"
