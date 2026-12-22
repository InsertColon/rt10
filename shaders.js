/* ==========================================================================
   shaders.js — Ray-traced Schwarzschild black hole, lensed sky and HDR bloom
   One full-viewport WebGL canvas. Light paths are integrated per pixel, so the
   disk arcs, photon ring and star lensing all come from the same geometry.
   The image is black and white: the scene carries brightness only.
   ========================================================================== */

(function (global) {
  'use strict';

  const VERTEX_SHADER = `
    attribute vec2 a_position;
    varying vec2 v_uv;
    void main() {
      v_uv = a_position * 0.5 + 0.5;
      gl_Position = vec4(a_position, 0.0, 1.0);
    }
  `;

  /* ------------------------------------------------------------------------
     PASS 1: SCENE (units: Schwarzschild radius = 1)
     ------------------------------------------------------------------------ */
  const SCENE_SHADER = `
    precision highp float;

    uniform vec2 u_resolution;
    uniform vec2 u_center;     // black hole centre in scene pixels
    uniform float u_radius;    // apparent shadow radius in scene pixels
    uniform float u_time;
    uniform float u_flow;      // disk rotation clock
    uniform vec2 u_mouse;      // -0.5 .. 0.5
    uniform float u_progress;
    uniform float u_intro;
    uniform float u_disk;
    uniform float u_stars;

    #define B_CRIT 2.598
    #define CAM_DIST 30.0
    #define DISK_IN 3.4
    #define DISK_OUT 9.6
    #define TRACE_B 13.0
    #define STEPS 110

    float hash21(vec2 p) {
      p = fract(p * vec2(234.34, 435.345));
      p += dot(p, p + 34.23);
      return fract(p.x * p.y);
    }

    vec2 hash22(vec2 p) {
      vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
      p3 += dot(p3, p3.yzx + 33.33);
      return fract((p3.xx + p3.yz) * p3.zy);
    }

    float hash31(vec3 p) {
      p = fract(p * 0.1031);
      p += dot(p, p.zyx + 31.32);
      return fract((p.x + p.y) * p.z);
    }

    float noise3(vec3 p) {
      vec3 i = floor(p);
      vec3 f = fract(p);
      f = f * f * (3.0 - 2.0 * f);
      return mix(
        mix(mix(hash31(i), hash31(i + vec3(1.0, 0.0, 0.0)), f.x),
            mix(hash31(i + vec3(0.0, 1.0, 0.0)), hash31(i + vec3(1.0, 1.0, 0.0)), f.x), f.y),
        mix(mix(hash31(i + vec3(0.0, 0.0, 1.0)), hash31(i + vec3(1.0, 0.0, 1.0)), f.x),
            mix(hash31(i + vec3(0.0, 1.0, 1.0)), hash31(i + vec3(1.0, 1.0, 1.0)), f.x), f.y),
        f.z);
    }

    float fbm3(vec3 p) {
      float v = 0.0;
      float a = 0.5;
      for (int i = 0; i < 4; i++) {
        v += a * noise3(p);
        p = p * 2.13 + vec3(1.7, 9.2, 3.4);
        a *= 0.5;
      }
      return v;
    }

    /* ---------- Sky ---------- */

    float starLayer(vec2 uv, float face, float cells, float density, float size,
                    float power, float halo, float pxAng) {
      vec2 g = uv * cells;
      vec2 id = floor(g) + face * 71.0;
      float h = hash21(id);
      if (h > density) return 0.0;
      vec2 off = (hash22(id) - 0.5) * 0.56;
      float d = length(fract(g) - 0.5 - off) / cells * 0.785;
      float rad = max(size, pxAng * 0.9);
      float mag = pow(hash21(id + 17.3), 3.0);
      float core = exp(-d * d / (rad * rad));
      float glow = halo * exp(-d / (rad * 3.2)) * mag;
      float tw = 0.93 + 0.07 * sin(u_time * (0.8 + h * 5.0) + h * 80.0);
      return (core + glow) * power * (0.18 + 1.6 * mag) * tw;
    }

    float sky(vec3 d, float pxAng) {
      float a = u_time * 0.0022;
      d.xz = mat2(cos(a), sin(a), -sin(a), cos(a)) * d.xz;

      vec3 ad = abs(d);
      vec2 uv;
      float face;
      if (ad.x >= ad.y && ad.x >= ad.z) { uv = d.yz / ad.x; face = d.x > 0.0 ? 1.0 : 2.0; }
      else if (ad.y >= ad.z)            { uv = d.xz / ad.y; face = d.y > 0.0 ? 3.0 : 4.0; }
      else                              { uv = d.xy / ad.z; face = d.z > 0.0 ? 5.0 : 6.0; }
      uv = atan(uv) * 1.27324;

      // Galactic band with dust lanes
      float lat = dot(d, normalize(vec3(-0.45, 0.85, -0.28)));
      float band = exp(-lat * lat * 38.0);
      float cloud = fbm3(d * 11.0);
      float dust = smoothstep(0.42, 0.66, fbm3(d * 23.0 + 4.0));
      float col = mix(0.022, 0.058, smoothstep(0.3, 0.7, cloud))
                  * band * cloud * cloud * 5.0 * (1.0 - 0.8 * dust);

      // Faint nebulosity
      col += 0.016 * smoothstep(0.48, 0.85, fbm3(d * 4.5 + 11.0));

      float lanes = 1.0 - 0.55 * dust * band;
      col += starLayer(uv, face, 190.0, 0.26 + 0.45 * band, 0.00034, 1.1 * lanes, 0.0, pxAng);
      col += starLayer(uv, face, 74.0, 0.28, 0.00062, 2.6 * lanes, 0.05, pxAng);
      col += starLayer(uv, face, 24.0, 0.20, 0.00115, 5.2, 0.22, pxAng);
      return col * u_stars;
    }

    // full lensing beside the hole, eased further out so the open sky stays calm
    vec3 calmed(vec3 straight, vec3 bent, float b) {
      return normalize(mix(straight, bent, mix(0.28, 1.0, smoothstep(11.0, 4.0, b))));
    }

    /* ---------- Accretion disk ---------- */

    // noise octave that fades out before its ridges get thinner than a pixel
    float band(float ang, float r, float around, float across, float footprint, float seed) {
      float keep = 1.0 - smoothstep(0.45, 1.05, footprint * across);
      if (keep <= 0.0) return 0.0;
      return (noise3(vec3(cos(ang) * around, sin(ang) * around, r * across + seed)) - 0.5) * keep;
    }

    // thin sheared filaments, centred on 0
    float filaments(float ang, float r, float footprint, float seed) {
      float n = band(ang, r, 1.6, 1.8, footprint, seed) * 0.52;
      n += band(ang, r, 3.0, 5.5, footprint, seed + 5.1) * 0.40;
      n += band(ang, r, 4.5, 13.0, footprint, seed + 9.7) * 0.30;
      n += band(ang, r, 7.0, 27.0, footprint, seed + 2.3) * 0.17;
      return n;
    }

    // returns brightness (x) and coverage (y) where a ray crosses the disk plane
    vec2 disk(vec3 hit, vec3 dir, float pxWorld) {
      float r = length(hit.xz);
      if (r < DISK_IN || r > DISK_OUT) return vec2(0.0);

      float ang = atan(hit.z, hit.x) + 1.3 * log(r);
      float omega = 2.6 * pow(r, -1.5);
      // only radial detail seen along the line of sight gets foreshortened
      float along = abs(dot(normalize(hit.xz), normalize(dir.xz + 1e-5)));
      float footprint = pxWorld / mix(1.0, max(abs(dir.y), 0.3), along);
      float warp = r + (noise3(vec3(hit.xz * 0.9, 1.0)) - 0.5) * 0.22 * step(footprint, 0.12);

      // two cross-faded phases keep differential rotation from winding up forever;
      // dividing by the blend length keeps contrast steady through the fade
      float t1 = fract(u_flow / 16.0);
      float t2 = fract(u_flow / 16.0 + 0.5);
      float w1 = 1.0 - abs(t1 * 2.0 - 1.0);
      float w2 = 1.0 - w1;
      float a1 = ang + omega * (t1 * 16.0);
      float a2 = ang + omega * (t2 * 16.0);
      float n = (filaments(a1, warp, footprint, 0.0) * w1 + filaments(a2, warp, footprint, 13.0) * w2)
                / sqrt(w1 * w1 + w2 * w2);
      float clump = noise3(vec3(cos(a1) * 2.2, sin(a1) * 2.2, r * 0.8)) * w1
                  + noise3(vec3(cos(a2) * 2.2, sin(a2) * 2.2, r * 0.8 + 7.0)) * w2;

      float streak = clamp(0.5 + n * 1.2, 0.0, 1.0);
      float edge = smoothstep(DISK_IN, DISK_IN + 0.4, r) * smoothstep(DISK_OUT, DISK_OUT - 3.8, r);
      float density = edge * (0.30 + 0.75 * streak) * (0.50 + 1.0 * clump);

      // relativistic beaming and gravitational redshift for a circular orbit
      vec3 orbit = normalize(vec3(-hit.z, 0.0, hit.x));
      float beta = sqrt(0.5 / (r - 1.0));
      float cosT = dot(orbit, -dir);
      float g = sqrt(1.0 - 1.0 / r) * sqrt(1.0 - beta * beta) / (1.0 - beta * cosT * 0.92);

      float radiance = pow(DISK_IN / r, 2.25) * pow(g, 3.0) * (2.15 + 1.1 * u_progress);
      // white-hot inner rim
      radiance *= 1.0 + 0.9 * exp(-(r - DISK_IN - 0.35) * (r - DISK_IN - 0.35) * 4.0);

      return vec2(radiance * (0.22 + 1.6 * streak * streak) * (0.6 + 0.8 * clump), clamp(density, 0.0, 0.95));
    }

    void main() {
      vec2 px = gl_FragCoord.xy - u_center;
      float scale = 0.55 + 0.45 * u_intro;
      float R = max(u_radius * scale, 1.0);
      vec2 qn = px / R;                        // shadow-radius units, screen aligned
      float roll = -0.13;
      vec2 q = mat2(cos(roll), sin(roll), -sin(roll), cos(roll)) * qn * B_CRIT;

      float elev = mix(0.06, 0.345, u_intro) + u_mouse.y * 0.035;
      float azim = u_mouse.x * 0.16 + sin(u_time * 0.05) * 0.03;
      vec3 cam = CAM_DIST * vec3(cos(elev) * sin(azim), sin(elev), cos(elev) * cos(azim));
      vec3 fwd = -cam / CAM_DIST;
      vec3 right = normalize(cross(fwd, vec3(0.0, 1.0, 0.0)));
      vec3 up = cross(right, fwd);
      vec3 rd = normalize(q.x * right + q.y * up - cam);

      float pxAng = B_CRIT / (R * CAM_DIST);
      vec3 closest = cam - dot(cam, rd) * rd;
      float b = length(closest);

      // keep the readout in the middle of the shadow clear
      float hud = smoothstep(0.50, 0.70, length(qn * vec2(0.82, 1.0)));

      float col = 0.0;
      float trans = 1.0;
      float pxWorld = B_CRIT / R;
      float crossings = 0.0;

      if (b > TRACE_B) {
        // weak-field deflection, no need to integrate
        float alpha = (1.0 - dot(cam, rd) / CAM_DIST) / b + 1.4 / (b * b);
        col = sky(calmed(rd, normalize(rd - (closest / b) * alpha), b), pxAng);
      } else {
        vec3 pos = cam;
        vec3 vel = rd;
        float h2 = dot(cross(pos, vel), cross(pos, vel));
        float minR = 100.0;
        bool escaped = false;

        for (int i = 0; i < STEPS; i++) {
          float r2 = dot(pos, pos);
          float r = sqrt(r2);
          minR = min(minR, r);
          if (r < 1.0) break;
          if (r > 31.0 && dot(pos, vel) > 0.0) { escaped = true; break; }

          float dt = clamp((r - 0.9) * 0.14, 0.045, 3.0);
          vec3 a0 = -1.5 * h2 * pos / (r2 * r2 * r);
          vec3 next = pos + vel * dt + 0.5 * a0 * dt * dt;
          float n2 = dot(next, next);
          vec3 a1 = -1.5 * h2 * next / (n2 * n2 * sqrt(n2));
          vel += 0.5 * (a0 + a1) * dt;

          if (u_disk > 0.001 && pos.y * next.y < 0.0) {
            vec3 hit = mix(pos, next, pos.y / (pos.y - next.y));
            // later crossings are images squeezed thin beside the shadow: blur them
            vec2 s = disk(hit, normalize(vel), pxWorld * (1.0 + 6.0 * crossings));
            crossings = 1.0;
            float cover = s.y * u_disk * hud;
            col += trans * s.x * cover * u_intro;
            trans *= 1.0 - cover;
            if (trans < 0.02) break;
          }
          pos = next;
        }

        if (escaped && trans > 0.02) {
          // fade stars where images are compressed into sub-pixel noise
          float calm = smoothstep(B_CRIT * 1.02, B_CRIT * 1.35, b);
          col += trans * sky(calmed(rd, normalize(vel), b), pxAng) * calm;
        }

        float ring = exp(-abs(b - B_CRIT * 1.012) * 26.0) * 0.85 + exp(-abs(b - B_CRIT) * 4.0) * 0.07;
        float side = 0.75 + 0.45 * clamp(-qn.x, -1.0, 1.0);
        col += 0.85 * ring * side * step(B_CRIT, b) * (0.35 + 0.65 * u_disk) * u_intro * trans;
      }

      // occasional meteor, far from the hole
      float slot = floor(u_time / 5.5);
      float life = fract(u_time / 5.5) * 5.5;
      if (life < 1.1 && u_stars > 0.5) {
        vec2 seed = hash22(vec2(slot, 4.7));
        vec2 dir = normalize(vec2(seed.x > 0.5 ? -1.0 : 1.0, -0.35 - seed.y * 0.4));
        vec2 start = vec2(seed.x, 0.55 + 0.4 * seed.y) * u_resolution;
        vec2 head = start + dir * life * u_resolution.x * 0.42;
        vec2 rel = gl_FragCoord.xy - head;
        float along = clamp(-dot(rel, dir), 0.0, u_resolution.x * 0.09);
        float dist = length(rel + dir * along);
        float tail = 1.0 - along / (u_resolution.x * 0.09);
        col += exp(-dist * dist * 0.7) * tail * tail
               * sin(life / 1.1 * 3.14159) * 1.4 * smoothstep(1.6, 2.6, length(qn));
      }

      col *= smoothstep(0.0, 0.35, u_intro);

      // store compressed HDR in 8 bits
      col = sqrt(col / (1.0 + col));
      col += (hash21(gl_FragCoord.xy + fract(u_time)) - 0.5) / 255.0;
      gl_FragColor = vec4(vec3(col), 1.0);
    }
  `;

  /* ------------------------------------------------------------------------
     PASS 2-4: BLOOM + FILMIC COMPOSITE
     ------------------------------------------------------------------------ */
  const BRIGHT_SHADER = `
    precision mediump float;
    uniform sampler2D u_tex;
    uniform vec2 u_texel;
    varying vec2 v_uv;
    vec3 decode(vec2 uv) {
      vec3 e = texture2D(u_tex, uv).rgb;
      e = min(e * e, vec3(0.985));
      return e / (1.0 - e);
    }
    void main() {
      vec3 c = decode(v_uv + u_texel * vec2(-1.0, -1.0)) + decode(v_uv + u_texel * vec2(1.0, -1.0))
             + decode(v_uv + u_texel * vec2(-1.0, 1.0)) + decode(v_uv + u_texel * vec2(1.0, 1.0));
      c *= 0.25;
      float lum = dot(c, vec3(0.2126, 0.7152, 0.0722));
      c *= smoothstep(0.35, 1.4, lum);
      gl_FragColor = vec4(c / (1.0 + c), 1.0);
    }
  `;

  const BLUR_SHADER = `
    precision mediump float;
    uniform sampler2D u_tex;
    uniform vec2 u_texel;
    varying vec2 v_uv;
    void main() {
      vec3 c = texture2D(u_tex, v_uv).rgb * 0.227027;
      c += (texture2D(u_tex, v_uv + u_texel * 1.384615).rgb +
            texture2D(u_tex, v_uv - u_texel * 1.384615).rgb) * 0.316216;
      c += (texture2D(u_tex, v_uv + u_texel * 3.230769).rgb +
            texture2D(u_tex, v_uv - u_texel * 3.230769).rgb) * 0.070270;
      gl_FragColor = vec4(c, 1.0);
    }
  `;

  const COMPOSITE_SHADER = `
    precision highp float;
    uniform sampler2D u_tex;
    uniform sampler2D u_bloomA;
    uniform sampler2D u_bloomB;
    uniform float u_time;
    uniform float u_dim;
    varying vec2 v_uv;

    float aces(float x) {
      return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
    }
    vec3 expand(vec3 c) { return c / (1.0 - min(c, vec3(0.97))); }

    void main() {
      float e = texture2D(u_tex, v_uv).r;
      e = min(e * e, 0.985);
      float lum = e / (1.0 - e);

      lum += expand(texture2D(u_bloomA, v_uv).rgb).r * 0.34;
      lum += expand(texture2D(u_bloomB, v_uv).rgb).r * 0.46;

      // filmic curve plus a gentle S for deep blacks
      float v = aces(lum * 0.74);
      v = mix(v, v * v * (3.0 - 2.0 * v), 0.28);

      vec2 off = v_uv - 0.5;
      v *= (1.0 - 0.22 * dot(off, off)) * (1.0 - u_dim);

      float grain = fract(sin(dot(gl_FragCoord.xy + fract(u_time) * 91.0, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
      gl_FragColor = vec4(vec3(max(v + grain * 0.016, 0.0)), 1.0);
    }
  `;

  /* ------------------------------------------------------------------------
     Engine
     ------------------------------------------------------------------------ */
  const clamp01 = (v) => Math.max(0, Math.min(1, v));
  const INTRO_SECONDS = 2.6;

  class ShaderEngine {
    constructor() {
      this.canvas = document.getElementById('prism-canvas');
      this.stage = document.getElementById('eclipse-stage');
      this.core = document.getElementById('eclipse-core');

      this.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
      this.mode = 'DUAL';
      this.mouseTarget = { x: 0, y: 0 };
      this.mouse = { x: 0, y: 0 };
      this.progressTarget = 0;
      this.progress = 0;
      this.diskMix = 1;
      this.starMix = 1;
      this.time = 3;
      this.flow = 7;
      this.intro = this.reducedMotion.matches ? 1 : 0;
      this.quality = (window.devicePixelRatio || 1) > 1.2 ? 0.8 : 1;
      this.frameAvg = 16.7;
      this.sinceTune = 0;
      this.lastNow = 0;
      this.lastDraw = 0;
      this.rafId = null;
      this.ready = false;

      if (this.initGL()) {
        this.bindEvents();
        this.resize();
        this.updateLoopState();
      } else {
        document.body.classList.add('webgl-fallback');
      }
    }

    initGL() {
      if (!this.canvas) return false;
      const attrs = { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' };
      const gl = this.canvas.getContext('webgl2', attrs) || this.canvas.getContext('webgl', attrs);
      if (!gl) return false;
      this.gl = gl;

      this.scenePass = this.program(SCENE_SHADER);
      this.brightPass = this.program(BRIGHT_SHADER);
      this.blurPass = this.program(BLUR_SHADER);
      this.compositePass = this.program(COMPOSITE_SHADER);
      if (!this.scenePass || !this.brightPass || !this.blurPass || !this.compositePass) return false;

      const buffer = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

      this.targets = null;
      this.ready = true;
      return true;
    }

    program(fragment) {
      const gl = this.gl;
      const compile = (type, source) => {
        const shader = gl.createShader(type);
        gl.shaderSource(shader, source);
        gl.compileShader(shader);
        if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
          console.warn('GLSL compile error:', gl.getShaderInfoLog(shader));
          return null;
        }
        return shader;
      };
      const vs = compile(gl.VERTEX_SHADER, VERTEX_SHADER);
      const fs = compile(gl.FRAGMENT_SHADER, fragment);
      if (!vs || !fs) return null;

      const program = gl.createProgram();
      gl.attachShader(program, vs);
      gl.attachShader(program, fs);
      gl.bindAttribLocation(program, 0, 'a_position');
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        console.warn('WebGL link error:', gl.getProgramInfoLog(program));
        return null;
      }

      const uniforms = {};
      const count = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS);
      for (let i = 0; i < count; i++) {
        const name = gl.getActiveUniform(program, i).name;
        uniforms[name] = gl.getUniformLocation(program, name);
      }
      return { program, uniforms };
    }

    target(w, h) {
      const gl = this.gl;
      const tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      const fbo = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
      return { tex, fbo, w, h };
    }

    resize() {
      if (!this.ready) return;
      const gl = this.gl;
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      const w = Math.max(2, Math.round(this.canvas.clientWidth * dpr));
      const h = Math.max(2, Math.round(this.canvas.clientHeight * dpr));
      if (this.canvas.width !== w || this.canvas.height !== h) {
        this.canvas.width = w;
        this.canvas.height = h;
      }

      const sw = Math.max(2, Math.round(w * this.quality));
      const sh = Math.max(2, Math.round(h * this.quality));
      if (this.targets && this.targets.scene.w === sw && this.targets.scene.h === sh) return;

      if (this.targets) {
        Object.values(this.targets).forEach((t) => {
          gl.deleteTexture(t.tex);
          gl.deleteFramebuffer(t.fbo);
        });
      }
      const quarter = [Math.max(2, sw >> 2), Math.max(2, sh >> 2)];
      const eighth = [Math.max(2, sw >> 3), Math.max(2, sh >> 3)];
      this.targets = {
        scene: this.target(sw, sh),
        a: this.target(...quarter),
        b: this.target(...quarter),
        c: this.target(...eighth),
        d: this.target(...eighth)
      };
    }

    bindEvents() {
      window.addEventListener('resize', () => {
        this.resize();
        this.renderSingleFrame();
      });
      window.addEventListener('scroll', () => {
        if (!this.rafId) this.renderSingleFrame();
      }, { passive: true });
      window.addEventListener('pointermove', (e) => {
        this.mouseTarget.x = e.clientX / Math.max(window.innerWidth, 1) - 0.5;
        this.mouseTarget.y = 0.5 - e.clientY / Math.max(window.innerHeight, 1);
      }, { passive: true });
      document.addEventListener('visibilitychange', () => this.updateLoopState());
      this.reducedMotion.addEventListener?.('change', () => this.updateLoopState());

      this.canvas.addEventListener('webglcontextlost', (e) => {
        e.preventDefault();
        this.ready = false;
        this.updateLoopState();
      });
      this.canvas.addEventListener('webglcontextrestored', () => {
        if (this.initGL()) {
          this.resize();
          this.updateLoopState();
        }
      });
    }

    setMode(mode) {
      const valid = ['DUAL', 'PRISM', 'ECLIPSE', 'LOW'];
      this.mode = valid.includes(mode) ? mode : 'DUAL';
      document.body.dataset.shaderMode = this.mode;
      this.resize();
      this.updateLoopState();
    }

    setProgress(progress) {
      this.progressTarget = clamp01(Number(progress) || 0);
      if (!this.rafId) this.renderSingleFrame();
    }

    shouldAnimate() {
      return this.ready && this.mode !== 'LOW' && !document.hidden && !this.reducedMotion.matches;
    }

    updateLoopState() {
      if (this.shouldAnimate()) {
        if (this.rafId) return;
        this.lastNow = 0;
        const tick = (now) => {
          this.rafId = requestAnimationFrame(tick);
          const scrolledPast = window.scrollY > window.innerHeight * 0.9;
          // half rate once the hero is off screen: the sky barely moves there
          if (scrolledPast && now - this.lastDraw < 31) return;
          const elapsed = this.lastNow ? now - this.lastNow : 16.7;
          this.lastNow = now;
          this.lastDraw = now;
          this.step(Math.min(elapsed, 100) / 1000);
          this.draw();
          if (!scrolledPast) this.tune(elapsed);
        };
        this.rafId = requestAnimationFrame(tick);
      } else {
        if (this.rafId) cancelAnimationFrame(this.rafId);
        this.rafId = null;
        this.renderSingleFrame();
      }
    }

    // drop internal resolution on slow GPUs, restore it when there is headroom
    tune(elapsed) {
      if (elapsed > 200) return;
      this.frameAvg += (elapsed - this.frameAvg) * 0.05;
      this.sinceTune += elapsed;
      if (this.sinceTune < 1500) return;
      let next = this.quality;
      if (this.frameAvg > 23) next = Math.max(0.4, this.quality - 0.12);
      else if (this.frameAvg < 17.4 && this.sinceTune > 6000) next = Math.min(1, this.quality + 0.08);
      if (next !== this.quality) {
        if (next < this.quality) this.ceiling = this.quality;
        if (!this.ceiling || next < this.ceiling) {
          this.quality = next;
          this.resize();
        }
        this.sinceTune = 0;
      }
    }

    step(dt) {
      const ease = (k) => 1 - Math.exp(-dt * k);
      const staticFrame = !this.shouldAnimate();
      this.time += dt;
      this.flow += dt * (1 + this.progress * 0.8);
      this.intro = staticFrame ? 1 : Math.min(1, this.intro + dt / INTRO_SECONDS);
      this.mouse.x += (this.mouseTarget.x - this.mouse.x) * ease(2.6);
      this.mouse.y += (this.mouseTarget.y - this.mouse.y) * ease(2.6);
      this.progress = staticFrame ? this.progressTarget : this.progress + (this.progressTarget - this.progress) * ease(2);
      const disk = this.mode === 'PRISM' ? 0 : 1;
      const stars = this.mode === 'ECLIPSE' ? 0.14 : 1;
      this.diskMix = staticFrame ? disk : this.diskMix + (disk - this.diskMix) * ease(4);
      this.starMix = staticFrame ? stars : this.starMix + (stars - this.starMix) * ease(4);
    }

    renderSingleFrame() {
      if (!this.ready || this.mode === 'LOW') return;
      this.step(0);
      this.draw();
    }

    draw() {
      if (!this.ready || !this.targets || !this.stage) return;
      const gl = this.gl;
      const { scene, a, b, c, d } = this.targets;

      const rect = this.stage.getBoundingClientRect();
      const vw = Math.max(this.canvas.clientWidth, 1);
      const vh = Math.max(this.canvas.clientHeight, 1);
      const sx = scene.w / vw;
      const sy = scene.h / vh;
      const cx = (rect.left + rect.width / 2) * sx;
      const cy = (vh - (rect.top + rect.height / 2)) * sy;
      const t = 1 - Math.pow(1 - this.intro, 3);

      const pass = (prog, out, textures, setup) => {
        gl.useProgram(prog.program);
        gl.bindFramebuffer(gl.FRAMEBUFFER, out ? out.fbo : null);
        gl.viewport(0, 0, out ? out.w : this.canvas.width, out ? out.h : this.canvas.height);
        textures.forEach(([name, target], unit) => {
          gl.activeTexture(gl.TEXTURE0 + unit);
          gl.bindTexture(gl.TEXTURE_2D, target.tex);
          gl.uniform1i(prog.uniforms[name], unit);
        });
        setup(prog.uniforms);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      };

      pass(this.scenePass, scene, [], (u) => {
        gl.uniform2f(u.u_resolution, scene.w, scene.h);
        gl.uniform2f(u.u_center, cx, cy);
        gl.uniform1f(u.u_radius, (rect.width / 2) * sx);
        gl.uniform1f(u.u_time, this.time);
        gl.uniform1f(u.u_flow, this.flow);
        gl.uniform2f(u.u_mouse, this.mouse.x, this.mouse.y);
        gl.uniform1f(u.u_progress, this.progress);
        gl.uniform1f(u.u_intro, t);
        gl.uniform1f(u.u_disk, this.diskMix);
        gl.uniform1f(u.u_stars, this.starMix);
      });

      const blur = (src, out, x, y) =>
        pass(this.blurPass, out, [['u_tex', src]], (u) => gl.uniform2f(u.u_texel, x / src.w, y / src.h));

      pass(this.brightPass, a, [['u_tex', scene]], (u) => gl.uniform2f(u.u_texel, 1 / scene.w, 1 / scene.h));
      blur(a, b, 1, 0);
      blur(b, a, 0, 1);
      blur(a, c, 1.6, 0);
      blur(c, d, 0, 1.6);
      blur(d, c, 2.4, 0);
      blur(c, d, 0, 2.4);

      // recede behind the portfolio as the page scrolls
      const dim = clamp01((window.scrollY - vh * 0.15) / (vh * 0.85)) * 0.62;

      pass(this.compositePass, null, [['u_tex', scene], ['u_bloomA', a], ['u_bloomB', d]], (u) => {
        gl.uniform1f(u.u_time, this.time);
        gl.uniform1f(u.u_dim, dim);
      });

      if (this.core) {
        this.core.style.translate = `${(this.mouse.x * -7).toFixed(2)}px ${(this.mouse.y * 5).toFixed(2)}px`;
      }
    }
  }

  global.DevexShaderEngine = ShaderEngine;
})(window);
