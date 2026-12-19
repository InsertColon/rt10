/* ==========================================================================
   shaders.js — Fluid WebGL GLSL Fragment Shader Engine
   1. Chromatic Prism Fluid (3-stage domain-warped liquid + cursor wake)
   2. Dithered Matrix Eclipse (Swirling emerald plasma vortex + 4x4 Bayer)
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
     SHADER A: CHROMATIC PRISM FLUID
     Multi-pass curl/domain-warped liquid caustics + RGB dispersion + wake
     ------------------------------------------------------------------------ */
  const PRISM_FRAGMENT_SHADER = `
    precision highp float;

    uniform vec2 u_resolution;
    uniform float u_time;
    uniform vec2 u_mouse;
    uniform vec2 u_mouseVel;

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

    mat2 rot2(float a) {
      float s = sin(a), c = cos(a);
      return mat2(c, -s, s, c);
    }

    float fbm(vec2 p) {
      float v = 0.0;
      float amp = 0.52;
      mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
      for (int i = 0; i < 4; i++) {
        v += amp * noise(p);
        p = rot * p * 2.02 + vec2(1.7, 9.2);
        amp *= 0.5;
      }
      return v;
    }

    // 3-stage liquid advection (IQ fluid warping)
    vec2 fluidFlow(vec2 p, float t) {
      vec2 q = vec2(
        fbm(p * 1.15 + vec2(t * 0.22, -t * 0.17)),
        fbm(p * 1.15 + vec2(5.2 - t * 0.19, 1.3 + t * 0.24))
      );

      vec2 r = vec2(
        fbm(p * 1.65 + 2.4 * q + vec2(1.7 + t * 0.31, 9.2 - t * 0.21)),
        fbm(p * 1.65 + 2.4 * q + vec2(8.3 - t * 0.27, 2.8 + t * 0.29))
      );

      // Rotational eddy curl
      vec2 swirled = rot2((q.x - q.y) * 1.35 + sin(t * 0.35) * 0.4) * (p + 0.65 * r);
      return swirled + 0.42 * (r - 0.5);
    }

    float liquidCaustic(vec2 p, float t) {
      vec2 w = fluidFlow(p, t);
      float s1 = sin(w.x * 3.2 + cos(w.y * 2.7 - t * 0.85) * 1.8);
      float s2 = cos(w.y * 2.9 - sin(w.x * 2.4 + t * 0.72) * 1.6);
      float ridge = 1.0 - abs(s1 * 0.58 + s2 * 0.42);
      return pow(clamp(ridge, 0.0, 1.0), 3.4);
    }

    void main() {
      vec2 uv = gl_FragCoord.xy / u_resolution.xy;
      float aspect = u_resolution.x / max(u_resolution.y, 1.0);

      vec2 p = (uv - 0.5) * vec2(aspect, 1.0);
      vec2 m = (u_mouse - 0.5) * vec2(aspect, 1.0);

      // Interactive fluid swirl wake around the cursor
      vec2 toMouse = p - m;
      float mDist = length(toMouse);
      float wake = exp(-mDist * 3.0);
      // Tangential vortex + velocity drag
      vec2 perp = vec2(-toMouse.y, toMouse.x);
      p += perp * wake * 0.32;
      p -= u_mouseVel * wake * 1.35;

      // Flowing fluted/reeded glass refraction on the right side
      float fluteMask = smoothstep(0.55, 0.98, uv.x);
      float flutePhase = uv.x * 110.0 + sin(uv.y * 3.8 - u_time * 0.9) * 2.4;
      vec2 refractedP = p;
      refractedP.x += fluteMask * sin(flutePhase) * 0.038;
      refractedP.y += fluteMask * cos(flutePhase) * 0.016;

      float t = u_time * 0.85;

      // Rotating chromatic dispersion vector for iridescent RGB separation
      vec2 dispDir = rot2(t * 0.25) * vec2(0.036 + fluteMask * 0.032, 0.022);

      // Cool electric blue / cyan liquid current
      vec2 coolPos = refractedP * 0.95 + vec2(0.18, -0.14);
      float cR = liquidCaustic(coolPos + dispDir * 1.35, t);
      float cG = liquidCaustic(coolPos, t);
      float cB = liquidCaustic(coolPos - dispDir * 1.45, t);

      float coolEnv = exp(-length((uv - vec2(0.36 + sin(t * 0.3) * 0.08, 0.62 + cos(t * 0.25) * 0.08)) * vec2(1.25, 1.3)) * 1.15);
      coolEnv += 0.45 * exp(-length((uv - vec2(0.18, 0.18)) * vec2(1.8, 1.8)) * 1.5);

      vec3 coolCol = vec3(
        cR * 0.55 + pow(cG, 2.4) * 0.65,
        cG * 0.96 + pow(cB, 2.0) * 0.48,
        cB * 1.60 + pow(cR, 1.8) * 0.35
      ) * (0.28 + coolEnv * 1.25);

      // Warm amber / fiery orange liquid current on right edge
      vec2 warmPos = refractedP * 0.88 - vec2(0.52, 0.04);
      float wR = liquidCaustic(warmPos + dispDir * 1.65, t * 0.92 + 3.1);
      float wG = liquidCaustic(warmPos + dispDir * 0.25, t * 0.92 + 3.1);
      float wB = liquidCaustic(warmPos - dispDir * 1.25, t * 0.92 + 3.1);

      float warmEnv = smoothstep(0.42, 0.96, uv.x) * (0.45 + 0.55 * sin(uv.y * 3.14159 + sin(t * 0.4) * 0.3));
      float fluteGlow = fluteMask * (0.5 + 0.5 * sin(flutePhase)) * 0.28;

      vec3 warmCol = vec3(
        wR * 1.65 + fluteGlow * 1.1,
        wG * 0.78 + pow(wR, 2.2) * 0.5 + fluteGlow * 0.42,
        wB * 0.22 + pow(wG, 2.8) * 0.35 + fluteGlow * 0.08
      ) * warmEnv * 1.35;

      // Blend onto pitch black
      vec3 col = coolCol + warmCol;
      col = 1.0 - exp(-col * 1.25);

      // Keep center pocket dark enough so goal ring & UI pop cleanly
      float centerMask = smoothstep(0.14, 0.52, length((uv - vec2(0.5, 0.48)) * vec2(1.12, 1.0)));
      col *= mix(0.20, 1.0, centerMask);

      // Micro film grain
      float grain = (hash(gl_FragCoord.xy + fract(u_time) * 100.0) - 0.5) * 0.025;
      col = max(col + grain, 0.0);

      gl_FragColor = vec4(col, 1.0);
    }
  `;

  /* ------------------------------------------------------------------------
     SHADER B: DITHERED MATRIX ECLIPSE (FLUID EMERALD PLASMA)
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
        p = m * p * 2.04 + vec2(3.1, 1.7);
        amp *= 0.5;
      }
      return v;
    }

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
      float cellSize = 2.6;
      vec2 cellCoord = floor(gl_FragCoord.xy / cellSize);
      vec2 snappedFrag = (cellCoord + 0.5) * cellSize;
      vec2 cellLocal = fract(gl_FragCoord.xy / cellSize);

      vec2 uv = snappedFrag / u_resolution.xy;
      vec2 p = (uv - 0.5) * 2.0;
      p.x *= u_resolution.x / max(u_resolution.y, 1.0);

      // Subtle CRT horizontal glitch streak
      float rowId = floor(gl_FragCoord.y / 4.0);
      float jitterTrig = step(0.968, hash(vec2(rowId, floor(u_time * 10.0))));
      p.x += jitterTrig * (hash(vec2(rowId, u_time)) - 0.5) * 0.05;

      float r = length(p);
      float angle = atan(p.y, p.x);

      float prog = clamp(u_progress, 0.0, 1.0);
      float swirlSpeed = 0.78 + prog * 0.75;
      float ringRadius = 0.61;

      // Clockwise progress arc starting at 12 o'clock
      float clockAngle = fract((1.5707963 - angle) / 6.2831853);
      float isInProgressArc = smoothstep(prog + 0.03, prog - 0.015, clockAngle);
      float tipDelta = abs(clockAngle - prog);
      tipDelta = min(tipDelta, 1.0 - tipDelta);
      float tipSpark = exp(-tipDelta * 24.0) * step(0.01, prog);

      // Two-layer fluid plasma swirl around the ring
      float spiralA = angle + 2.4 / (r + 0.15) - u_time * swirlSpeed;
      vec2 flowUV = vec2(cos(spiralA), sin(spiralA)) * (r * 2.6);
      float n1 = fbm(flowUV + vec2(u_time * 0.32, -u_time * 0.24));
      float n2 = fbm(flowUV * 1.45 + vec2(n1 * 2.2 - u_time * 0.28, n1 * 1.8 + u_time * 0.22));
      float arms = 0.5 + 0.5 * sin(angle * 3.0 + 5.2 * r - u_time * (swirlSpeed * 1.6) + n2 * 4.2);
      arms = pow(arms, 1.45);

      // Slightly breathing fluid ring SDF
      float fluidWobble = (n2 - 0.5) * 0.022;
      float ringDist = abs(r - (ringRadius + fluidWobble));
      float coreRing = exp(-ringDist * 24.0);

      float outerMask = smoothstep(ringRadius - 0.03, ringRadius + 0.03, r);
      float outerFalloff = exp(-max(r - ringRadius, 0.0) * 4.4);
      float corona = outerMask * outerFalloff * (0.35 + 1.05 * arms * (0.45 + 0.85 * n2));

      float arcBoost = mix(0.62, 1.4, isInProgressArc) + tipSpark * 0.7;
      float lum = (coreRing * 1.15 + corona * 1.05) * arcBoost;
      lum += jitterTrig * outerFalloff * 0.35;
      lum *= smoothstep(1.0, 0.72, r);

      float threshold = bayer4x4(cellCoord);
      float ditherMask = step(threshold, clamp(lum * 1.2, 0.0, 1.0));
      float dotShape = smoothstep(0.54, 0.24, length(cellLocal - 0.5));
      float stipple = ditherMask * mix(0.72, 1.0, dotShape);

      float finalEnergy = clamp(coreRing * (0.85 + 0.45 * isInProgressArc) + stipple * clamp(lum * 1.38, 0.0, 1.28), 0.0, 1.45);

      vec3 deepStipple = vec3(0.0, 0.102, 0.059);
      vec3 midEmerald = vec3(0.0, 0.659, 0.384);
      vec3 mintCore = vec3(0.102, 1.0, 0.584);
      vec3 whiteHot = vec3(0.84, 1.0, 0.94);

      vec3 col = mix(deepStipple, midEmerald, smoothstep(0.05, 0.55, finalEnergy));
      col = mix(col, mintCore, smoothstep(0.45, 0.95, finalEnergy));
      col = mix(col, whiteHot, smoothstep(1.0, 1.4, finalEnergy));

      float innerVoid = smoothstep(ringRadius - 0.005, ringRadius - 0.032, r);
      vec3 eclipseCoreCol = vec3(0.008, 0.020, 0.016);
      col = mix(col, eclipseCoreCol, innerVoid);

      float alpha = clamp(max(innerVoid * 0.96, smoothstep(0.02, 0.22, finalEnergy)), 0.0, 1.0);
      gl_FragColor = vec4(col * alpha, alpha);
    }
  `;

  /* ------------------------------------------------------------------------
     WebGL Quad Runner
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
      this.uniforms.mouseVel = gl.getUniformLocation(program, 'u_mouseVel');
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

    render(timeSec, mouseX, mouseY, velX, velY, progress) {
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
      if (this.uniforms.mouseVel) {
        gl.uniform2f(this.uniforms.mouseVel, velX, velY);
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
      this.tabVisible = !document.hidden;
      this.heroInView = true;

      this.mouseTarget = { x: 0.5, y: 0.5 };
      this.mouseSmooth = { x: 0.5, y: 0.5 };
      this.mouseVel = { x: 0, y: 0 };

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
          const nx = e.clientX / Math.max(window.innerWidth, 1);
          const ny = 1.0 - e.clientY / Math.max(window.innerHeight, 1);
          this.mouseVel.x = Math.max(-0.25, Math.min(0.25, this.mouseVel.x + (nx - this.mouseTarget.x) * 0.9));
          this.mouseVel.y = Math.max(-0.25, Math.min(0.25, this.mouseVel.y + (ny - this.mouseTarget.y) * 0.9));
          this.mouseTarget.x = nx;
          this.mouseTarget.y = ny;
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
      if (this.mode === 'LOW') {
        this.progressSmooth = this.progressTarget;
        this.renderSingleFrame();
      }
    }

    shouldAnimate() {
      if (this.mode === 'LOW') return false;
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
      this.mouseSmooth.x += (this.mouseTarget.x - this.mouseSmooth.x) * 0.07;
      this.mouseSmooth.y += (this.mouseTarget.y - this.mouseSmooth.y) * 0.07;
      // Fluid viscosity damping on cursor wake
      this.mouseVel.x *= 0.92;
      this.mouseVel.y *= 0.92;
      this.progressSmooth += (this.progressTarget - this.progressSmooth) * 0.08;

      if ((this.mode === 'DUAL' || this.mode === 'PRISM') && this.prism.ready) {
        this.prism.render(
          timeSec,
          this.mouseSmooth.x,
          this.mouseSmooth.y,
          this.mouseVel.x,
          this.mouseVel.y,
          this.progressSmooth
        );
      }

      if ((this.mode === 'DUAL' || this.mode === 'ECLIPSE') && this.eclipse.ready && this.heroInView) {
        this.eclipse.render(
          timeSec,
          this.mouseSmooth.x,
          this.mouseSmooth.y,
          this.mouseVel.x,
          this.mouseVel.y,
          this.progressSmooth
        );
      }
    }
  }

  global.DevexShaderEngine = ShaderEngine;
})(window);
