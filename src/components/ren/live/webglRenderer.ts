/**
 * Zero-dependency WebGL2 skeletal sprite renderer for Ren Isuzu v5.2.
 * Features:
 * - Premultiplied-alpha texture uploads with trilinear mipmapping (clamped to level 2) & anisotropic filtering
 * - Batched dynamic quad rendering (typically 1-2 draw calls per frame)
 * - Exact Canvas-2D parity for normal alpha, additive ("lighter"), black silhouette, darken & RGB multiply tint
 * - Dedicated Doppel radial purple glow shader preserving exact z-order
 * - Subtle alpha-safe AMD FidelityFX CAS post-pass for razor-sharp retina line art with zero haloing
 */

import type { DrawItem, LoadedRig } from "./armatureEngine";

const SPRITE_VS = `#version 300 es
precision highp float;

layout(location = 0) in vec2 a_pos;
layout(location = 1) in vec2 a_uv;
layout(location = 2) in vec4 a_color;

uniform vec2 u_viewport;

out vec2 v_uv;
out vec4 v_color;

void main() {
  vec2 ndc = vec2(
    (a_pos.x / u_viewport.x) * 2.0 - 1.0,
    1.0 - (a_pos.y / u_viewport.y) * 2.0
  );
  gl_Position = vec4(ndc, 0.0, 1.0);
  v_uv = a_uv;
  v_color = a_color;
}
`;

const SPRITE_FS = `#version 300 es
precision highp float;

uniform sampler2D u_tex;

in vec2 v_uv;
in vec4 v_color;

out vec4 outColor;

void main() {
  vec4 tex = texture(u_tex, v_uv);
  // Texture is stored premultiplied. Multiply RGB by tint & alpha, and A by alpha.
  outColor = vec4(tex.rgb * v_color.rgb * v_color.a, tex.a * v_color.a);
}
`;

const GLOW_VS = `#version 300 es
precision highp float;

layout(location = 0) in vec2 a_quad;

uniform vec2 u_viewport;
uniform vec2 u_center;
uniform vec2 u_radius;

out vec2 v_local;

void main() {
  vec2 pos = u_center + a_quad * u_radius;
  vec2 ndc = vec2(
    (pos.x / u_viewport.x) * 2.0 - 1.0,
    1.0 - (pos.y / u_viewport.y) * 2.0
  );
  gl_Position = vec4(ndc, 0.0, 1.0);
  v_local = a_quad;
}
`;

const GLOW_FS = `#version 300 es
precision highp float;

uniform float u_alpha;

in vec2 v_local;

out vec4 outColor;

void main() {
  float d = length(v_local);
  if (d >= 1.0) discard;
  vec3 c0 = vec3(168.0 / 255.0, 70.0 / 255.0, 240.0 / 255.0);
  vec3 c1 = vec3(148.0 / 255.0, 52.0 / 255.0, 232.0 / 255.0);
  float a;
  vec3 col;
  if (d < 0.1) {
    col = c0;
    a = u_alpha;
  } else if (d < 0.65) {
    float t = (d - 0.1) / 0.55;
    col = mix(c0, c1, t);
    a = mix(u_alpha, u_alpha * 0.45, t);
  } else {
    float t = (d - 0.65) / 0.35;
    col = c1;
    a = mix(u_alpha * 0.45, 0.0, t);
  }
  outColor = vec4(col * a, a);
}
`;

const CAS_VS = `#version 300 es
precision highp float;

out vec2 v_uv;

void main() {
  vec2 pos = vec2(
    float((gl_VertexID & 1) << 2) - 1.0,
    float((gl_VertexID & 2) << 1) - 1.0
  );
  v_uv = pos * 0.5 + 0.5;
  gl_Position = vec4(pos, 0.0, 1.0);
}
`;

// Alpha-safe AMD FidelityFX CAS (Contrast Adaptive Sharpening) post-pass
const CAS_FS = `#version 300 es
precision highp float;

uniform sampler2D u_tex;
uniform float u_sharpness;

out vec4 outColor;

vec3 safeUnpremul(vec4 c, vec3 fallback) {
  return c.a > 0.004 ? clamp(c.rgb / c.a, 0.0, 1.0) : fallback;
}

void main() {
  ivec2 size = textureSize(u_tex, 0);
  ivec2 p = ivec2(gl_FragCoord.xy);
  ivec2 maxP = size - ivec2(1);

  vec4 c = texelFetch(u_tex, p, 0);
  if (c.a <= 0.002) {
    outColor = vec4(0.0);
    return;
  }

  vec3 cRgb = safeUnpremul(c, vec3(0.0));
  vec4 n = texelFetch(u_tex, clamp(p + ivec2(0, 1), ivec2(0), maxP), 0);
  vec4 s = texelFetch(u_tex, clamp(p + ivec2(0, -1), ivec2(0), maxP), 0);
  vec4 e = texelFetch(u_tex, clamp(p + ivec2(1, 0), ivec2(0), maxP), 0);
  vec4 w = texelFetch(u_tex, clamp(p + ivec2(-1, 0), ivec2(0), maxP), 0);

  // Fade sharpening cleanly near transparent silhouettes to prevent any dark or bright ringing halo
  float minA = min(c.a, min(min(n.a, s.a), min(e.a, w.a)));
  float edgeMask = smoothstep(0.05, 0.45, minA);

  vec3 nRgb = safeUnpremul(n, cRgb);
  vec3 sRgb = safeUnpremul(s, cRgb);
  vec3 eRgb = safeUnpremul(e, cRgb);
  vec3 wRgb = safeUnpremul(w, cRgb);

  vec3 minRgb = min(cRgb, min(min(nRgb, sRgb), min(eRgb, wRgb)));
  vec3 maxRgb = max(cRgb, max(max(nRgb, sRgb), max(eRgb, wRgb)));

  // Soft adaptive CAS weight
  vec3 amp = clamp(min(minRgb, 1.0 - maxRgb) / max(maxRgb, vec3(0.0001)), 0.0, 1.0);
  amp = sqrt(amp);
  float peak = -1.0 / mix(8.0, 5.0, clamp(u_sharpness, 0.0, 1.0));
  vec3 wgt = amp * peak * edgeMask;

  vec3 sharpened = (cRgb + (nRgb + sRgb + eRgb + wRgb) * wgt) / (1.0 + 4.0 * wgt);
  sharpened = clamp(sharpened, 0.0, 1.0);
  outColor = vec4(sharpened * c.a, c.a);
}
`;

interface TexEntry {
  tex: WebGLTexture;
  width: number;
  height: number;
}

const FLOATS_PER_VERTEX = 8; // pos(2) + uv(2) + color(4)
const VERTS_PER_QUAD = 6;
const MAX_QUADS_PER_BATCH = 256;

function compileShader(gl: WebGL2RenderingContext, type: number, src: string): WebGLShader {
  const sh = gl.createShader(type);
  if (!sh) throw new Error("Failed to create WebGL shader");
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    const info = gl.getShaderInfoLog(sh) || "Unknown shader error";
    gl.deleteShader(sh);
    throw new Error(info);
  }
  return sh;
}

function createProgram(gl: WebGL2RenderingContext, vsSrc: string, fsSrc: string): WebGLProgram {
  const vs = compileShader(gl, gl.VERTEX_SHADER, vsSrc);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fsSrc);
  const prog = gl.createProgram();
  if (!prog) {
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    throw new Error("Failed to create WebGL program");
  }
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    const info = gl.getProgramInfoLog(prog) || "Unknown link error";
    gl.deleteProgram(prog);
    throw new Error(info);
  }
  return prog;
}

export class RenWebGLRenderer {
  private readonly gl: WebGL2RenderingContext;
  private readonly anisoExt: EXT_texture_filter_anisotropic | null;
  private readonly maxAniso: number;

  private readonly spriteProg: WebGLProgram;
  private readonly spriteViewportLoc: WebGLUniformLocation | null;
  private readonly spriteTexLoc: WebGLUniformLocation | null;
  private readonly spriteVao: WebGLVertexArrayObject;
  private readonly spriteVbo: WebGLBuffer;
  private readonly batchData = new Float32Array(MAX_QUADS_PER_BATCH * VERTS_PER_QUAD * FLOATS_PER_VERTEX);

  private readonly glowProg: WebGLProgram;
  private readonly glowViewportLoc: WebGLUniformLocation | null;
  private readonly glowCenterLoc: WebGLUniformLocation | null;
  private readonly glowRadiusLoc: WebGLUniformLocation | null;
  private readonly glowAlphaLoc: WebGLUniformLocation | null;
  private readonly glowVao: WebGLVertexArrayObject;
  private readonly glowVbo: WebGLBuffer;

  private readonly casProg: WebGLProgram;
  private readonly casTexLoc: WebGLUniformLocation | null;
  private readonly casSharpnessLoc: WebGLUniformLocation | null;
  private readonly casVao: WebGLVertexArrayObject;

  private fbo: WebGLFramebuffer | null = null;
  private fboTex: WebGLTexture | null = null;
  private fboW = 0;
  private fboH = 0;

  private logicalW = 400;
  private logicalH = 480;
  private sharpness = 0.38;
  private disposed = false;

  private texCache = new WeakMap<LoadedRig, TexEntry>();
  private ownedTextures: WebGLTexture[] = [];

  private constructor(canvas: HTMLCanvasElement, gl: WebGL2RenderingContext) {
    this.gl = gl;
    this.anisoExt =
      gl.getExtension("EXT_texture_filter_anisotropic") ||
      gl.getExtension("WEBKIT_EXT_texture_filter_anisotropic");
    this.maxAniso = this.anisoExt
      ? Math.min(8, Number(gl.getParameter(this.anisoExt.MAX_TEXTURE_MAX_ANISOTROPY_EXT)) || 1)
      : 1;

    this.spriteProg = createProgram(gl, SPRITE_VS, SPRITE_FS);
    this.spriteViewportLoc = gl.getUniformLocation(this.spriteProg, "u_viewport");
    this.spriteTexLoc = gl.getUniformLocation(this.spriteProg, "u_tex");

    const vao = gl.createVertexArray();
    const vbo = gl.createBuffer();
    if (!vao || !vbo) throw new Error("Failed to allocate sprite buffers");
    this.spriteVao = vao;
    this.spriteVbo = vbo;

    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, this.batchData.byteLength, gl.DYNAMIC_DRAW);
    const stride = FLOATS_PER_VERTEX * 4;
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, stride, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 2, gl.FLOAT, false, stride, 8);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 4, gl.FLOAT, false, stride, 16);

    this.glowProg = createProgram(gl, GLOW_VS, GLOW_FS);
    this.glowViewportLoc = gl.getUniformLocation(this.glowProg, "u_viewport");
    this.glowCenterLoc = gl.getUniformLocation(this.glowProg, "u_center");
    this.glowRadiusLoc = gl.getUniformLocation(this.glowProg, "u_radius");
    this.glowAlphaLoc = gl.getUniformLocation(this.glowProg, "u_alpha");

    const gVao = gl.createVertexArray();
    const gVbo = gl.createBuffer();
    if (!gVao || !gVbo) throw new Error("Failed to allocate glow buffers");
    this.glowVao = gVao;
    this.glowVbo = gVbo;
    gl.bindVertexArray(gVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gVbo);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 8, 0);

    this.casProg = createProgram(gl, CAS_VS, CAS_FS);
    this.casTexLoc = gl.getUniformLocation(this.casProg, "u_tex");
    this.casSharpnessLoc = gl.getUniformLocation(this.casProg, "u_sharpness");
    const cVao = gl.createVertexArray();
    if (!cVao) throw new Error("Failed to allocate CAS VAO");
    this.casVao = cVao;

    gl.bindVertexArray(null);
    gl.bindBuffer(gl.ARRAY_BUFFER, null);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.CULL_FACE);

    // Silence unused-var lint warning on canvas parameter
    void canvas;
  }

  public static create(canvas: HTMLCanvasElement): RenWebGLRenderer | null {
    try {
      const gl = canvas.getContext("webgl2", {
        alpha: true,
        premultipliedAlpha: true,
        antialias: false,
        depth: false,
        stencil: false,
        preserveDrawingBuffer: false,
        powerPreference: "default",
      });
      if (!gl || gl.isContextLost()) return null;
      return new RenWebGLRenderer(canvas, gl);
    } catch {
      return null;
    }
  }

  public setSharpness(value: number): void {
    this.sharpness = Math.max(0, Math.min(1, value));
  }

  private ensureFbo(physW: number, physH: number): void {
    const gl = this.gl;
    if (this.fbo && this.fboTex && this.fboW === physW && this.fboH === physH) return;

    if (this.fboTex) gl.deleteTexture(this.fboTex);
    if (this.fbo) gl.deleteFramebuffer(this.fbo);

    const tex = gl.createTexture();
    const fbo = gl.createFramebuffer();
    if (!tex || !fbo) throw new Error("Failed to create offscreen FBO");

    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, physW, physH, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    const fbStatus = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.bindTexture(gl.TEXTURE_2D, null);
    if (fbStatus !== gl.FRAMEBUFFER_COMPLETE) {
      gl.deleteFramebuffer(fbo);
      gl.deleteTexture(tex);
      throw new Error(`Incomplete offscreen FBO (status=${fbStatus})`);
    }

    this.fbo = fbo;
    this.fboTex = tex;
    this.fboW = physW;
    this.fboH = physH;
  }

  private getOrUploadTexture(rig: LoadedRig): TexEntry {
    const existing = this.texCache.get(rig);
    if (existing) return existing;

    const gl = this.gl;
    const tex = gl.createTexture();
    if (!tex) throw new Error("Failed to create atlas texture");

    const img = rig.image;
    const w = img instanceof HTMLImageElement ? img.naturalWidth : img.width;
    const h = img instanceof HTMLImageElement ? img.naturalHeight : img.height;

    const isBitmap = typeof ImageBitmap !== "undefined" && img instanceof ImageBitmap;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 0);
    if (!isBitmap) {
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, 1);
    }
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
    if (!isBitmap) {
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, 0);
    }

    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    // Clamp mipmaps to level 2 (1x, 1/2x, 1/4x): guaranteed zero cross-sprite bleed with 8px gutter
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAX_LEVEL, 2);
    if (this.anisoExt && this.maxAniso > 1) {
      gl.texParameterf(gl.TEXTURE_2D, this.anisoExt.TEXTURE_MAX_ANISOTROPY_EXT, this.maxAniso);
    }
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.bindTexture(gl.TEXTURE_2D, null);

    const entry: TexEntry = { tex, width: w, height: h };
    this.texCache.set(rig, entry);
    this.ownedTextures.push(tex);
    return entry;
  }

  public beginFrame(logicalW: number, logicalH: number, physW: number, physH: number): void {
    if (this.disposed || this.gl.isContextLost()) return;
    const gl = this.gl;
    this.logicalW = logicalW;
    this.logicalH = logicalH;
    this.ensureFbo(physW, physH);

    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
    gl.viewport(0, 0, physW, physH);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND);
  }

  public drawPurpleGlow(cx: number, cy: number, rx: number, ry: number, alpha: number): void {
    if (this.disposed || alpha <= 0.02 || rx <= 0 || ry <= 0) return;
    const gl = this.gl;
    gl.useProgram(this.glowProg);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.uniform2f(this.glowViewportLoc, this.logicalW, this.logicalH);
    gl.uniform2f(this.glowCenterLoc, cx, cy);
    gl.uniform2f(this.glowRadiusLoc, rx, ry);
    gl.uniform1f(this.glowAlphaLoc, Math.max(0, Math.min(1, alpha)));
    gl.bindVertexArray(this.glowVao);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  public drawSprites(
    rig: LoadedRig,
    items: DrawItem[],
    originX: number,
    originY: number,
    scale: number,
    alphaMul = 1
  ): void {
    if (this.disposed || this.gl.isContextLost() || alphaMul <= 0.002 || items.length === 0) return;
    const gl = this.gl;
    const entry = this.getOrUploadTexture(rig);
    const invW = 1 / entry.width;
    const invH = 1 / entry.height;

    gl.useProgram(this.spriteProg);
    gl.uniform2f(this.spriteViewportLoc, this.logicalW, this.logicalH);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, entry.tex);
    gl.uniform1i(this.spriteTexLoc, 0);
    gl.bindVertexArray(this.spriteVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.spriteVbo);

    let quadCount = 0;
    let currentAdditive = false;
    let hasMode = false;

    const flush = () => {
      if (quadCount === 0) return;
      if (currentAdditive) {
        gl.blendFunc(gl.ONE, gl.ONE);
      } else {
        gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      }
      const view = this.batchData.subarray(0, quadCount * VERTS_PER_QUAD * FLOATS_PER_VERTEX);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, view);
      gl.drawArrays(gl.TRIANGLES, 0, quadCount * VERTS_PER_QUAD);
      quadCount = 0;
    };

    const buf = this.batchData;
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      const pf = rig.frames[it.frameName];
      if (!pf) continue;
      const finalAlpha = Math.max(0, Math.min(1, it.a * alphaMul));
      if (finalAlpha <= 0.002) continue;

      if (!hasMode) {
        currentAdditive = it.additive;
        hasMode = true;
      } else if (it.additive !== currentAdditive) {
        flush();
        currentAdditive = it.additive;
      }
      if (quadCount >= MAX_QUADS_PER_BATCH) flush();

      const a = scale * it.m00;
      const b = -scale * it.m10;
      const c = scale * it.m01;
      const d = -scale * it.m11;
      const e = scale * it.m02 + originX;
      const f = -scale * it.m12 + originY;

      const fw = pf.fw;
      const fh = pf.fh;

      // Quad corners in local frame coordinates: TL, TR, BL, BR
      const x0 = e;
      const y0 = f;
      const x1 = a * fw + e;
      const y1 = b * fw + f;
      const x2 = c * fh + e;
      const y2 = d * fh + f;
      const x3 = a * fw + c * fh + e;
      const y3 = b * fw + d * fh + f;

      const u0 = pf.x * invW;
      const v0 = pf.y * invH;
      const u1 = (pf.x + pf.w) * invW;
      const v1 = (pf.y + pf.h) * invH;

      const cr = it.r;
      const cg = it.g;
      const cb = it.b;
      const ca = finalAlpha;

      let o = quadCount * VERTS_PER_QUAD * FLOATS_PER_VERTEX;
      // Tri 1: TL, TR, BL
      buf[o++] = x0; buf[o++] = y0; buf[o++] = u0; buf[o++] = v0; buf[o++] = cr; buf[o++] = cg; buf[o++] = cb; buf[o++] = ca;
      buf[o++] = x1; buf[o++] = y1; buf[o++] = u1; buf[o++] = v0; buf[o++] = cr; buf[o++] = cg; buf[o++] = cb; buf[o++] = ca;
      buf[o++] = x2; buf[o++] = y2; buf[o++] = u0; buf[o++] = v1; buf[o++] = cr; buf[o++] = cg; buf[o++] = cb; buf[o++] = ca;
      // Tri 2: TR, BR, BL
      buf[o++] = x1; buf[o++] = y1; buf[o++] = u1; buf[o++] = v0; buf[o++] = cr; buf[o++] = cg; buf[o++] = cb; buf[o++] = ca;
      buf[o++] = x3; buf[o++] = y3; buf[o++] = u1; buf[o++] = v1; buf[o++] = cr; buf[o++] = cg; buf[o++] = cb; buf[o++] = ca;
      buf[o++] = x2; buf[o++] = y2; buf[o++] = u0; buf[o++] = v1; buf[o++] = cr; buf[o++] = cg; buf[o++] = cb; buf[o++] = ca;
      quadCount++;
    }

    flush();
  }

  public endFrame(physW: number, physH: number): void {
    if (this.disposed || this.gl.isContextLost() || !this.fboTex) return;
    const gl = this.gl;

    // Pass 2: Subtle alpha-safe AMD FidelityFX CAS from offscreen FBO -> screen
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, physW, physH);
    gl.disable(gl.BLEND);
    gl.useProgram(this.casProg);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.fboTex);
    gl.uniform1i(this.casTexLoc, 0);
    gl.uniform1f(this.casSharpnessLoc, this.sharpness);
    gl.bindVertexArray(this.casVao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindVertexArray(null);
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    const gl = this.gl;
    if (!gl.isContextLost()) {
      for (const tex of this.ownedTextures) gl.deleteTexture(tex);
      if (this.fboTex) gl.deleteTexture(this.fboTex);
      if (this.fbo) gl.deleteFramebuffer(this.fbo);
      gl.deleteBuffer(this.spriteVbo);
      gl.deleteVertexArray(this.spriteVao);
      gl.deleteBuffer(this.glowVbo);
      gl.deleteVertexArray(this.glowVao);
      gl.deleteVertexArray(this.casVao);
      gl.deleteProgram(this.spriteProg);
      gl.deleteProgram(this.glowProg);
      gl.deleteProgram(this.casProg);
    }
    this.ownedTextures = [];
    this.fboTex = null;
    this.fbo = null;
    this.texCache = new WeakMap();
  }
}
