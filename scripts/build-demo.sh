#!/usr/bin/env bash
# Builds the standalone playtest demo (level list + Play Test view) into one HTML file.
# Usage: scripts/build-demo.sh [esbuild-binary] [out-dir]
set -euo pipefail
ESBUILD="${1:-npx esbuild}"
OUT="${2:-demo-dist}"
mkdir -p "$OUT"
node node_modules/tailwindcss/lib/cli.js -i src/index.css -o "$OUT/app.css" --minify
$ESBUILD src/demo/main.tsx --bundle --minify --jsx=automatic --loader:.css=empty --loader:.mp3=dataurl \
  --define:process.env.NODE_ENV='"production"' --outfile="$OUT/app.js"
python3 - "$OUT" <<'PY'
import sys, pathlib
out = pathlib.Path(sys.argv[1])
css = (out / 'app.css').read_text()
js = (out / 'app.js').read_text().replace('</script', '<\\/script')
tpl = pathlib.Path('src/demo/index.template.html').read_text()
(out / 'index.html').write_text(tpl.replace('/*CSS*/', css).replace('/*JS*/', js))
PY
echo "Built $OUT/index.html"
