#!/usr/bin/env bash
# Contract: the real classifier (Haiku, through `claude -p "/jev …"`) names the expected task
# type for at least MIN of the cases in cases.tsv. Prints each miss and exits 1 below MIN.
# Costs one Haiku call per case; no model turn runs. Needs jev installed and enabled.
set -u
HERE="$(cd "$(dirname "$0")" && pwd)"
MIN="${MIN:-80}" # percent
OUT="$(mktemp -d)"
trap 'rm -rf "$OUT"' EXIT

n=0
while IFS=$'\t' read -r expected prompt; do
  [ -z "$expected" ] && continue
  n=$((n + 1))
  printf '%s\t%s\n' "$expected" "$prompt" > "$OUT/$n.case"
done < "$HERE/cases.tsv"

# /jev prints `jev · <task>/<level> → …` in the installed language; Spanish labels map back to ids.
classify() { # file
  local prompt got
  prompt="$(cut -f2- "$1")"
  got="$(cd "$OUT" && claude -p "/jev $prompt" 2>/dev/null | sed -n 's/.*jev · \([a-z]*\)\/.*/\1/p' | head -1 |
    sed -e 's/^charla$/chat/' -e 's/^explorar$/explore/' -e 's/^planear$/plan/' -e 's/^implementar$/implement/' \
      -e 's/^depurar$/debug/' -e 's/^revisar$/review/' -e 's/^texto$/writing/')"
  printf '%s\n' "${got:-no-answer}" > "${1%.case}.got"
}
export -f classify
export OUT
ls "$OUT"/*.case | xargs -P 6 -I{} bash -c 'classify "$@"' _ {}

hits=0
for f in "$OUT"/*.case; do
  expected="$(cut -f1 "$f")"; prompt="$(cut -f2- "$f")"
  read -r task < "${f%.case}.got"
  if [ "$task" = "$expected" ]; then
    hits=$((hits + 1))
  else
    printf 'miss  expected %-10s got %-10s  %s\n' "$expected" "$task" "$prompt"
  fi
done

pct=$((hits * 100 / n))
echo "jev eval: $hits/$n ($pct %), minimum $MIN %"
[ "$pct" -ge "$MIN" ]
