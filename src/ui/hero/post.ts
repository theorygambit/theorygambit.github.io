import type { FrameFx } from "./scene";

/**
 * The post pass. The scene is drawn crisp into a 2D canvas; this uploads it as a texture and
 * runs one fragment shader over it, the way a motion studio would grade a comp:
 *
 *   1. row tears      bands of the picture slide sideways, only on a cut (and one stray band per kick)
 *   2. refraction     a press bends the picture around the fingertip
 *   3. chromatic split  red and blue part company in proportion to cut energy and the kick
 *   4. diamond mesh   a fishnet that bulges on the beat, masked to the stage so it never crosses text
 *   5. scanlines, grain, flash, and an edge fade so the hero melts into the page
 *
 * All of it is zero on a still frame, so the resting hero is exactly what the 2D scene drew.
 */
const VERT = `#version 300 es
in vec2 p;
void main(){ gl_Position = vec4(p, 0.0, 1.0); }`;

const FRAG = `#version 300 es
precision highp float;
uniform sampler2D src;
uniform vec2 res;
uniform float dpr, t, kick, cut, hold, mesh, flash, ptrOn, ink;
uniform vec4 stage;      // cx, cy, rx, ry in device px, origin top left
uniform vec2 ptr;        // device px, origin top left
out vec4 o;

float h11(float p){ p = fract(p * .1031); p *= p + 33.33; p *= p + p; return fract(p); }
float h21(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }

void main(){
  vec2 fc = gl_FragCoord.xy;
  float yTop = res.y - fc.y;
  vec2 uv = fc / res;

  // 1. row tears
  float band = floor(uv.y * 46.0);
  float tk = floor(t * 16.0);
  float r = h11(band * 7.13 + tk * 3.7);
  float tear = step(1.0 - cut * 0.5, r) * cut * 0.07 + step(0.965, r) * kick * 0.012;
  float dx = (h11(band * 1.7 + tk) - 0.5) * 2.0 * tear;

  // 2. refraction around the fingertip
  vec2 pt = vec2(ptr.x, res.y - ptr.y);
  vec2 dd = fc - pt;
  float rad = 74.0 * dpr;
  vec2 warp = dd * exp(-dot(dd, dd) / (rad * rad)) * hold * ptrOn * 0.2;
  vec2 q = uv - warp / res + vec2(dx, 0.0);

  // 3. chromatic split, widest away from the stage centre
  vec2 sc = vec2(stage.x, res.y - stage.y);
  float away = clamp(length(fc - sc) / (res.y * 0.8), 0.0, 1.0);
  float sp = (kick * 0.8 + cut * 5.0 + hold * 1.4) * dpr * (0.55 + 0.9 * away);
  vec4 a = texture(src, q + vec2(sp / res.x, 0.0));
  vec4 g = texture(src, q);
  vec4 b = texture(src, q - vec2(sp / res.x, 0.0));
  vec4 col = vec4(a.r, g.g, b.b, max(a.a, max(g.a, b.a)));

  // 4. diamond fishnet mesh inside the stage
  vec2 m = vec2(fc.x - stage.x, yTop - stage.y);
  float rr = length(m);
  float bulge = 0.10 * kick + 0.3 * hold * ptrOn + 0.07 * cut;
  m /= 1.0 + bulge * exp(-rr * rr / (stage.z * stage.z * 1.1));
  float cell = 15.0 * dpr;
  vec2 d45 = mat2(0.7071, -0.7071, 0.7071, 0.7071) * m / cell;
  vec2 f = fract(d45);
  float dl = min(min(f.x, 1.0 - f.x), min(f.y, 1.0 - f.y));
  float lw = 0.85 * dpr / cell;
  float line = 1.0 - smoothstep(lw * 0.5, lw * 1.5, dl);
  vec2 cell_id = floor(d45);
  float mask = smoothstep(1.05, 0.5, length(m / stage.zw));
  float ma = mesh * 0.15 * mask * (line * (0.55 + 0.45 * h21(cell_id + floor(t * 0.5))));
  vec3 meshCol = mix(vec3(0.902, 0.890, 0.855), vec3(0.031, 0.035, 0.043), ink);
  col.rgb += meshCol * ma * (1.0 - col.a * 0.6);
  col.a = max(col.a, ma * 0.9);

  // 5. scanlines, grain, flash, edge fade
  float scan = 0.5 + 0.5 * sin(fc.y * 3.14159 / dpr);
  col.rgb *= 1.0 - 0.035 * scan * step(0.01, col.a);
  col.rgb += (h21(fc + t * 61.0) - 0.5) * 0.028 * col.a;
  float fl = flash * exp(-dot(m / stage.zw, m / stage.zw) * 2.2);
  vec3 flCol = mix(vec3(0.898, 0.541, 0.663), vec3(0.659, 0.157, 0.376), ink);
  col.rgb += flCol * fl * 0.55;
  col.a = max(col.a, fl * 0.5);
  float edge = smoothstep(0.0, 8.0 * dpr, yTop) * smoothstep(0.0, 10.0 * dpr, res.y - yTop);
  col *= edge;
  o = col;
}`;

export class HeroPost {
  private readonly gl: WebGL2RenderingContext;
  private readonly prog: WebGLProgram;
  private readonly tex: WebGLTexture;
  private readonly u: Record<string, WebGLUniformLocation | null> = {};
  private size = "";

  /** Null when WebGL 2 is not available. The caller then draws the 2D scene straight to the canvas. */
  static create(canvas: HTMLCanvasElement): HeroPost | null {
    const gl = canvas.getContext("webgl2", { premultipliedAlpha: true, alpha: true, antialias: false, depth: false, stencil: false, powerPreference: "low-power" });
    if (!gl) return null;
    try {
      return new HeroPost(gl);
    } catch {
      return null;
    }
  }

  private constructor(gl: WebGL2RenderingContext) {
    this.gl = gl;
    const sh = (type: number, src: string): WebGLShader => {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? "shader");
      return s;
    };
    const prog = gl.createProgram()!;
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, VERT));
    gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FRAG));
    gl.bindAttribLocation(prog, 0, "p");
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog) ?? "link");
    this.prog = prog;
    for (const n of ["src", "res", "dpr", "t", "kick", "cut", "hold", "mesh", "flash", "ptrOn", "ink", "stage", "ptr"]) this.u[n] = gl.getUniformLocation(prog, n);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    this.tex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  }

  draw(src: HTMLCanvasElement, o: { t: number; fx: FrameFx; dpr: number; hold: number; ptr: number; px: number; py: number; light: boolean }): void {
    const { gl } = this;
    const w = src.width;
    const h = src.height;
    if (w === 0 || h === 0) return;
    if (gl.canvas.width !== w || gl.canvas.height !== h) {
      gl.canvas.width = w;
      gl.canvas.height = h;
    }
    gl.viewport(0, 0, w, h);
    gl.useProgram(this.prog);
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    const key = `${w}x${h}`;
    if (key !== this.size) {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
      this.size = key;
    } else gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, src);
    const d = o.dpr;
    const [cx, cy, rx, ry] = o.fx.stage;
    gl.uniform1i(this.u.src!, 0);
    gl.uniform2f(this.u.res!, w, h);
    gl.uniform1f(this.u.dpr!, d);
    gl.uniform1f(this.u.t!, o.t);
    gl.uniform1f(this.u.kick!, o.fx.kick);
    gl.uniform1f(this.u.cut!, o.fx.cut);
    gl.uniform1f(this.u.hold!, o.hold);
    gl.uniform1f(this.u.mesh!, o.fx.mesh);
    gl.uniform1f(this.u.flash!, o.fx.flash);
    gl.uniform1f(this.u.ptrOn!, o.ptr);
    gl.uniform1f(this.u.ink!, o.light ? 1 : 0);
    gl.uniform4f(this.u.stage!, cx * d, cy * d, rx * d, ry * d);
    gl.uniform2f(this.u.ptr!, o.px * d, o.py * d);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  dispose(): void {
    const { gl } = this;
    gl.deleteTexture(this.tex);
    gl.deleteProgram(this.prog);
    gl.getExtension("WEBGL_lose_context")?.loseContext();
  }
}
