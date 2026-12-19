/* ==========================================================================
   shaders.js — Native WebGL GLSL Fragment Shader Engine
   1. Chromatic Prism Flow (Hero Full-Viewport Backdrop)
   2. Dithered Matrix Eclipse (Data-Reactive Goal Ring)
   Zero dependencies · WebGL2/WebGL1 compatible · DPR capped at 1.5
   ========================================================================== */

(function (global) {
  'use strict';

  const FULLSCREEN_VERTEX_SHADER = `
    attribute vec2 a_position;
    void main() {
      gl_Position = vec4(a_position, 0.0, 1.0);
    }
  `;

  /* ------------------------------------------------------------------------
     SHADER A: CHROMATIC PRISM FLOW
     Domain-warped liquid caustics + spectral RGB dispersion + fluted glass
     ------------------------------------------------------------------------ */
  const PRISM_FRAGMENT_SHADER = `
    precision highp float;

    uniform vec2 u_resolution;
    uniform float u_time;
    uniform vec2 u_mouse;

    float hash(vec2 p) {
      p = fract(p * vec2(123.34, 456.21));
      p += dot(p, p + 45.32);
      return fract(p.x * p.y);
    }

    float noise(vec2 p) {
      vec2 i = floor(p);
      vec2 f = fract(p);
      vec2 u = f * f * (3.0 - 2.0 * f);
      float a = hash(i);
      float b = hash(i + vec2(1.0, 0.0));
      float c = hash(i + vec2(0.0, 1.0));
      float d = hash(i + vec2(1.0, 1.0));
      return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
    }

    float fbm(vec2 p) {
      float v = 0.0;
      float amp = 0.5;
      mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
      for (int i = 0; i < 4; i++) {
        v += amp * noise(p);
        p = rot * p * 2.04 + vec2(1.7, 9.2);
        amp *= 0.5;
      }
      return v;
    }

    vec2 domainWarp(vec2 p, float t, vec2 m) {
      vec2 q = vec2(
        sin(p.y * 2.1 + t * 0.42) + cos(p.x * 1.4 - t * 0.31),
        cos(p.x * 2.0 - t * 0.36) - sin(p.y * 1.5 + t * 0.28)
      );
      float n = fbm(p * 1.35 + q * 0.45 + vec2(t * 0.08, -t * 0.06));
      vec2 r = vec2(
        sin(p.y * 3.1 + n * 4.2 + t * 0.35 + m.x * 0.8),
        cos(p.x * 2.7 - n * 3.9 - t * 0.29 + m.y * 0.8)
      );
      return p + 0.38 * q + 0.28 * r;
    }

    float causticRibbon(vec2 p, float t, vec2 m) {
      vec2 w = domainWarp(p, t, m);
      float wave1 = sin(w.x * 2.8 + sin(w.y * 2.2 - t * 0.3) * 1.6);
      float wave2 = cos(w.y * 2.4 - cos(w.x * 1.9 + t * 0.25) * 1.4);
      float ridge = 1.0 - abs(wave1 * 0.65 + wave2 * 0.35);
      return pow(clamp(ridge, 0.0, 1.0), 4.2);
    }

    void main() {
      vec2 uv = gl_FragCoord.xy / u_resolution.xy;
      float aspect = u_resolution.x / max(u_resolution.y, 1.0);

      // Centered aspect-corrected coordinates
      vec2 p = (uv - 0.5) * vec2(aspect, 1.0);
      vec2 m = (u_mouse - 0.5) * vec2(aspect, 1.0);

      // Smooth pointer lens pull
      float mDist = length(p - m);
      p += normalize(p - m + vec2(0.0001)) * exp(-mDist * 2.6) * 0.09;

      // Fluted / reeded optical glass refraction along the right edge
      float fluteMask = smoothstep(0.56, 0.98, uv.x);
      float fluteWave = sin(uv.x * 145.0 + sin(uv.y * 4.5 + u_time * 0.35) * 1.2);
      vec2 refractedP = p;
      refractedP.x += fluteMask * fluteWave * 0.042;
      refractedP.y += fluteMask * cos(uv.x * 145.0) * 0.012;

      float t = u_time * 0.55;

      // Chromatic dispersion vector (different UV shift per R/G/B channel)
      vec2 dispDir = normalize(vec2(0.75, 0.45) + 0.35 * vec2(sin(t * 0.4), cos(t * 0.3)));
      float dispStrength = 0.032 + fluteMask * 0.045;

      // Upper-left / center cool electric blue-cyan caustic arc
      vec2 coolPos = refractedP * 1.12 + vec2(0.24, -0.24);
      float cR = causticRibbon(coolPos + dispDir * dispStrength * 1.25, t, m);
      float cG = causticRibbon(coolPos, t, m);
      float cB = causticRibbon(coolPos - dispDir * dispStrength * 1.35, t, m);

      float coolEnvelope = exp(-length((uv - vec2(0.42, 0.72)) * vec2(1.4, 1.5)) * 1.45);
      coolEnvelope += 0.45 * exp(-length((uv - vec2(0.22, 0.16)) * vec2(2.2, 2.0)) * 1.9);

      vec3 coolCol = vec3(
        cR * 0.58 + pow(cG, 2.6) * 0.72,
        cG * 0.94 + pow(cB, 2.2) * 0.42,
        cB * 1.55 + pow(cR, 2.0) * 0.35
      ) * coolEnvelope * 1.35;

      // Right-side fiery orange/amber/gold-white optical prism sweep
      vec2 warmPos = refractedP * 0.95 - vec2(0.62, 0.02);
      float wR = causticRibbon(warmPos + dispDir * dispStrength * 1.6, t * 0.88 + 2.4, m);
      float wG = causticRibbon(warmPos + dispDir * dispStrength * 0.3, t * 0.88 + 2.4, m);
      float wB = causticRibbon(warmPos - dispDir * dispStrength * 1.2, t * 0.88 + 2.4, m);

      float warmEnvelope = smoothstep(0.48, 0.98, uv.x) * (0.45 + 0.55 * sin(uv.y * 3.14159));
      // Add vertical ribbed specular highlight inside fluted glass
      float fluteHighlight = fluteMask * (0.5 + 0.5 * sin(uv.x * 145.0)) * 0.38;

      vec3 warmCol = vec3(
        (wR * 1.65 + fluteHighlight * 1.15),
        (wG * 0.76 + pow(wR, 2.4) * 0.52 + fluteHighlight * 0.44),
        (wB * 0.24 + pow(wG, 3.0) * 0.38 + fluteHighlight * 0.08)
      ) * (0.35 + warmEnvelope * 1.45) * warmEnvelope;

      // Subtle lower-left rainbow ring caustic (echoing bottom-left prism halo)
      float loopDist = abs(length((uv - vec2(0.22, 0.14)) * vec2(aspect, 1.0)) - 0.16);
      float loopR = exp(-abs(loopDist - 0.008) * 32.0);
      float loopG = exp(-loopDist * 36.0);
      float loopB = exp(-abs(loopDist + 0.008) * 32.0);
      vec3 loopCol = vec3(loopR * 0.72, loopG * 0.58, loopB * 0.85) * 0.36;

      // Combine onto pure pitch-black void
      vec3 col = vec3(0.0);
      col += coolCol;
      col += warmCol;
      col += loopCol;

      // Filmic soft-clipping for white-hot specular cores without harsh banding
      col = 1.0 - exp(-col * 1.35);

      // Subtle dark center pocket so foreground hero typography stays razor-sharp
      float centerDarken = smoothstep(0.14, 0.52, length((uv - vec2(0.5, 0.48)) * vec2(1.15, 1.0)));
      col *= mix(0.22, 1.0, centerDarken);

      // Procedural micro film grain
      float grain = (hash(gl_FragCoord.xy + fract(u_time) * 100.0) - 0.5) * 0.028;
      col = max(col + grain, 0.0);

      gl_FragColor = vec4(col, 1.0);
    }
  `;

  /* ------------------------------------------------------------------------
     SHADER B: DITHERED MATRIX ECLIPSE
     Opaque dark eclipse core + emerald polar spiral vortex + 4x4 Bayer dither
     + intermittent CRT scanline jitter + u_progress reactive sweep
     ------------------------------------------------------------------------ */
  const ECLIPSE_FRAGMENT_SHADER = `
    precision highp float;

    uniform vec2 u_resolution;
    uniform float u_time;
    uniform float u_progress;

    float hash(vec2 p) {
      p = fract(p * vec2(234.34, 435.345));
      p += dot(p, p + 34.23);
      return fract(p.x * p.y);
    }

    float noise(vec2 p) {
      vec2 i = floor(p);
      vec2 f = fract(p);
      vec2 u = f * f * (3.0 - 2.0 * f);
      float a = hash(i);
      float b = hash(i + vec2(1.0, 0.0));
      float c = hash(i + vec2(0.0, 1.0));
      float d = hash(i + vec2(1.0, 1.0));
      return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
    }

    float fbm(vec2 p) {
      float v = 0.0;
      float amp = 0.52;
      mat2 m = mat2(0.8, 0.6, -0.6, 0.8);
      for (int i = 0; i < 4; i++) {
        v += amp * noise(p);
        p = m * p * 2.05 + vec2(3.1, 1.7);
        amp *= 0.5;
      }
      return v;
    }

    // WebGL1-safe 4x4 ordered Bayer threshold (0.0 .. 1.0)
    float bayer4x4(vec2 cell) {
      vec2 c = mod(floor(cell), 4.0);
      int x = int(c.x);
      int y = int(c.y);
      int val = 0;
      if (y == 0) {
        if (x == 0) val = 0; else if (x == 1) val = 8; else if (x == 2) val = 2; else val = 10;
      } else if (y == 1) {
        if (x == 0) val = 12; else if (x == 1) val = 4; else if (x == 2) val = 14; else val = 6;
      } else if (y == 2) {
        if (x == 0) val = 3; else if (x == 1) val = 11; else if (x == 2) val = 1; else val = 9;
      } else {
        if (x == 0) val = 15; else if (x == 1) val = 7; else if (x == 2) val = 13; else val = 5;
      }
      return (float(val) + 0.5) / 16.0;
    }

    void main() {
      // Pixel-matrix cell snapping for retro halftone matrix look
      float cellSize = 2.6;
      vec2 cellCoord = floor(gl_FragCoord.xy / cellSize);
      vec2 snappedFrag = (cellCoord + 0.5) * cellSize;
      vec2 cellLocal = fract(gl_FragCoord.xy / cellSize);

      vec2 uv = snappedFrag / u_resolution.xy;
      vec2 p = (uv - 0.5) * 2.0;
      p.x *= u_resolution.x / max(u_resolution.y, 1.0);

      // Subtle intermittent CRT horizontal scanline jitter
      float rowId = floor(gl_FragCoord.y / 4.0);
      float jitterTrig = step(0.965, hash(vec2(rowId, floor(u_time * 9.0))));
      p.x += jitterTrig * (hash(vec2(rowId, u_time)) - 0.5) * 0.055;

      float r = length(p);
      float angle = atan(p.y, p.x);

      // Progress-reactive speed & energy
      float prog = clamp(u_progress, 0.0, 1.0);
      float swirlSpeed = 0.42 + prog * 0.65;
      float ringRadius = 0.61;

      // Clockwise progress angle starting at 12 o'clock (0.0 .. 1.0)
      float clockAngle = fract((1.5707963 - angle) / 6.2831853);
      float isInProgressArc = smoothstep(prog + 0.03, prog - 0.015, clockAngle);
      // Slight leading head spark at the active progress tip
      float tipDelta = abs(clockAngle - prog);
      tipDelta = min(tipDelta, 1.0 - tipDelta);
      float tipSpark = exp(-tipDelta * 26.0) * step(0.01, prog);

      // Tangential spiral vortex tendrils in polar space
      float spiralAngle = angle + 2.15 / (r + 0.14) - u_time * swirlSpeed;
      vec2 spiralVec = vec2(cos(spiralAngle), sin(spiralAngle)) * (r * 2.75);
      float vortexNoise = fbm(spiralVec + vec2(u_time * 0.18, -u_time * 0.14));
      float arms = 0.5 + 0.5 * sin(angle * 4.0 + 4.8 * r - u_time * (swirlSpeed * 1.4) + vortexNoise * 3.2);
      arms = pow(arms, 1.65);

      // Primary sharp ring SDF
      float ringDist = abs(r - ringRadius);
      float coreRing = exp(-ringDist * 26.0);

      // Outer billowing spiral corona fading outward
      float outerMask = smoothstep(ringRadius - 0.03, ringRadius + 0.03, r);
      float outerFalloff = exp(-max(r - ringRadius, 0.0) * 4.8);
      float corona = outerMask * outerFalloff * (0.38 + 0.92 * arms * (0.55 + 0.65 * vortexNoise));

      // Combine base ambient halo + boosted active progress arc
      float arcBoost = mix(0.62, 1.38, isInProgressArc) + tipSpark * 0.65;
      float lum = (coreRing * 1.15 + corona * 0.95) * arcBoost;

      // Faint CRT horizontal streak shimmer
      float streak = jitterTrig * outerFalloff * 0.35;
      lum += streak;

      // Hard outer radial vignette so square canvas edges stay invisible
      lum *= smoothstep(1.0, 0.72, r);

      // Ordered 4x4 Bayer dithering + crisp dot-matrix pixel mask
      float threshold = bayer4x4(cellCoord);
      float ditherMask = step(threshold, clamp(lum * 1.18, 0.0, 1.0));
      float dotShape = smoothstep(0.54, 0.24, length(cellLocal - 0.5));
      float stipple = ditherMask * mix(0.72, 1.0, dotShape);

      // Smooth solid core ring blended with stippled dithered tendrils
      float finalEnergy = clamp(coreRing * (0.85 + 0.45 * isInProgressArc) + stipple * clamp(lum * 1.35, 0.0, 1.25), 0.0, 1.45);

      // Intense emerald-mint (#1aff95) -> mid emerald (#00a862) -> deep stipple (#001a0f)
      vec3 deepStipple = vec3(0.0, 0.102, 0.059);
      vec3 midEmerald = vec3(0.0, 0.659, 0.384);
      vec3 mintCore = vec3(0.102, 1.0, 0.584);
      vec3 whiteHot = vec3(0.84, 1.0, 0.94);

      vec3 col = mix(deepStipple, midEmerald, smoothstep(0.05, 0.55, finalEnergy));
      col = mix(col, mintCore, smoothstep(0.45, 0.95, finalEnergy));
      col = mix(col, whiteHot, smoothstep(1.0, 1.4, finalEnergy));

      // Opaque pitch-dark inner eclipse disc (#020504) keeping typography crystal clear
      float innerVoid = smoothstep(ringRadius - 0.005, ringRadius - 0.032, r);
      vec3 eclipseCoreCol = vec3(0.008, 0.020, 0.016);
      col = mix(col, eclipseCoreCol, innerVoid);

      // Alpha: opaque inside eclipse disc + visible wherever ring/stipple glows
      float alpha = clamp(max(innerVoid * 0.96, smoothstep(0.02, 0.22, finalEnergy)), 0.0, 1.0);

      gl_FragColor = vec4(col * alpha, alpha);
    }
  `;

  /* ------------------------------------------------------------------------
     WebGL Quad Runner Helper
     ------------------------------------------------------------------------ */
  class ShaderCanvas {
    constructor(canvas, fragmentSource, options = {}) {
      this.canvas = canvas;
      this.alpha = Boolean(options.alpha);
      this.gl = null;
      this.program = null;
      this.uniforms = {};
      this.ready = false;
      this.init(fragmentSource);
    }

    init(fragmentSource) {
      if (!this.canvas) return;
      const attrs = {
        alpha: this.alpha,
        antialias: false,
        depth: false,
        stencil: false,
        powerPreference: 'high-performance',
        premultipliedAlpha: this.alpha
      };

      const gl =
        this.canvas.getContext('webgl2', attrs) ||
        this.canvas.getContext('webgl', attrs) ||
        this.canvas.getContext('experimental-webgl', attrs);

      if (!gl) return;
      this.gl = gl;

      const vs = this.compile(gl.VERTEX_SHADER, FULLSCREEN_VERTEX_SHADER);
      const fs = this.compile(gl.FRAGMENT_SHADER, fragmentSource);
      if (!vs || !fs) return;

      const program = gl.createProgram();
      gl.attachShader(program, vs);
      gl.attachShader(program, fs);
      gl.linkProgram(program);

      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        console.warn('WebGL link error:', gl.getProgramInfoLog(program));
        return;
      }

      this.program = program;
      gl.useProgram(program);

      // Fullscreen triangle-strip quad
      const buffer = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(
        gl.ARRAY_BUFFER,
        new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]),
        gl.STATIC_DRAW
      );

      const posLoc = gl.getAttribLocation(program, 'a_position');
      gl.enableVertexAttribArray(posLoc);
      gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);

      this.uniforms.resolution = gl.getUniformLocation(program, 'u_resolution');
      this.uniforms.time = gl.getUniformLocation(program, 'u_time');
      this.uniforms.mouse = gl.getUniformLocation(program, 'u_mouse');
      this.uniforms.progress = gl.getUniformLocation(program, 'u_progress');

      this.ready = true;
      this.resize();
    }

    compile(type, source) {
      const gl = this.gl;
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        console.warn('GLSL compile error:', gl.getShaderInfoLog(shader));
        gl.deleteShader(shader);
        return null;
      }
      return shader;
    }

    resize() {
      if (!this.ready) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      const rect = this.canvas.getBoundingClientRect();
      const w = Math.max(1, Math.floor(rect.width * dpr));
      const h = Math.max(1, Math.floor(rect.height * dpr));

      if (this.canvas.width !== w || this.canvas.height !== h) {
        this.canvas.width = w;
        this.canvas.height = h;
      }
      this.gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    }

    render(timeSec, mouseX, mouseY, progress) {
      if (!this.ready) return;
      const gl = this.gl;
      gl.useProgram(this.program);

      if (this.alpha) {
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
      }

      if (this.uniforms.resolution) {
        gl.uniform2f(this.uniforms.resolution, this.canvas.width, this.canvas.height);
      }
      if (this.uniforms.time) {
        gl.uniform1f(this.uniforms.time, timeSec);
      }
      if (this.uniforms.mouse) {
        gl.uniform2f(this.uniforms.mouse, mouseX, mouseY);
      }
      if (this.uniforms.progress) {
        gl.uniform1f(this.uniforms.progress, progress);
      }

      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
  }

  /* ------------------------------------------------------------------------
     Unified Shader Engine Controller
     ------------------------------------------------------------------------ */
  class ShaderEngine {
    constructor() {
      this.prismCanvas = document.getElementById('prism-canvas');
      this.eclipseCanvas = document.getElementById('eclipse-canvas');
      this.heroSection = document.getElementById('hero-section');

      this.prism = new ShaderCanvas(this.prismCanvas, PRISM_FRAGMENT_SHADER, { alpha: false });
      this.eclipse = new ShaderCanvas(this.eclipseCanvas, ECLIPSE_FRAGMENT_SHADER, { alpha: true });

      this.mode = 'DUAL';
      this.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      this.tabVisible = !document.hidden;
      this.heroInView = true;

      this.mouseTarget = { x: 0.5, y: 0.5 };
      this.mouseSmooth = { x: 0.5, y: 0.5 };

      this.progressTarget = 0.0;
      this.progressSmooth = 0.0;

      this.rafId = null;
      this.startTime = performance.now();
      this.elapsedPaused = 0;

      if (!this.prism.ready && !this.eclipse.ready) {
        document.body.classList.add('webgl-fallback');
        return;
      }

      this.bindEvents();
      this.renderSingleFrame();
      this.updateLoopState();
    }

    bindEvents() {
      window.addEventListener('resize', () => {
        this.prism.resize();
        this.eclipse.resize();
        this.renderSingleFrame();
      });

      window.addEventListener(
        'pointermove',
        (e) => {
          this.mouseTarget.x = e.clientX / Math.max(window.innerWidth, 1);
          this.mouseTarget.y = 1.0 - e.clientY / Math.max(window.innerHeight, 1);
        },
        { passive: true }
      );

      document.addEventListener('visibilitychange', () => {
        this.tabVisible = !document.hidden;
        this.updateLoopState();
      });

      if ('IntersectionObserver' in window && this.heroSection) {
        const observer = new IntersectionObserver(
          (entries) => {
            this.heroInView = entries[0]?.isIntersecting ?? true;
            this.updateLoopState();
          },
          { rootMargin: '250px 0px' }
        );
        observer.observe(this.heroSection);
      }
    }

    setMode(mode) {
      const valid = ['DUAL', 'PRISM', 'ECLIPSE', 'LOW'];
      this.mode = valid.includes(mode) ? mode : 'DUAL';
      document.body.dataset.shaderMode = this.mode;
      this.prism.resize();
      this.eclipse.resize();
      this.renderSingleFrame();
      this.updateLoopState();
    }

    setProgress(progress) {
      this.progressTarget = Math.max(0, Math.min(1, Number(progress) || 0));
      if (this.reducedMotion || this.mode === 'LOW') {
        this.progressSmooth = this.progressTarget;
        this.renderSingleFrame();
      }
    }

    shouldAnimate() {
      if (this.reducedMotion || this.mode === 'LOW') return false;
      if (!this.tabVisible) return false;
      if (!this.heroInView && this.mode === 'ECLIPSE') return false;
      return true;
    }

    updateLoopState() {
      if (this.shouldAnimate()) {
        if (!this.rafId) {
          this.startTime = performance.now() - this.elapsedPaused;
          const tick = (now) => {
            this.elapsedPaused = now - this.startTime;
            this.drawFrame(this.elapsedPaused * 0.001);
            this.rafId = requestAnimationFrame(tick);
          };
          this.rafId = requestAnimationFrame(tick);
        }
      } else if (this.rafId) {
        cancelAnimationFrame(this.rafId);
        this.rafId = null;
      }
    }

    renderSingleFrame() {
      this.drawFrame(this.elapsedPaused * 0.001 + 1.8);
    }

    drawFrame(timeSec) {
      // Smooth lerp mouse & progress
      this.mouseSmooth.x += (this.mouseTarget.x - this.mouseSmooth.x) * 0.06;
      this.mouseSmooth.y += (this.mouseTarget.y - this.mouseSmooth.y) * 0.06;
      this.progressSmooth += (this.progressTarget - this.progressSmooth) * 0.08;

      if ((this.mode === 'DUAL' || this.mode === 'PRISM') && this.prism.ready) {
        this.prism.render(timeSec, this.mouseSmooth.x, this.mouseSmooth.y, this.progressSmooth);
      }

      if ((this.mode === 'DUAL' || this.mode === 'ECLIPSE') && this.eclipse.ready && this.heroInView) {
        this.eclipse.render(timeSec, this.mouseSmooth.x, this.mouseSmooth.y, this.progressSmooth);
      }
    }
  }

  global.DevexShaderEngine = ShaderEngine;
})(window);
