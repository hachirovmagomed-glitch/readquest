#!/usr/bin/env bash
# Build a clean static site into dist/ (GitHub Pages / any static host).
set -euo pipefail
ROOT="$(cd "$(dirname "$0")" && pwd)"
# RQ_NS: 'rq' (main, dist/ → /readquest/) or 'rqt' (test build, dist/test/ → /readquest/test/).
# Test build: run AFTER the main build (main build wipes dist/). Local only for now.
NS="${RQ_NS:-rq}"
case "$NS" in rq) DIST="${RQ_DIST:-$ROOT/dist}";; rqt) DIST="${RQ_DIST:-$ROOT/dist/test}";; *) echo "RQ_NS must be rq or rqt" >&2; exit 1;; esac
rm -rf "$DIST"
mkdir -p "$DIST/storage" "$DIST/icons"

# Entry: index.html is the MVP app (also keep app.html for deep links)
cp "$ROOT/app.html" "$DIST/index.html"
cp "$ROOT/app.html" "$DIST/app.html"
cp "$ROOT/reader-session.js" "$DIST/reader-session.js"
cp "$ROOT/game-awards.js" "$DIST/game-awards.js"
cp "$ROOT/manifest.webmanifest" "$DIST/manifest.webmanifest"
if [ "$NS" = rq ]; then
  cp "$ROOT/icons/"*.png "$DIST/icons/"
else
  # Test build: Интерфейс's test icons + manifest snippet (vendored into source/icons-test, source/manifest-test.json)
  cp "$ROOT/icons-test/"* "$DIST/icons/"
  cp "$ROOT/icons-test/icon-test-192.png" "$DIST/icons/icon-192.png"   # favicon / apple-touch-icon links in app.html
  python3 - "$ROOT/manifest.webmanifest" "$ROOT/manifest-test.json" "$DIST/manifest.webmanifest" << 'EOP'
import json,sys
main=json.load(open(sys.argv[1])); snip=json.load(open(sys.argv[2]))
for k in ('background_color','theme_color'):
    if snip.get(k,main[k]).lower()!=main[k].lower(): sys.exit(f'test manifest {k} {snip[k]} != main {main[k]}')
m=dict(main); m.update(snip); m.pop('orientation',None)
for k in ('id','start_url','scope'): assert m[k]=='/readquest/test/', (k,m[k])
json.dump(m,open(sys.argv[3],'w'),ensure_ascii=False,indent=2)
EOP
fi
cp "$ROOT/sw.js" "$DIST/sw.js"
# 1в: design tokens — the ONE source is handoff/stage1-final/tokens.css (Интерфейс); app.html links it before its own styles
TOK="${RQ_TOKENS:-$ROOT/../handoff/stage1-final/tokens.css}"
[ -f "$TOK" ] || { echo "build-dist: tokens.css not found at $TOK" >&2; exit 1; }
cp "$TOK" "$DIST/tokens.css"
# 1в: free skin «Карандашный» (handoff/skins/karandashny/tokens.rq.css) appended to the same file: no extra request / precache entry
SKTOK="${RQ_SKIN_TOKENS:-$ROOT/../handoff/skins/karandashny/tokens.rq.css}"
[ -f "$SKTOK" ] || { echo "build-dist: karandashny tokens.rq.css not found at $SKTOK" >&2; exit 1; }
{ printf '\n'; cat "$SKTOK"; } >> "$DIST/tokens.css"
# Shop skins with app styling: handoff/skins/<dir>/tokens.css appended the same way. The pack's Google Fonts @import is dropped
# (offline PWA, and @import is invalid mid-file): the fonts ship as woff2 in fonts/, @font-face in skins/skins.css.
for SK in ${RQ_SHOP_SKINS:-ellada babochkovyi celestial alisa starry}; do
  F="${RQ_SKINS_DIR:-$ROOT/../handoff/skins}/$SK/tokens.css"; [ -f "$F" ] || { echo "build-dist: skin tokens not found: $F" >&2; exit 1; }
  { printf '\n'; grep -v '^@import' "$F"; } >> "$DIST/tokens.css"
done
if grep -q '@import' "$DIST/tokens.css"; then echo "build-dist: @import left in tokens.css" >&2; exit 1; fi
mkdir -p "$DIST/skins"; cp "$ROOT/skins/"*.css "$DIST/skins/"
cp "$ROOT/skins/starry-trails.webp" "$DIST/skins/"
cp -R "$ROOT/skins/shop-covers" "$ROOT/skins/shop-previews" "$DIST/skins/"

# Stage 1a: classic scripts cut out of app.html live in js/ (copied for both rq and rqt; only *.js, no notes/dotfiles).
# Each gets ?v=BUILD in the HTML (below) and in the SW precache, so a new HTML never gets an old file from SW/HTTP cache.
if [ -d "$ROOT/js" ]; then
  (cd "$ROOT" && find js -type f -name '*.js' -print0) | while IFS= read -r -d '' f; do
    mkdir -p "$DIST/$(dirname "$f")"; cp "$ROOT/$f" "$DIST/$f"
  done
fi

# Storage modules only (no harness)
for f in schema.js idb.js state.js sessions.js events.js migrate-v6.js adapter.js index.js; do
  cp "$ROOT/storage/$f" "$DIST/storage/$f"
done

# Build marker + cache-busting (phones must not keep an old module graph).
# Every relative ES-module specifier gets the SAME ?v=BUILD, so module identity stays consistent.
BUILD="${RQ_BUILD:-$(date +%Y%m%d-%H%M)}"
for f in "$DIST/index.html" "$DIST/app.html"; do
  sed -i -E "s/__RQ_NS__/$NS/g; s/__RQ_BUILD__/$BUILD/g; s#(from ')(\./[^']+\.js)'#\1\2?v=$BUILD'#g; s#(<script src=\")(js/[^\"?]+\.js)\"#\1\2?v=$BUILD\"#g; s#(<link rel=\"stylesheet\" href=\")([^\"?:]+\.css)\"#\1\2?v=$BUILD\"#g" "$f"
done
# Guard: every local <script src> in the pages carries ?v=<this build> and points to a file in dist (else: mixed builds / 404 → watchdog).
for f in "$DIST/index.html" "$DIST/app.html"; do
  bad=$(grep -oE '<script[^>]* src="[^"]*"' "$f" | sed -E 's/.* src="([^"]*)"/\1/' | grep -vE '^(https?:)?//' | while read -r s; do
    case "$s" in *"?v=$BUILD") [ -f "$DIST/${s%%\?*}" ] || echo "missing:$s";; *) echo "no-v:$s";; esac; done || true)
  if [ -n "$bad" ]; then echo "build-dist: bad <script src> in $(basename "$f"): $bad (rule: write src FIRST — <script src=\"js/x.js\" defer>; the ?v= rewrite only matches '<script src=\"js/')" >&2; exit 1; fi
done
# ES modules (storage/, reader-session, game-awards): every quoted relative './x.js' gets ?v=BUILD.
# NOT js/: classic scripts cut out of app.html get exactly the rules their inline code had in the HTML — the SAME sed as the
# pages above: markers __RQ_NS__/__RQ_BUILD__ (js/core-a.js: const RQ_BUILD='__RQ_BUILD__'), `from './x.js'` and
# `<script src="js/…">` → ?v=; NOT the module rule, so a string like './x.js' inside them stays byte-identical
# (test/scriptv.test.mjs «split» re-inlines js/ and diffs against the base build).
find "$DIST" -name '*.js' ! -path "$DIST/js/*" -print0 | xargs -0 sed -i -E "s#'(\.{1,2}/[^'?]+\.js)'#'\1?v=$BUILD'#g"
if [ -d "$DIST/js" ]; then
  find "$DIST/js" -name '*.js' -print0 | xargs -0 -r sed -i -E "s/__RQ_NS__/$NS/g; s/__RQ_BUILD__/$BUILD/g; s#(from ')(\./[^']+\.js)'#\1\2?v=$BUILD'#g; s#(<script src=\")(js/[^\"?]+\.js)\"#\1\2?v=$BUILD\"#g"
fi
# Guard: no build marker left anywhere in the pages or in js/ (a marker in a cut-out file would show «__RQ_BUILD__» as the build).
left=$(grep -lE '__RQ_(NS|BUILD)__' "$DIST/index.html" "$DIST/app.html" $( [ -d "$DIST/js" ] && find "$DIST/js" -name '*.js' ) 2>/dev/null || true)
if [ -n "$left" ]; then echo "build-dist: build marker left in: $left" >&2; exit 1; fi
echo "Build marker: $BUILD (NS=$NS)"

# 21.10 перевод: Firefox Translations engine (Bergamot 0.4.9, MPL-2.0) — NOT precached (wasm 5 MB); js/translate.js caches it in NS_tr on «Скачать пакет»
mkdir -p "$DIST/vendor/bergamot/worker"
cp "$ROOT/vendor/bergamot/translator.js" "$ROOT/vendor/bergamot/LICENSE" "$DIST/vendor/bergamot/"
cp "$ROOT/vendor/bergamot/worker/"* "$DIST/vendor/bergamot/worker/"

# Vendored pdf.js (3.11.174, Apache-2.0) + its worker — copied AFTER the ?v= rewrite so the library is byte-identical.
mkdir -p "$DIST/vendor/pdfjs"
cp "$ROOT/vendor/pdfjs/pdf.min.js" "$ROOT/vendor/pdfjs/pdf.worker.min.js" "$ROOT/vendor/pdfjs/LICENSE" "$DIST/vendor/pdfjs/"
# 28.10 vendored JSZip (3.10.2, MIT) for EPUB / .fb2.zip — was loaded from cdnjs, so EPUB could not be added offline
mkdir -p "$DIST/vendor/jszip"
cp "$ROOT/vendor/jszip/jszip.min.js" "$ROOT/vendor/jszip/LICENSE" "$DIST/vendor/jszip/"
# 28.10 распознавание сканов: tesseract.js 7.0.0 (Apache-2.0) API + worker, precached (175 КБ); движок wasm и языки — main /ocr/
# (tools/gen-ocr-pack.py), в кэш NS_ocr по кнопке «Скачать» (js/ocr.js)
mkdir -p "$DIST/vendor/tesseract"
cp "$ROOT/vendor/tesseract/tesseract.min.js" "$ROOT/vendor/tesseract/worker.min.js" "$ROOT/vendor/tesseract/LICENSE" "$DIST/vendor/tesseract/"

# «Карандашный» fonts: Caveat (headings) + Nunito (UI text), SIL OFL 1.1, subset Latin+Cyrillic woff2 — precached like every other file in dist
mkdir -p "$DIST/fonts"
cp "$ROOT/fonts/"*.woff2 "$ROOT/fonts/OFL.txt" "$DIST/fonts/"

# Герои скина «Небесный» (webp, режет tools/gen-celestial-heroes.py) — precached
# 25.10 портреты авторов в «Приключениях» (Wikimedia Commons, общественное достояние; hero/authors/credits.json) — precached
mkdir -p "$DIST/hero/authors"; cp "$ROOT/hero/authors/"*.webp "$ROOT/hero/authors/credits.json" "$DIST/hero/authors/"
mkdir -p "$DIST/hero/celestial/dress"; cp "$ROOT/hero/celestial/"*.webp "$DIST/hero/celestial/"; cp "$ROOT/hero/celestial/dress/"*.webp "$DIST/hero/celestial/dress/"  # + одежда на манекенах (tools/gen-celestial-dress.py)

# «Путь читателя»: texts of the map books (public domain) — NOT precached, fetched once on «Взять в библиотеку», then IDB
if ls "$ROOT/books/"*.txt >/dev/null 2>&1; then mkdir -p "$DIST/books"; cp "$ROOT/books/"*.txt "$DIST/books/"; fi
# Service worker: inject build + precache list (JS gets the same ?v=BUILD the pages request)
PRE=$(cd "$DIST" && find . -type f ! -name sw.js ! -name README.txt ! -name LICENSE ! -path './books/*' ! -path './vendor/bergamot/*' | sed 's#^\./##' | sort | while read -r f; do
  case "$f" in vendor/*) echo "\"$f\"";; *.js|*.css) echo "\"$f?v=$BUILD\"";; *) echo "\"$f\"";; esac; done | paste -sd, -)
# 17.10: stylesheets are versioned like scripts (a page under the old SW got new JS + old skins.css: half a skin). Guard: no bare local <link rel=stylesheet>.
for f in "$DIST/index.html" "$DIST/app.html"; do [ -f "$f" ] || continue
  bare=$(grep -oE '<link rel="stylesheet" href="[^"]+"' "$f" | sed -E 's/.*href="([^"]+)"/\1/' | grep -vE '^https?:' | grep -v "?v=$BUILD" || true)
  if [ -n "$bare" ]; then echo "build-dist: stylesheet without ?v=$BUILD in $(basename "$f"): $bare" >&2; exit 1; fi; done
sed -i "s/__RQ_NS__/$NS/g; s/__RQ_BUILD__/$BUILD/g; s#__RQ_PRECACHE__#[\"./\",$PRE]#" "$DIST/sw.js"

# Tiny README for deployers
cat > "$DIST/README.txt" << 'EOR'
ReadQuest static build
----------------------
Upload the contents of this folder to GitHub Pages (or any static host).

Open: https://<user>.github.io/<repo>/
Under a project site the app uses relative paths (./storage/...), so it works
at https://<user>.github.io/<repo>/ as well as at the domain root.

No build step, no server API, no login required. Books & progress stay in the
browser (localStorage + IndexedDB).
EOR

echo "Built $DIST"
find "$DIST" -type f | sort | sed "s|$DIST/||"
