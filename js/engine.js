// WebGL2 renderer. Two passes:
//   1. pattern + feedback  -> ping-pong framebuffer (HDR half-float if available)
//   2. tonemap/grain/vignette -> screen
//
// The zoom is a true Droste construction: a pattern that is periodic under
// scaling by `scale` is viewed through the de Smit–Lenstra conformal map
// w = z^alpha, alpha = (2*pi*i + t*log s)/(2*pi*i)  (t = twist param).
// t = 0 is a straight infinite zoom; t = 1 reproduces the spiral grid of
// Escher's "Print Gallery" (de Smit & Lenstra, Notices AMS 2003).

const VERT = `#version 300 es
void main() {
  // fullscreen triangle
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

const MAIN_FRAG = `#version 300 es
precision highp float;
out vec4 fragColor;

uniform vec2  u_res;
uniform float u_time;
uniform sampler2D u_prev;

// motion state (accumulated on the JS side so param changes never jump)
uniform float u_zoomDepth;   // zoom cycles elapsed (fractional, signed)
uniform float u_rotAngle;    // whole-canvas rotation, radians
uniform float u_hueShift;    // accumulated hue rotation
uniform float u_env;         // beat envelope 0..~1.5 (audio-boosted)
uniform float u_flashEnv;    // sharp strobe envelope

// params
uniform float u_scale;       // Droste scale factor s > 1
uniform float u_twist;       // -1..1 Escher twist
uniform float u_branches;
uniform float u_kaleido;
uniform int   u_style;
uniform float u_complexity;
uniform float u_lineWidth;
uniform float u_warp;
uniform float u_pulse;
uniform float u_hue;
uniform float u_hueSpread;
uniform float u_sat;
uniform float u_contrast;
uniform float u_glow;
uniform float u_trails;
uniform float u_fbZoom;
uniform float u_fbRot;

#define PI  3.14159265358979
#define TAU 6.28318530717959

mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }

// ---- noise ----------------------------------------------------------------
float hash21(vec2 p) {
  p = fract(p * vec2(234.34, 435.345));
  p += dot(p, p + 34.23);
  return fract(p.x * p.y);
}
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash21(i),               hash21(i + vec2(1, 0)), f.x),
             mix(hash21(i + vec2(0, 1)),  hash21(i + vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 p) {
  float v = 0.0, a = 0.5;
  for (int i = 0; i < 3; i++) { v += a * vnoise(p); p = p * 2.03 + 17.7; a *= 0.5; }
  return v;
}

// ---- palette ----------------------------------------------------------------
vec3 palette(float t) {
  return 0.5 + 0.5 * cos(TAU * (t + vec3(0.0, 0.33, 0.67)));
}

// antialiased band: 1 inside |x| < w, smooth edge of width aa
float band(float x, float w, float aa) {
  return smoothstep(w + aa, max(w - aa, 0.0), abs(x));
}

// ---- pattern styles ---------------------------------------------------------
// u: radial position within one Droste cell, [0,1), continuous across cells
// a: angle in radians (already kaleido-folded), pattern must be 2pi-periodic
// aaD/aaA: analytic pixel footprints in depth-cells / radians. fwidth() would
// be simpler but it spikes across the atan branch cut and draws a seam line.
// returns: x = line intensity, y = fill/accent intensity
vec2 patFrames(float u, float a, float aaD, float aaA) {
  float na = floor(3.0 + u_complexity);
  float x = u, y = fract(a / TAU * na);
  float ax = clamp(aaD, 1e-4, 0.25);
  float ay = clamp(aaA / TAU * na, 1e-4, 0.25);
  float bx = min(x, 1.0 - x);
  float by = min(y, 1.0 - y);
  float w = u_lineWidth * 0.3;
  // window/picture frame around each cell, with an inner second frame
  float frame = max(band(bx, w, ax), band(by, w, ay));
  float inner = max(band(bx - w * 3.0, w * 0.35, ax), band(by - w * 3.0, w * 0.35, ay));
  float fill = 0.10 + 0.08 * sin(x * TAU + a * 2.0);
  return vec2(max(frame, inner * 0.55), fill);
}

vec2 patRings(float u, float a, float aaD, float aaA) {
  float nr = floor(1.0 + u_complexity * 0.8);
  float th = 1.0 - u_lineWidth * 1.6;
  float aar = clamp(aaD * nr * TAU, 1e-4, 1.0);
  float rings = smoothstep(th - aar, min(th + aar, 0.999), 0.5 + 0.5 * cos(TAU * u * nr));
  float aas = clamp(aaA * u_branches * 2.0, 1e-4, 1.0);
  float spokes = smoothstep(th - aas, min(th + aas, 0.999),
                            0.5 + 0.5 * cos(a * u_branches * 2.0 + TAU * u));
  return vec2(max(rings, spokes * 0.8), rings * 0.15);
}

vec2 patBloom(float u, float a) {
  // sample noise on circular coordinates so both axes stay periodic
  vec2 q = vec2(cos(TAU * u), sin(TAU * u)) * (1.0 + u_complexity * 0.25)
         + vec2(cos(a * u_branches), sin(a * u_branches)) * 1.5;
  float n = fbm(q + u_time * 0.15);
  float bands = 0.5 + 0.5 * sin(n * TAU * (1.5 + u_complexity * 0.4) + TAU * u);
  float g = smoothstep(1.0 - u_lineWidth * 2.0, 1.0, bands);
  return vec2(g, n * 0.35);
}

vec2 patWeave(float u, float a, float aaD, float aaA) {
  // even counts keep the checker parity seam-free across cell and angle wraps
  float nr = 2.0 * floor(1.0 + u_complexity * 0.5);
  float na = 2.0 * floor(1.0 + u_complexity * 0.5);
  float xv = u * nr, yv = a / TAU * na;
  float x = fract(xv), y = fract(yv);
  float check = mod(floor(xv) + floor(yv), 2.0);
  float d = mix(x - y, x + y - 1.0, check);           // truchet diagonals
  float av = clamp(aaD * nr + aaA / TAU * na, 1e-4, 0.3);
  float g  = band(fract(d + 0.5) - 0.5, u_lineWidth * 0.5, av);
  float g2 = band(fract(d * 2.0 + 0.5) - 0.5, u_lineWidth * 0.25, av * 2.0);
  return vec2(max(g, g2 * 0.6), check * 0.12);
}

// Full pattern shading at a given (depth, angle) in Droste log-space.
vec3 shade(float depth, float a, float aaD, float aaA) {
  // domain warp (periodic in both axes, so cells still tile seamlessly)
  if (u_warp > 0.001) {
    vec2 q = vec2(cos(TAU * depth), sin(TAU * depth)) + vec2(cos(a), sin(a));
    float n1 = fbm(q * 2.0 + u_time * 0.10);
    float n2 = fbm(q * 2.0 - u_time * 0.13 + 5.2);
    depth += u_warp * 0.25 * (n1 - 0.5);
    a     += u_warp * 1.20 * (n2 - 0.5);
  }

  // kaleidoscope fold on the angle
  float seg = floor(u_kaleido);
  if (seg >= 2.0) {
    float sa = TAU / seg;
    a = abs(mod(a, sa) - sa * 0.5) * 2.0;
  }

  float cell = fract(depth);
  vec2 g;
  if      (u_style == 0) g = patFrames(cell, a, aaD, aaA);
  else if (u_style == 1) g = patRings(cell, a, aaD, aaA);
  else if (u_style == 2) g = patBloom(cell, a);
  else                   g = patWeave(cell, a, aaD, aaA);

  // deep-recursion fade: when one cell shrinks below a pixel, dissolve to a
  // mid tone instead of shimmering
  float fade = smoothstep(0.25, 1.0, aaD);
  g.x = mix(g.x, 0.22, fade);
  g.y = mix(g.y, 0.10, fade);

  float hueT = u_hue + u_hueShift + depth * u_hueSpread * 0.35;
  vec3 lineCol = palette(hueT);
  vec3 fillCol = palette(hueT + 0.45) * 0.6;
  vec3 col = lineCol * g.x + fillCol * g.y;
  col += lineCol * u_glow * 0.6 * sqrt(g.x) * (0.4 + 0.6 * u_env);
  return col;
}

void main() {
  vec2 uv = gl_FragCoord.xy / u_res;
  vec2 p = (gl_FragCoord.xy * 2.0 - u_res) / u_res.y;

  // beat pulse: bump the whole view toward the camera
  p /= 1.0 + u_pulse * u_env * 0.22;
  p = rot(u_rotAngle) * p;

  // ---- Droste / Escher map (de Smit-Lenstra) --------------------------------
  // Pattern-space coordinate lambda = alpha * log(z), with
  // alpha = (2*pi*i + twist*log s) / (2*pi*i) = 1 - i*twist*L/2pi.
  // Going once around the origin then shifts depth by exactly 'twist' cells,
  // which is what turns the plain zoom into Escher's spiral.
  float L = log(u_scale);
  float k = u_twist * L / TAU;
  float theta = atan(p.y, p.x);
  float r = max(length(p), 1e-6);
  float logr = log(r);
  float depth = (logr + k * theta) / L + u_zoomDepth; // Re(alpha*log z)/L
  float a = theta - k * logr;                         // Im(alpha*log z)

  // analytic pixel footprints: |grad(alpha*log z)| = sqrt(1+k^2)/r per unit,
  // one pixel spans 2/res.y in p-space (already includes the pulse scaling)
  float px = (2.0 / u_res.y) / (1.0 + u_pulse * u_env * 0.22);
  float aaA = px * sqrt(1.0 + k * k) / r;   // radians per pixel
  float aaD = aaA / L;                      // depth cells per pixel

  vec3 col = shade(depth, a, aaD, aaA);

  // The principal-branch cut of atan puts a seam at theta = +-pi whenever
  // twist is fractional (depth jumps by 'twist' across it). Crossfade with a
  // ghost sample offset by one branch crossing inside a narrow wedge, so the
  // two sides meet at an identical 50/50 mixture.
  float tw = abs(u_twist);
  if (tw > 0.002) {
    float wedge = 0.22 * PI * min(1.0, tw + 0.25);
    float m = smoothstep(PI - wedge, PI, abs(theta)) * 0.5;
    if (m > 0.001) {
      vec3 ghost = shade(depth - u_twist * sign(theta), a, aaD, aaA);
      col = mix(col, ghost, m);
    }
  }

  // saturation & contrast
  float luma = dot(col, vec3(0.299, 0.587, 0.114));
  col = mix(vec3(luma), col, u_sat);
  col = (col - 0.5 * luma) * u_contrast + 0.5 * luma;
  col = max(col, 0.0);

  // beat strobe
  col += vec3(u_flashEnv);

  // ---- feedback --------------------------------------------------------------
  vec2 fuv = uv - 0.5;
  fuv = rot(u_fbRot * 4.0) * fuv;
  fuv *= 1.0 - u_fbZoom * 4.0;
  fuv += 0.5;
  vec3 prev = texture(u_prev, clamp(fuv, 0.0, 1.0)).rgb;
  col = max(col, prev * u_trails);

  fragColor = vec4(col, 1.0);
}`;

const DISPLAY_FRAG = `#version 300 es
precision highp float;
out vec4 fragColor;
uniform sampler2D u_tex;
uniform vec2  u_res;
uniform float u_time;
uniform float u_grain;
uniform float u_vignette;

float hash21(vec2 p) {
  p = fract(p * vec2(234.34, 435.345));
  p += dot(p, p + 34.23);
  return fract(p.x * p.y);
}

void main() {
  vec2 uv = gl_FragCoord.xy / u_res;
  vec3 col = texture(u_tex, uv).rgb;

  // soft tonemap for the HDR feedback build-up
  col = col / (1.0 + max(col - 1.0, 0.0));

  // vignette
  vec2 q = uv - 0.5;
  col *= 1.0 - u_vignette * smoothstep(0.2, 0.85, dot(q, q) * 2.2);

  // grain
  col += (hash21(uv * u_res + fract(u_time) * 917.0) - 0.5) * u_grain;

  fragColor = vec4(col, 1.0);
}`;

function compile(gl, type, src) {
  const sh = gl.createShader(type);
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    throw new Error('shader: ' + gl.getShaderInfoLog(sh));
  }
  return sh;
}

function program(gl, fragSrc) {
  const pr = gl.createProgram();
  gl.attachShader(pr, compile(gl, gl.VERTEX_SHADER, VERT));
  gl.attachShader(pr, compile(gl, gl.FRAGMENT_SHADER, fragSrc));
  gl.linkProgram(pr);
  if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) {
    throw new Error('link: ' + gl.getProgramInfoLog(pr));
  }
  return pr;
}

const STYLE_INDEX = { 'frames': 0, 'rings': 1, 'kaleido bloom': 2, 'weave': 3 };

export class Engine {
  constructor(canvas, params) {
    this.canvas = canvas;
    this.params = params;
    const gl = canvas.getContext('webgl2', {
      antialias: false, depth: false, alpha: false,
      powerPreference: 'high-performance',
    });
    if (!gl) throw new Error('WebGL2 is required');
    this.gl = gl;
    this.halfFloat = !!gl.getExtension('EXT_color_buffer_float');
    if (this.halfFloat) gl.getExtension('OES_texture_float_linear');

    this.mainProg = program(gl, MAIN_FRAG);
    this.dispProg = program(gl, DISPLAY_FRAG);
    this.uni = { main: this._uniforms(this.mainProg), disp: this._uniforms(this.dispProg) };
    this.vao = gl.createVertexArray();

    this.textures = [null, null];
    this.fbos = [null, null];
    this.ping = 0;
    this.w = 0; this.h = 0;

    // accumulated motion state (integrated so live param changes never jump)
    this.zoomDepth = 0;
    this.rotAngle = 0;
    this.hueShift = 0;
    this.env = 0;
    this.flashEnv = 0;

    this.resize();
  }

  _uniforms(prog) {
    const gl = this.gl, out = {};
    const n = gl.getProgramParameter(prog, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) {
      const info = gl.getActiveUniform(prog, i);
      out[info.name] = gl.getUniformLocation(prog, info.name);
    }
    return out;
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.floor(this.canvas.clientWidth * dpr) || 1;
    const h = Math.floor(this.canvas.clientHeight * dpr) || 1;
    if (w === this.w && h === this.h) return;
    this.w = w; this.h = h;
    this.canvas.width = w; this.canvas.height = h;
    const gl = this.gl;
    for (let i = 0; i < 2; i++) {
      if (this.textures[i]) { gl.deleteTexture(this.textures[i]); gl.deleteFramebuffer(this.fbos[i]); }
      const tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      if (this.halfFloat) {
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null);
      } else {
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      }
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      const fbo = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
      this.textures[i] = tex;
      this.fbos[i] = fbo;
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  // dBeats: beats elapsed since last frame; envelopes precomputed by caller
  render(time, dBeats, env, flashEnv) {
    const gl = this.gl, P = this.params;

    // decreasing depth moves pattern features outward = camera zooming in
    const dir = P.get('zoomDir') === 'in' ? -1 : 1;
    this.zoomDepth += (dBeats / P.get('zoomBeats')) * dir;
    this.rotAngle += dBeats * P.get('rotateBeats') * Math.PI * 2;
    this.hueShift += dBeats * P.get('hueCycle');
    this.env = env;
    this.flashEnv = flashEnv;

    const src = this.textures[this.ping];
    const dstFbo = this.fbos[1 - this.ping];

    // pass 1: pattern + feedback into the back buffer
    gl.bindFramebuffer(gl.FRAMEBUFFER, dstFbo);
    gl.viewport(0, 0, this.w, this.h);
    gl.useProgram(this.mainProg);
    gl.bindVertexArray(this.vao);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, src);

    const u = this.uni.main;
    gl.uniform1i(u.u_prev, 0);
    gl.uniform2f(u.u_res, this.w, this.h);
    gl.uniform1f(u.u_time, time);
    gl.uniform1f(u.u_zoomDepth, this.zoomDepth);
    gl.uniform1f(u.u_rotAngle, this.rotAngle);
    gl.uniform1f(u.u_hueShift, this.hueShift);
    gl.uniform1f(u.u_env, this.env);
    gl.uniform1f(u.u_flashEnv, this.flashEnv * P.get('flash') * 1.5);
    gl.uniform1f(u.u_scale, P.get('scale'));
    gl.uniform1f(u.u_twist, P.get('twist'));
    gl.uniform1f(u.u_branches, P.get('branches'));
    gl.uniform1f(u.u_kaleido, P.get('kaleido'));
    gl.uniform1i(u.u_style, STYLE_INDEX[P.get('style')] ?? 0);
    gl.uniform1f(u.u_complexity, P.get('complexity'));
    gl.uniform1f(u.u_lineWidth, P.get('lineWidth'));
    gl.uniform1f(u.u_warp, P.get('warp'));
    gl.uniform1f(u.u_pulse, P.get('pulse'));
    gl.uniform1f(u.u_hue, P.get('hue'));
    gl.uniform1f(u.u_hueSpread, P.get('hueSpread'));
    gl.uniform1f(u.u_sat, P.get('saturation'));
    gl.uniform1f(u.u_contrast, P.get('contrast'));
    gl.uniform1f(u.u_glow, P.get('glow'));
    gl.uniform1f(u.u_trails, P.get('trails'));
    gl.uniform1f(u.u_fbZoom, P.get('fbZoom'));
    gl.uniform1f(u.u_fbRot, P.get('fbRotate'));
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    // pass 2: back buffer to screen
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.w, this.h);
    gl.useProgram(this.dispProg);
    gl.bindTexture(gl.TEXTURE_2D, this.textures[1 - this.ping]);
    const d = this.uni.disp;
    gl.uniform1i(d.u_tex, 0);
    gl.uniform2f(d.u_res, this.w, this.h);
    gl.uniform1f(d.u_time, time);
    gl.uniform1f(d.u_grain, P.get('grain'));
    gl.uniform1f(d.u_vignette, P.get('vignette'));
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    this.ping = 1 - this.ping;
  }
}
