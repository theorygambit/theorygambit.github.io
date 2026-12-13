// Turns portraits-src/* into tone maps the site redraws as halftone art (the promo's "Feel" look).
//
//   npm run portraits
//
// Put any number of portraits (png / jpg / webp, ideally on a white or near-white background) into portraits-src/.
// For each one this cuts the subject out (white background removed), reduces it to a small grey tone map with an
// alpha channel, and writes public/portraits/<name>.webp. The site never shows the picture itself: it re-draws the
// tone map as dots, with the colour split, slice reveal and glitch shifts (src/home/PortraitEngine.ts).
//
// The manifest is merged, so you can add a new picture and run this again without the older sources being present.
// Pass --clean to rebuild the manifest from portraits-src/ only.
//
// Pictures made for one placement go in a sub-folder named after it: portraits-src/opening/ and portraits-src/finale/.
// Those are cut to the exact shape of their frame (see FRAMES below and docs/PORTRAITS.md) and shown whole by the site.
// A picture of the wrong shape is cropped from the top and reported.
import { mkdir, readdir, readFile, writeFile, access } from "node:fs/promises";
import { join, parse } from "node:path";

let sharp;
try {
  sharp = (await import("sharp")).default;
} catch {
  console.error("sharp is not installed. Run: npm install");
  process.exit(1);
}

const SRC = "portraits-src";
const OUT = "public/portraits";
const WIDTH = 480; // tone map width in cells; close crops of the face need the extra detail
// One entry per placement. ar is width / height of the frame on screen (src/styles/reader.css, home.css).
const FRAMES = {
  opening: { width: 360, ar: 3 / 4 }, // theory page, top left: 3:4, up to 230 x 307 css px
  finale: { width: 640, ar: 16 / 9 }, // "Pick a door", bottom of the home page: 16:9, up to 520 x 293 css px
};
const clean = process.argv.includes("--clean");

const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Which pixels are background: near-white regions that touch the border, or any large near-white enclosed gap. */
function backgroundMask(rgb, w, h) {
  const near = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) near[i] = Math.min(rgb[i * 3], rgb[i * 3 + 1], rgb[i * 3 + 2]) >= 200 ? 1 : 0;
  const label = new Int32Array(w * h);
  const bg = new Uint8Array(w * h);
  const big = Math.max(300, Math.round(w * h * 0.002));
  let next = 0;
  const stack = [];
  for (let s = 0; s < w * h; s++) {
    if (!near[s] || label[s]) continue;
    next++;
    let size = 0;
    let border = false;
    const members = [];
    stack.push(s);
    label[s] = next;
    while (stack.length) {
      const p = stack.pop();
      members.push(p);
      size++;
      const x = p % w;
      const y = (p / w) | 0;
      if (x === 0 || y === 0 || x === w - 1 || y === h - 1) border = true;
      for (const q of [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, y > 0 ? p - w : -1, y < h - 1 ? p + w : -1]) {
        if (q >= 0 && near[q] && !label[q]) {
          label[q] = next;
          stack.push(q);
        }
      }
    }
    if (border || size >= big) for (const p of members) bg[p] = 1;
  }
  return bg;
}

async function toneMap(file, frame) {
  const path = frame ? join(SRC, frame, file) : join(SRC, file);
  const base = sharp(path).rotate().removeAlpha();
  let size;
  if (frame) {
    const f = FRAMES[frame];
    const meta = await sharp(path).rotate().metadata();
    const ar = meta.width / meta.height;
    if (Math.abs(ar / f.ar - 1) > 0.03) console.warn(`  ${frame}/${file} is ${meta.width}x${meta.height} (${ar.toFixed(3)}); the frame is ${f.ar.toFixed(3)}. It will be cropped from the top.`);
    size = { width: f.width, height: Math.round(f.width / f.ar), fit: "cover", position: "north", kernel: "lanczos3" };
  } else size = { width: WIDTH, kernel: "lanczos3" };
  const { data, info } = await base.resize(size).raw().toBuffer({ resolveWithObject: true });
  const { width: w, height: h } = info;
  const bg = backgroundMask(data, w, h);

  // alpha: 0 inside the background, a soft edge where the subject meets it, 1 elsewhere
  const alpha = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) {
    if (!bg[i]) {
      alpha[i] = 1;
      continue;
    }
    const m = Math.min(data[i * 3], data[i * 3 + 1], data[i * 3 + 2]);
    alpha[i] = 1 - smooth(196, 250, m);
  }

  // tone: the promo's luma weights, with local contrast added so eyes, lips and folds survive the dots, stretched over
  // the subject only, then lifted so dark clothes still read
  const lum = new Float32Array(w * h);
  const grey = Buffer.alloc(w * h);
  for (let i = 0; i < w * h; i++) {
    lum[i] = (data[i * 3] * 0.3 + data[i * 3 + 1] * 0.55 + data[i * 3 + 2] * 0.15) / 255;
    grey[i] = Math.round(lum[i] * 255);
  }
  const blurred = await sharp(grey, { raw: { width: w, height: h, channels: 1 } }).blur(5).raw().toBuffer({ resolveWithObject: true });
  const stride = blurred.info.channels;
  const soft = blurred.data;
  const detail = new Float32Array(w * h);
  const hist = [];
  for (let i = 0; i < w * h; i++) {
    detail[i] = lum[i] + 1.1 * (lum[i] - soft[i * stride] / 255);
    if (alpha[i] > 0.9) hist.push(detail[i]);
  }
  hist.sort((a, b) => a - b);
  const lo = hist[Math.floor(hist.length * 0.02)] ?? 0;
  const hi = hist[Math.floor(hist.length * 0.997)] ?? 1;
  const out = Buffer.alloc(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    const n = Math.min(1, Math.max(0, (detail[i] - lo) / Math.max(0.05, hi - lo)));
    const v = Math.round(255 * (0.07 + 0.93 * Math.pow(n, 0.85)));
    out[i * 4] = out[i * 4 + 1] = out[i * 4 + 2] = v;
    out[i * 4 + 3] = Math.round(alpha[i] * 255);
  }
  // where the head sits sideways, so close crops can centre on it: brightness-weighted centre of the top quarter
  let sx = 0;
  let sw = 0;
  for (let y = 0; y < Math.floor(h * 0.26); y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const wt = alpha[i] * Math.pow(lum[i], 2);
      sx += x * wt;
      sw += wt;
    }
  }
  return { out, w, h, focus: sw ? +(sx / sw / w).toFixed(3) : 0.5 };
}

await mkdir(OUT, { recursive: true });
const IMG = /\.(png|jpe?g|webp)$/i;
const files = (await readdir(SRC)).filter((f) => IMG.test(f)).sort();
let names = [];
let focus = {};
let frames = {};
if (!clean) {
  try {
    const old = JSON.parse(await readFile(join(OUT, "manifest.json"), "utf8"));
    names = old.portraits ?? [];
    focus = old.focus ?? {};
    frames = old.frames ?? {};
  } catch {
    /* first run */
  }
  const kept = [];
  for (const n of names) {
    try {
      await access(join(OUT, n));
      kept.push(n);
    } catch {
      /* file is gone, drop it */
    }
  }
  names = kept;
}
for (const f of files) {
  const name = parse(f).name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const { out, w, h, focus: fx } = await toneMap(f);
  focus[`${name}.webp`] = fx;
  await sharp(out, { raw: { width: w, height: h, channels: 4 } }).webp({ quality: 82, alphaQuality: 92, effort: 5 }).toFile(join(OUT, `${name}.webp`));
  if (!names.includes(`${name}.webp`)) names.push(`${name}.webp`);
  console.log("wrote", `${name}.webp`, `${w}x${h}`, `focus ${fx}`);
}

// Pictures made for one placement.
for (const frame of Object.keys(FRAMES)) {
  let dirFiles = [];
  try {
    dirFiles = (await readdir(join(SRC, frame))).filter((f) => IMG.test(f)).sort();
  } catch {
    /* no folder for this frame */
  }
  if (!dirFiles.length) continue;
  await mkdir(join(OUT, "frames", frame), { recursive: true });
  if (clean) frames[frame] = [];
  const list = frames[frame] ?? [];
  for (const f of dirFiles) {
    const name = parse(f).name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    const { out, w, h, focus: fx } = await toneMap(f, frame);
    focus[`frames/${frame}/${name}.webp`] = fx;
    await sharp(out, { raw: { width: w, height: h, channels: 4 } }).webp({ quality: 82, alphaQuality: 92, effort: 5 }).toFile(join(OUT, "frames", frame, `${name}.webp`));
    if (!list.includes(`${name}.webp`)) list.push(`${name}.webp`);
    console.log("wrote", `frames/${frame}/${name}.webp`, `${w}x${h}`, `focus ${fx}`);
  }
  frames[frame] = list;
}
await writeFile(join(OUT, "manifest.json"), JSON.stringify({ portraits: names, frames, focus }, null, 2) + "\n");
console.log(`${names.length} portrait(s) and ${Object.values(frames).flat().length} frame picture(s) in manifest`);
