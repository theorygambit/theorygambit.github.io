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

async function toneMap(file) {
  const base = sharp(join(SRC, file)).rotate().removeAlpha();
  const { data, info } = await base.resize({ width: WIDTH, kernel: "lanczos3" }).raw().toBuffer({ resolveWithObject: true });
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
const files = (await readdir(SRC)).filter((f) => /\.(png|jpe?g|webp)$/i.test(f)).sort();
let names = [];
let focus = {};
let sets = {};
if (!clean) {
  try {
    const old = JSON.parse(await readFile(join(OUT, "manifest.json"), "utf8"));
    names = old.portraits ?? [];
    focus = old.focus ?? {};
    sets = old.sets ?? {};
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
// Framed sets: every sub-folder of portraits-src/ (opening/ for the 3:4 theory-page frame, footer/ for the 16:9 closing
// frame) becomes its own list in the manifest. A set is shown whole, so its pictures should already have the frame's ratio.
for (const dir of (await readdir(SRC, { withFileTypes: true })).filter((d) => d.isDirectory()).map((d) => d.name).sort()) {
  const list = (await readdir(join(SRC, dir))).filter((f) => /\.(png|jpe?g|webp)$/i.test(f)).sort();
  if (!list.length) continue;
  await mkdir(join(OUT, dir), { recursive: true });
  const made = [];
  for (const f of list) {
    const name = parse(f).name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    const { out, w, h } = await toneMap(join(dir, f));
    await sharp(out, { raw: { width: w, height: h, channels: 4 } }).webp({ quality: 82, alphaQuality: 92, effort: 5 }).toFile(join(OUT, dir, `${name}.webp`));
    made.push(`${dir}/${name}.webp`);
    console.log("wrote", `${dir}/${name}.webp`, `${w}x${h}`);
  }
  sets[dir] = made;
}
await writeFile(join(OUT, "manifest.json"), JSON.stringify({ portraits: names, focus, sets }, null, 2) + "\n");
console.log(`${names.length} portrait(s) and ${Object.keys(sets).length} framed set(s) in manifest`);
