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
- Placements: the cover, the closing "Pick a door" section and the opening of every theory page each start on a different portrait and shift through the rest on their own, so more portraits means more variety with no code change.
