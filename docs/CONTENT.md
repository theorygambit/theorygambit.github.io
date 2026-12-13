# Adding theory text

The book reads every `.txt` file in `src/content/compendium/` at build time. Drop in the next part (for example
`part-02-chapter-2.txt`) in the same format as `part-01-chapter-1.txt` and everything activates by itself: the theory
pages, table of contents, chapter lists, search, progress, the 118-dot map on the home page and the links between pages.

- Entries are matched to the 118 theories by title first, then by chapter numeral and number (`[II.3]`).
- A theory without text shows a finished "full entry soon" page with its idea, a teaser and a Play button. Nothing is dead.
- The parser reports problems as warnings (unknown or duplicate entry, a source number cited but not listed).
  `npm test` fails on any warning in the shipped text.
- Nine parts per entry: definition, plain language, problem, history, maths, examples, relationships, limits, sources.

## Portraits

Put the mascot images in `portraits-src/` and run `npm run portraits`. The site shows them as halftone art in its own
colours; the originals are never shipped. Until then a drawn figure is used.

## Deploying

`.github/workflows/deploy.yml` builds with `BASE_PATH` from GitHub Pages, so both `user.github.io` and
`user.github.io/repo/` work. The build copies `index.html` to `404.html` so deep links open the app.
