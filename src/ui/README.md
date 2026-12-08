# Hero update: copy every folder in this zip over the repo root, then delete what DELETE.txt says.

After merging:  npm run lint && npm run typecheck && npm run build
Optional (online, needs Google Fonts):  node tools/make-banner.mjs   -> regenerates public/banner.png and og.png from brand/logo.svg
Regenerate the mark data any time:       python3 tools/gen-mark.py   (numpy, scipy, matplotlib)
