// Renders the promo banner and the social card from the vector mark (brand/logo.svg).
//   node tools/make-banner.mjs     writes public/banner.png (1672x941) and public/og.png (1200x630)
// Needs network for Google Fonts; OFFLINE=1 uses stand-in fonts.
import { readFileSync, mkdirSync } from "node:fs";
import { chromium } from "playwright";

const svg = readFileSync(new URL("../brand/logo.svg", import.meta.url), "utf8").replace(/<rect width="1254" height="1254" fill="#000"\/>/, "").replace(/ width="1254" height="1254"/, "");
const fonts = process.env.OFFLINE
  ? `@font-face{font-family:"Cormorant Garamond";font-style:italic;font-weight:300;src:local("Crimson Text Italic")}`
  : `@import url("https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@1,300&family=Jost:wght@300&display=swap");`;
const page = (W, H) => `<style>${fonts}
html,body{margin:0;background:#08090b}
.c{width:${W}px;height:${H}px;position:relative;overflow:hidden;background:radial-gradient(ellipse 80% 70% at 72% 50%,#16181c,#08090b 70%)}
.m{position:absolute;right:${W * 0.1}px;top:50%;height:${H * 0.86}px;transform:translateY(-50%)}
.m svg{height:100%;width:auto;display:block}
.t{position:absolute;left:${W * 0.08}px;top:50%;transform:translateY(-52%);color:#e6e3da}
.t h1{margin:0;font:italic 300 ${H * 0.2}px/0.9 "Cormorant Garamond",Georgia,serif}
.t p{margin:${H * 0.04}px 0 0;font:300 ${H * 0.036}px "Jost",system-ui,sans-serif;color:#9aa3a8}</style>
<div class="c"><div class="t"><h1>Theory<br>Gambit</h1><p>Learn game theory by playing it.</p></div><div class="m">${svg}</div></div>`;

const browser = await chromium.launch();
mkdirSync("public", { recursive: true });
for (const [file, W, H] of [["public/banner.png", 1672, 941], ["public/og.png", 1200, 630]]) {
  const p = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  await p.setContent(page(W, H));
  await p.evaluate(async () => { await document.fonts.load('italic 300 100px "Cormorant Garamond"'); await document.fonts.load('300 20px "Jost"'); });
  await p.screenshot({ path: file });
  console.log("wrote", file);
}
await browser.close();
