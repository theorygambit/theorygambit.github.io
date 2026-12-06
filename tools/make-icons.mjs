// Regenerates every logo asset from the one master, brand/logo.png (the mark on black):
//   public/favicon.svg, public/favicon.ico, public/apple-touch-icon*.png, public/icons/*.png
// The mark is always centred on its own bounding box, so it sits dead centre in every icon.
// Needs `sharp`:  npm i -D sharp && node tools/make-icons.mjs
import sharp from "sharp";
import { writeFileSync, mkdirSync } from "node:fs";

const SRC = new URL("../brand/logo.png", import.meta.url).pathname;
// Bounding box of the mark inside logo.png (measured once: x 293..960, y 41..1190 at brightness 40, i.e. ignoring the faintest tip glow).
const BOX = { x0: 293, x1: 960, y0: 41, y1: 1190 };
const CX = (BOX.x0 + BOX.x1) / 2;
const CY = (BOX.y0 + BOX.y1) / 2;
const BOX_H = BOX.y1 - BOX.y0;

const BG = (size) =>
  Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 512 512"><defs><radialGradient id="bg" cx="50%" cy="-6%" r="95%"><stop offset="0" stop-color="#1b1d21"/><stop offset="0.6" stop-color="#0c0d10"/><stop offset="1" stop-color="#08090b"/></radialGradient></defs><rect width="512" height="512" fill="url(#bg)"/></svg>`);

/** One opaque square icon: the mark's bounding box is centred, and is `fill` of the height. */
async function icon(size, fill) {
  const s = (fill * size) / BOX_H;
  const w = Math.round(1254 * s);
  const mark = await sharp(SRC).linear(255 / 249, -6 * (255 / 249)).resize(w, w, { kernel: "lanczos3" }).png().toBuffer();
  const left = Math.round(size / 2 - CX * s);
  const top = Math.round(size / 2 - CY * s);
  return sharp(BG(size)).composite([{ input: mark, left, top, blend: "screen" }]).png({ compressionLevel: 9 });
}

// The vector mark for the favicon, drawn in logo.png coordinates and centred by one transform.
const favicon = (fill = 0.8) => {
  const s = (fill * 512) / BOX_H;
  const tri = (a, b, c) => `M${a}L${b}L${c}Z`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><defs>
  <radialGradient id="bg" cx="50%" cy="-6%" r="95%"><stop offset="0" stop-color="#1b1d21"/><stop offset="0.6" stop-color="#0c0d10"/><stop offset="1" stop-color="#08090b"/></radialGradient>
  <linearGradient id="m" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f1ede2"/><stop offset="0.55" stop-color="#cfc8b6"/><stop offset="1" stop-color="#e4dfd0"/></linearGradient>
</defs><rect width="512" height="512" fill="url(#bg)"/><g transform="translate(256 256) scale(${s.toFixed(5)}) translate(${-CX} ${-CY})" fill="url(#m)">
<path d="M718.5 289A330 330 0 0 1 718.5 923M536.5 923A330 330 0 0 1 536.5 289" fill="none" stroke="url(#m)" stroke-width="5" stroke-linecap="round"/>
<path fill-rule="evenodd" d="${tri("627.5 388", "348 803", "906 803")}${tri("627.5 462", "428 762", "827 762")}"/>
<path fill-rule="evenodd" d="${tri("627.5 530", "505 718", "752 718")}${tri("627.5 556", "528 704", "727 704")}"/>
<path d="M627.5 29Q631 255 687 278Q631 301 627.5 385Q624 301 568 278Q624 255 627.5 29Z"/>
<path d="M627.5 1205Q631 953 687 930Q631 907 627.5 805Q624 907 568 930Q624 953 627.5 1205Z"/>
<circle cx="627.5" cy="278" r="8" fill="#08090b" stroke="#e8e3d6" stroke-width="3"/><circle cx="627.5" cy="930" r="8" fill="#08090b" stroke="#e8e3d6" stroke-width="3"/>
</g></svg>`;
};

/** A .ico that carries PNG frames. */
const ico = (frames) => {
  const head = Buffer.alloc(6 + 16 * frames.length);
  head.writeUInt16LE(1, 2);
  head.writeUInt16LE(frames.length, 4);
  let off = head.length;
  frames.forEach(({ size, png }, i) => {
    const o = 6 + 16 * i;
    head[o] = size; head[o + 1] = size; head.writeUInt16LE(1, o + 4); head.writeUInt16LE(32, o + 6);
    head.writeUInt32LE(png.length, o + 8); head.writeUInt32LE(off, o + 12);
    off += png.length;
  });
  return Buffer.concat([head, ...frames.map((f) => f.png)]);
};

mkdirSync("public/icons", { recursive: true });
writeFileSync("public/favicon.svg", favicon());
const jobs = [
  ["apple-touch-icon.png", 180, 0.8],
  ["icons/apple-touch-icon.png", 180, 0.8],
  ["apple-touch-icon-precomposed.png", 180, 0.8],
  ["icons/icon-192.png", 192, 0.8],
  ["icons/icon-512.png", 512, 0.8],
  ["icons/icon-maskable-512.png", 512, 0.68], // spike tips stay inside the 80% maskable safe circle
  ["icons/favicon-32.png", 32, 0.9],
];
for (const [name, size, fill] of jobs) await (await icon(size, fill)).toFile(`public/${name}`);
const frames = [];
for (const size of [16, 32, 48]) frames.push({ size, png: await (await icon(size, 0.9)).toBuffer() });
writeFileSync("public/favicon.ico", ico(frames));
console.log("icons written");
