# Portrait sources

Drop the host portraits here (png, jpg or webp, a person on a white or near-white background), then run:

    npm install        # once, installs sharp
    npm run portraits

For each picture the tool cuts the subject out of the white, reduces it to a small grey tone map with a soft edge, and
writes `public/portraits/<name>.webp` plus `public/portraits/manifest.json`. The site never shows the picture itself: it
redraws the tone map as halftone dots (`src/home/PortraitEngine.ts`), with the colour split, sliced reveal and glitch
shifts of the promo's Feel slide.

- The manifest is merged, so adding a picture and running the tool again keeps the older ones even if their sources are gone. Use `npm run portraits -- --clean` to rebuild it from this folder only.
- To remove a portrait, delete its `.webp` from `public/portraits/` and its name from `manifest.json`.
- The originals are not shipped (only `public/` is deployed). Keeping them in this folder is optional.
- Placements: the cover uses the top-level pictures; the theory-page opening and the closing "Pick a door" section use the framed sets below.

## Framed sets (theory-page opening and the closing footer)

Two sub-folders hold pictures that are shown whole, edge to edge, inside a fixed frame:

- `opening/` - 3:4 (1086x1448), the portrait at the head of every theory page. Which one is shown follows the theory's number.
- `footer/` - 16:9 (1672x941), the "Pick a door" frame at the end of the home page; it shifts to the next picture on its own.

Put the pictures in the folder (white background, the same ratio as the frame), run `npm run portraits`, and the manifest lists
them under `sets`. Add as many as you like; no code changes. The frames are drawn with finer dots than the cover so a whole
figure stays readable in a small box.
