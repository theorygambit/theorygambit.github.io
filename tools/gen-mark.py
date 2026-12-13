"""Run from the repo root:  python3 tools/gen-mark.py   (needs numpy, scipy, matplotlib)
Generates the vector Theory Gambit mark in logo.png coordinates (1254 x 1254).
Outputs: brand/logo.svg, public/favicon.svg, src/ui/hero/markData.ts (same geometry for the canvas hero)."""
import numpy as np, json, sys
from scipy.spatial import Voronoi
rng = np.random.default_rng(7)

# ---- geometry (measured from logo.png) -------------------------------------------------
CX, CY, R = 627.5, 606.0, 330.0
OUT_TRI = ((627.5, 388), (348, 803), (906, 803)); OUT_HOLE = ((627.5, 462), (428, 762), (827, 762))
IN_TRI = ((627.5, 530), (505, 718), (752, 718));  IN_HOLE = ((627.5, 556), (528, 704), (727, 704))
tri = lambda p: "M%s %sL%s %sL%s %sZ" % (p[0][0], p[0][1], p[1][0], p[1][1], p[2][0], p[2][1])
D_OUT = tri(OUT_TRI) + tri(OUT_HOLE)
D_IN = tri(IN_TRI) + tri(IN_HOLE)
# crescent: outer arc R=330, back edge R=333.8 through the same two tips, so it is ~9px thick mid-arc and tapers to nothing
D_CRES_L = "M564.5 282.1A330 330 0 0 0 564.5 929.9A332.6 332.6 0 0 1 564.5 282.1Z"
D_CRES_R = "M690.5 282.1A330 330 0 0 1 690.5 929.9A331.8 331.8 0 0 0 690.5 282.1Z"
D_STAR_T = "M627.5 230Q631 262 690 278Q631 294 627.5 326Q624 294 565 278Q624 262 627.5 230ZM627.5 30Q628.4 196 636 238L619 238Q626.6 196 627.5 30ZM634 322Q629.8 354 628.2 388L626.8 388Q625.2 354 621 322Z"
D_STAR_B = "M627.5 882Q631 914 690 930Q631 946 627.5 978Q624 946 565 930Q624 914 627.5 882ZM627.5 1205Q628.4 1024 636 974L619 974Q626.6 1024 627.5 1205ZM634 886Q629.8 854 628.2 805L626.8 805Q625.2 854 621 886Z"
PEARL = [(627.5, 278), (627.5, 930)]

# ---- crackle: jittered Voronoi inside the triangle bounding box --------------------------
def voronoi(x0, y0, x1, y1, n, seed):
    r = np.random.default_rng(seed)
    gx = int(np.sqrt(n * (x1 - x0) / (y1 - y0))); gy = int(n / gx)
    pts = []
    for i in range(gx):
        for j in range(gy):
            pts.append((x0 + (i + .5 + (r.random() - .5) * .9) * (x1 - x0) / gx,
                        y0 + (j + .5 + (r.random() - .5) * .9) * (y1 - y0) / gy))
    pad = [(x0 - 400, y0 - 400), (x1 + 400, y0 - 400), (x0 - 400, y1 + 400), (x1 + 400, y1 + 400)]
    vor = Voronoi(np.array(pts + pad))
    edges, cells = [], []
    for (a, b) in vor.ridge_vertices:
        if a < 0 or b < 0: continue
        p, q = vor.vertices[a], vor.vertices[b]
        if max(p[0], q[0]) < x0 - 20 or min(p[0], q[0]) > x1 + 20 or max(p[1], q[1]) < y0 - 20 or min(p[1], q[1]) > y1 + 20: continue
        edges.append((p, q))
    for k in range(len(pts)):
        reg = vor.regions[vor.point_region[k]]
        if -1 in reg or not reg: continue
        cells.append(vor.vertices[reg])
    return edges, cells

def f(v): return ("%.1f" % v).rstrip("0").rstrip(".")
from matplotlib.path import Path as MPath
def scaled(tri_, k):
    cx = sum(p[0] for p in tri_) / 3; cy = sum(p[1] for p in tri_) / 3
    return MPath([(cx + (x - cx) * k, cy + (y - cy) * k) for x, y in tri_] + [(0, 0)], closed=True, codes=[1, 2, 2, 79])
def in_ring(pt, outer, hole):
    return scaled(outer, 1.03).contains_point(pt) and not scaled(hole, .965).contains_point(pt)
def build(box, n, seed, outer, hole):
    edges, cells = voronoi(*box, n, seed)
    edges = [(p, q) for p, q in edges if in_ring((p + q) / 2, outer, hole)]
    cells = [c for c in cells if in_ring(c.mean(axis=0), outer, hole)]
    # wobble each edge with one mid point so cracks are not ruler straight
    r = np.random.default_rng(seed + 1)
    d = []
    for p, q in edges:
        m = (p + q) / 2 + (r.random(2) - .5) * 3.2
        d.append("M%s %sQ%s %s %s %s" % (f(p[0]), f(p[1]), f(m[0]), f(m[1]), f(q[0]), f(q[1])))
    shade = []
    for c in cells:
        a = r.random() ** 1.5 * .22
        if a < .02: continue
        shade.append((a, "M" + "L".join("%s %s" % (f(x), f(y)) for x, y in c) + "Z"))
    return "".join(d), shade

CR_OUT, SH_OUT = build((330, 380, 925, 820), 900, 11, OUT_TRI, OUT_HOLE)   # cell ~ 36px across, like the plate
CR_IN, SH_IN = build((495, 520, 765, 725), 150, 5, IN_TRI, IN_HOLE)

# ---- svg ------------------------------------------------------------------------------
def shade_paths(sh):
    # bucket opacity to 6 groups to keep the file small
    out = []
    for lo in range(5):
        grp = [d for a, d in sh if int(min(a / .22 * 5, 4.99)) == lo]
        if grp: out.append('<path fill="#2b2118" opacity="%s" d="%s"/>' % (f((lo + .5) / 5 * .22), "".join(grp)))
    return "\n    ".join(out)

DEFS = f'''<defs>
    <!-- bone metal: warm champagne at rest, a hard horizontal sheen through the base, a soft light at the apex -->
    <linearGradient id="tg-metal" gradientUnits="userSpaceOnUse" x1="348" y1="803" x2="906" y2="388">
      <stop offset="0" stop-color="#9d9080"/><stop offset=".5" stop-color="#b3a795"/><stop offset="1" stop-color="#a99d8d"/>
    </linearGradient>
    <radialGradient id="tg-sheen" gradientUnits="userSpaceOnUse" cx="627" cy="783" r="1" gradientTransform="translate(627 783) scale(300 34) translate(-627 -783)">
      <stop offset="0" stop-color="#fbf5ec"/><stop offset=".45" stop-color="#f1e8db" stop-opacity=".78"/><stop offset="1" stop-color="#e9dfd0" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="tg-sheen2" gradientUnits="userSpaceOnUse" cx="627" cy="712" r="1" gradientTransform="translate(627 712) scale(120 14) translate(-627 -712)">
      <stop offset="0" stop-color="#fbf5ec"/><stop offset="1" stop-color="#eadfd0" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="tg-apex" gradientUnits="userSpaceOnUse" cx="627.5" cy="400" r="120">
      <stop offset="0" stop-color="#f3ece1" stop-opacity=".85"/><stop offset="1" stop-color="#f3ece1" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="tg-edge" gradientUnits="userSpaceOnUse" x1="627.5" y1="388" x2="627.5" y2="803">
      <stop offset="0" stop-color="#fff9ef"/><stop offset="1" stop-color="#fff4e4"/>
    </linearGradient>
    <linearGradient id="tg-arc" gradientUnits="userSpaceOnUse" x1="0" y1="289" x2="0" y2="923">
      <stop offset="0" stop-color="#d8cbb9" stop-opacity=".0"/><stop offset=".16" stop-color="#d8cbb9" stop-opacity=".7"/><stop offset=".42" stop-color="#e9dfd0"/><stop offset=".6" stop-color="#c9bba8"/><stop offset=".84" stop-color="#cdbfae" stop-opacity=".55"/><stop offset="1" stop-color="#cdbfae" stop-opacity="0"/>
    </linearGradient>
    <linearGradient id="tg-needle-t" gradientUnits="userSpaceOnUse" x1="0" y1="29" x2="0" y2="385">
      <stop offset="0" stop-color="#fdfaf3" stop-opacity=".35"/><stop offset=".4" stop-color="#fdfaf0"/><stop offset=".72" stop-color="#f6efe0"/><stop offset="1" stop-color="#e3d8c6"/>
    </linearGradient>
    <linearGradient id="tg-needle-b" gradientUnits="userSpaceOnUse" x1="0" y1="1205" x2="0" y2="805">
      <stop offset="0" stop-color="#fdfaf3" stop-opacity=".35"/><stop offset=".4" stop-color="#fdfaf0"/><stop offset=".72" stop-color="#f6efe0"/><stop offset="1" stop-color="#e3d8c6"/>
    </linearGradient>
    <radialGradient id="tg-pearl" cx=".38" cy=".34" r=".75">
      <stop offset="0" stop-color="#ffffff"/><stop offset=".55" stop-color="#e8e0d2"/><stop offset="1" stop-color="#9c9181"/>
    </radialGradient>
    <radialGradient id="tg-halo" gradientUnits="userSpaceOnUse" cx="627.5" cy="395" r="46" gradientTransform="translate(627.5 395) scale(1 .66) translate(-627.5 -395)">
      <stop offset="0" stop-color="#f4e9d6" stop-opacity=".32"/><stop offset="1" stop-color="#f4e9d6" stop-opacity="0"/>
    </radialGradient>
    <clipPath id="tg-clip-out"><path clip-rule="evenodd" d="{D_OUT}"/></clipPath>
    <clipPath id="tg-clip-in"><path clip-rule="evenodd" d="{D_IN}"/></clipPath>
  </defs>'''

TEX = True
def ring(clip, d, cr, sh, edge_w):
    if not TEX:
        return f'''<path fill="url(#tg-metal)" fill-rule="evenodd" d="{d}"/>'''
    return f'''<g>
    <path fill="url(#tg-metal)" fill-rule="evenodd" d="{d}"/>
    <g clip-path="url(#{clip})">
    {shade_paths(sh)}
    <path fill="none" stroke="#3a2f25" stroke-opacity=".42" stroke-width=".9" stroke-linecap="round" d="{cr}"/>
    <path fill="none" stroke="#2a2118" stroke-opacity=".55" stroke-width="{edge_w*5}" stroke-linejoin="miter" d="{d.replace('Z','Z ')}"/>
    <path fill="none" stroke="#fff8ec" stroke-opacity=".22" stroke-width=".7" stroke-linecap="round" transform="translate(.9 .9)" d="{cr}"/>
    </g>
  </g>'''

def mark_group():
    return f'''<g id="mark">
  <ellipse cx="627.5" cy="392" rx="16" ry="22" fill="url(#tg-halo)"/>
  <path fill="url(#tg-arc)" d="{D_CRES_L}"/><path fill="url(#tg-arc)" d="{D_CRES_R}"/>
  <g id="outer">
  {ring("tg-clip-out", D_OUT, CR_OUT, SH_OUT, 2.6)}
  <g clip-path="url(#tg-clip-out)"><rect x="330" y="380" width="600" height="430" fill="url(#tg-sheen)"/><rect x="330" y="380" width="600" height="430" fill="url(#tg-apex)"/></g>
  <path fill="none" stroke="url(#tg-edge)" stroke-opacity=".55" stroke-width="1.6" stroke-linejoin="miter" d="{tri(OUT_TRI)}"/>
  <path fill="none" stroke="#f6eddc" stroke-opacity=".4" stroke-width="1" d="{tri(OUT_HOLE)}"/>
  </g>
  <g id="inner">
  {ring("tg-clip-in", D_IN, CR_IN, SH_IN, 1.8)}
  <g clip-path="url(#tg-clip-in)"><rect x="495" y="520" width="280" height="210" fill="url(#tg-sheen2)"/></g>
  <path fill="none" stroke="#fbf3e4" stroke-opacity=".7" stroke-width="1.4" d="{tri(IN_TRI)}"/>
  <path fill="none" stroke="#f6eddc" stroke-opacity=".5" stroke-width="1" d="{tri(IN_HOLE)}"/>
  </g>
  <path fill="url(#tg-needle-t)" d="{D_STAR_T}"/><path fill="url(#tg-needle-b)" d="{D_STAR_B}"/>
  <g id="pearls">{"".join(f'<circle cx="{x}" cy="{y}" r="11" fill="#17130f"/><circle cx="{x}" cy="{y}" r="8" fill="url(#tg-pearl)" stroke="#f2e9d8" stroke-width="2"/>' for x, y in PEARL)}</g>
</g>'''

logo = f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1254 1254" width="1254" height="1254" role="img" aria-label="Theory Gambit mark">
  <title>Theory Gambit</title>
  {DEFS}
  <rect width="1254" height="1254" fill="#000"/>
  {mark_group()}
</svg>'''
open("brand/logo.svg", "w").write(logo)
TEX = False

# favicon: mark only, centred on its bounding box, on the app ground (same box the icon tool uses)
BX0, BX1, BY0, BY1 = 293, 960, 41, 1190
FILL = 0.8; S = FILL * 512 / (BY1 - BY0)
fav = f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  {DEFS.replace('<defs>','<defs>\n    <radialGradient id="bg" cx="50%" cy="-6%" r="95%"><stop offset="0" stop-color="#1b1d21"/><stop offset=".6" stop-color="#0c0d10"/><stop offset="1" stop-color="#08090b"/></radialGradient>')}
  <rect width="512" height="512" fill="url(#bg)"/>
  <g transform="translate(256 256) scale({S:.5f}) translate({-(BX0+BX1)/2} {-(BY0+BY1)/2})">
  {mark_group()}
  </g>
</svg>'''
open("public/favicon.svg", "w").write(fav)

# ---- TS data for the canvas hero ------------------------------------------------------
ts = f'''// GENERATED by tools/gen-mark.py from the measured geometry of brand/logo.png. Do not edit by hand.
// Coordinates are logo.png pixels (1254 x 1254). The vector master is brand/logo.svg.
export const MARK = {{
  box: {{ x0: {BX0}, x1: {BX1}, y0: {BY0}, y1: {BY1} }},
  centre: [{CX}, {CY}] as const,
  radius: {R},
  outer: {{ tri: {json.dumps(OUT_TRI)}, hole: {json.dumps(OUT_HOLE)} }},
  inner: {{ tri: {json.dumps(IN_TRI)}, hole: {json.dumps(IN_HOLE)} }},
  cresL: "{D_CRES_L}",
  cresR: "{D_CRES_R}",
  starT: "{D_STAR_T}",
  starB: "{D_STAR_B}",
  pearls: {json.dumps(PEARL)},
  crackOut: "{CR_OUT}",
  crackIn: "{CR_IN}",
  shadeOut: {json.dumps([[round(a,3), d] for a, d in SH_OUT])},
  shadeIn: {json.dumps([[round(a,3), d] for a, d in SH_IN])},
}} as const;
'''
open("src/ui/hero/markData.ts", "w").write(ts)
import os
print({k: os.path.getsize(k) for k in ["logo.svg", "favicon.svg", "markData.ts"]})
