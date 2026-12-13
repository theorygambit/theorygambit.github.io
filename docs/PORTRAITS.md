# Portraits: exact frames

The site never shows a portrait photo. `tools/make-portraits.mjs` turns it into a small grey tone map and
`src/home/PortraitEngine.ts` redraws that as halftone dots. Two placements have their own frame. A picture made for a
frame is shown whole; without one, the placement falls back to a crop of the general portraits (`portraits-src/*.png`).

| Placement | Where | Frame ratio | Size on screen (css px) at 360 / 390 / 430 / 560+ wide | Master image | Tone map made by the tool |
|---|---|---|---|---|---|
| `opening` | top left of every theory page | 3:4 | 166x222 / 182x243 / 203x270 / 230x307 | 960 x 1280 | 360 x 480 |
| `finale` | "Pick a door", bottom of the home page | 16:9 | 320x180 / 350x197 / 390x219 / 520x293 | 1920 x 1080 | 640 x 360 |

Frame widths come from the page gutter (20px each side, column at most 560px): `opening` is 52 % of the content width,
at most 230px; `finale` is the full content width. The dot grid is only about 51 x 68 (opening) and 84 x 47 (finale)
dots, so a master bigger than the one above adds nothing.

## How to make a picture

1. One person on a pure white or near white background, JPG or PNG, exactly the ratio above. A different ratio is
   cropped from the top and reported.
2. Safe area. The picture fades out toward the left and right edges (the outer 16 % on the left, 12 % on the right) and
   toward the bottom (from 55 % to 93 % of the height). Keep the head and the face inside x 16 %-88 % and the top half.
   It drifts about 5px with the finger and pulses 1 %, so leave 4 % of space above the head.
3. `opening`: head and shoulders. `finale`: head and a little of the shoulders, centred a little left of the middle,
   because the title overlaps the bottom 20px.
4. Put them in `portraits-src/opening/` and `portraits-src/finale/` and run `npm run portraits`. The tool writes
   `public/portraits/frames/<frame>/<name>.webp` and lists them in `public/portraits/manifest.json` under `frames`.
   Several pictures per frame are fine; they shift through each other.
5. To go back to the crop of the general portraits, delete the frame's entry from `frames` in the manifest.
