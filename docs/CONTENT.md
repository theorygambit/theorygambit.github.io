# Adding theory text

The book reads every `.txt` file in `src/content/compendium/` at build time. Drop in the next part (for example
`part-08-chapter-6.txt`) in the same format as `part-01-chapter-1.txt` and everything activates by itself: the theory
pages, table of contents, chapter lists, search, progress, the 118-dot map on the home page and the links between pages.

- Entries are matched to the 118 theories by title first, then by chapter numeral and number (`[II.3]`).
- A theory without text shows a finished "full entry soon" page with its idea, a teaser and a Play button. Nothing is dead.
- The parser reports problems as warnings (unknown or duplicate entry, a source number cited but not listed).
  `npm test` fails on any warning in the shipped text.
- Nine parts per entry: definition, plain language, problem, history, maths, examples, relationships, limits, sources.

## What is in the book now

Parts 01 to 07 hold 42 entries: Chapter I (1-12), II (1-3), III (1-5), IV (1-9), V (1-2), VII (1, 2, 4, 5, 6, 11) and
VIII (1, 2, 3, 9, 10). A file may hold more than one chapter (`part-07-chapters-7-8.txt` does). Example headings in
any of the four styles used so far are accepted, and so are "Worked example" and "Fully worked numerical example".

## Portraits

Put the mascot images in `portraits-src/` and run `npm run portraits`. The site shows them as halftone art in its own
colours; the originals are never shipped. Until then a drawn figure is used.

## Deploying

`.github/workflows/deploy.yml` builds with `BASE_PATH` from GitHub Pages, so both `user.github.io` and
`user.github.io/repo/` work. The build copies `index.html` to `404.html` so deep links open the app.
