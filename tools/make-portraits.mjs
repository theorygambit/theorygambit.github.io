// Turns portraits-src/* into five-tone maps the site redraws as halftone art.
// Needs `sharp` (npm i -D sharp). Usage: npm run portraits
import { readdir, writeFile, mkdir } from "node:fs/promises";
import { join, parse } from "node:path";

let sharp;
try {
  sharp = (await import("sharp")).default;
} catch {
  console.error("sharp is not installed. Run: npm i -D sharp");
  process.exit(1);
}
const SRC = "portraits-src";
const OUT = "public/portraits";
await mkdir(OUT, { recursive: true });
const files = (await readdir(SRC)).filter((f) => /\.(png|jpe?g|webp)$/i.test(f));
const names = [];
for (const f of files) {
  const name = parse(f).name.toLowerCase().replace(/[^a-z0-9]+/g, "-");
  const { data, info } = await sharp(join(SRC, f)).rotate().resize(400, 480, { fit: "cover", position: "top" }).greyscale().blur(1.2).normalise().raw().toBuffer({ resolveWithObject: true });
  const levels = Buffer.from(data.map((v) => Math.min(4, Math.floor(v / 51)) * 63));
  await sharp(levels, { raw: { width: info.width, height: info.height, channels: 1 } }).webp({ quality: 70 }).toFile(join(OUT, `${name}.webp`));
  names.push(`${name}.webp`);
  console.log("wrote", name);
}
await writeFile(join(OUT, "manifest.json"), JSON.stringify({ portraits: names }, null, 2) + "\n");
console.log(`${names.length} portrait(s) in manifest`);
