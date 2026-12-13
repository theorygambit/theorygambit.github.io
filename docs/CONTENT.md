# Adding theory text

The book reads every `.txt` file in `src/content/compendium/` at build time. Drop in the next part (for example
`chapter-06.txt`) in the same format as `chapter-01.txt` and everything activates by itself: the theory
pages, table of contents, chapter lists, search, progress, the 118-dot map on the home page and the links between pages.

- Entries are matched to the 118 theories by title first, then by chapter numeral and number (`[II.3]`).
- A theory without text shows a finished "full entry soon" page with its idea, a teaser and a Play button. Nothing is dead.
- The parser reports problems as warnings (unknown or duplicate entry, a source number cited but not listed).
  `npm test` fails on any warning in the shipped text.
- Nine parts per entry: definition, plain language, problem, history, maths, examples, relationships, limits, sources.

## What is in the book now

One file per chapter, named `chapter-01.txt` to `chapter-10.txt`. A chapter file holds the chapter introduction and
every entry written so far, in order. When more entries of a chapter arrive, add them to that chapter's file (do not
start a new file for the same chapter).

44 entries are ready: Chapter I (1-12), II (1-3), III (1-5), IV (1-9), V (1-2), VII (1, 2, 4, 5, 6, 11) and
VIII (1, 2, 3, 5, 7, 9, 10). Chapters VI, IX and X have no text yet. Example headings in any of the four styles used so
far are accepted, and so are "Worked example" and "Fully worked numerical example".

## Portraits

Put the mascot images in `portraits-src/` and run `npm run portraits`. The site shows them as halftone art in its own
colours; the originals are never shipped. Until then a drawn figure is used.

## Deploying

`.github/workflows/deploy.yml` builds with `BASE_PATH` from GitHub Pages, so both `user.github.io` and
`user.github.io/repo/` work. The build copies `index.html` to `404.html` so deep links open the app.
