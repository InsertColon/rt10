/* ==========================================================================
   shaders.js — Realistic Black Hole & Gravitationally-Lensed Starfield
   1. Deep Space Starfield (4-layer parallax stars + live gravitational lensing)
   2. Realistic Black Hole (Event horizon + relativistic photon ring + dust arcs)
   Zero dependencies · WebGL2/WebGL1 compatible · Always-on smooth animation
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
     SHADER A: DEEP SPACE MOVING STARFIELD WITH REAL-TIME GRAVITATIONAL LENSING
     ------------------------------------------------------------------------ */
  const STARFIELD_FRAGMENT_SHADER = `
    precision highp float;

    uniform vec2 u_resolution;
    uniform float u_time;
    uniform vec2 u_mouse;
    uniform vec2 u_bhCenter;   // Black hole center in UV (0..1, bottom-left origin)
    uniform float u_bhRadius;  // Black hole shadow radius in screen-height units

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

    float noise(vec2 p) {
      vec2 i = floor(p);
      vec2 f = fract(p);
      vec2 u = f * f * (3.0 - 2.0 * f);
      float a = hash21(i);
      float b = hash21(i + vec2(1.0, 0.0));
      float c = hash21(i + vec2(0.0, 1.0));
      float d = hash21(i + vec2(1.0, 1.0));
      return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
    }

    float fbm(vec2 p) {
      float v = 0.0;
      float amp = 0.5;
      mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
      for (int i = 0; i < 4; i++) {
        v += amp * noise(p);
        p = rot * p * 2.03 + vec2(4.1, 2.7);
        amp *= 0.5;
      }
      return v;
    }

    mat2 rot2(float a) {
      float s = sin(a), c = cos(a);
      return mat2(c, -s, s, c);
    }

    // Realistic blackbody stellar tint (blue-white, pure white, warm gold, amber)
    vec3 starColor(float seed) {
      if (seed < 0.24) return vec3(0.74, 0.86, 1.00);
      if (seed < 0.58) return vec3(1.00, 0.98, 0.94);
      if (seed < 0.84) return vec3(1.00, 0.86, 0.64);
      return vec3(1.00, 0.72, 0.45);
    }

    // Procedural star layer with smooth twinkle & crisp pinpoint cores
    vec3 starLayer(vec2 uv, float scale, float density, float brightness, float timeOffset) {
      vec2 gv = fract(uv * scale) - 0.5;
      vec2 id = floor(uv * scale);
      vec3 col = vec3(0.0);

      for (int y = -1; y <= 1; y++) {
        for (int x = -1; x <= 1; x++) {
          vec2 offs = vec2(float(x), float(y));
          vec2 cellId = id + offs;
          float rnd = hash21(cellId);
          if (rnd > density) continue;

          vec2 jitter = hash22(cellId) - 0.5;
          vec2 pos = offs + jitter * 0.78 - gv;
          float d = length(pos);

          float size = mix(0.014, 0.068, pow(hash21(cellId + 19.7), 2.8));
          float core = exp(-d * d / (size * size));
          float halo = exp(-d * 9.0) * 0.24 * step(0.75, hash21(cellId + 7.3));

          float twinkleSpeed = 1.4 + hash21(cellId + 41.2) * 3.2;
          float twinkle = 0.76 + 0.24 * sin(u_time * twinkleSpeed + rnd * 62.83 + timeOffset);

          vec3 tint = starColor(hash21(cellId + 91.1));
          col += tint * (core + halo) * twinkle * brightness;
        }
      }
      return col;
    }

    void main() {
      float aspect = u_resolution.x / max(u_resolution.y, 1.0);
      vec2 uv = gl_FragCoord.xy / u_resolution.xy;

      // Aspect-corrected coordinates (height = 1.0)
      vec2 p = (uv - 0.5) * vec2(aspect, 1.0);
      vec2 bh = (u_bhCenter - 0.5) * vec2(aspect, 1.0);
      vec2 m = (u_mouse - 0.5) * 0.045;

      // Gravitational lensing around the live black hole position
      vec2 d = p - bh;
      float dist = length(d);
      float rS = max(u_bhRadius, 0.05);

      // Schwarzschild light deflection + subtle relativistic frame-dragging swirl
      float lensStrength = (rS * rS) / max(dist * dist, rS * rS * 0.42);
      vec2 pLensed = p - d * clamp(lensStrength * 0.52, 0.0, 1.45);
      pLensed = bh + rot2(clamp(lensStrength * 0.22, 0.0, 0.65)) * (pLensed - bh);

      // Slow majestic cosmic rotation + forward drift
      float slowRot = u_time * 0.012;
      vec2 spaceP = rot2(slowRot) * pLensed;

      // 4 parallax star layers (distant dust -> bright foreground stars)
      vec3 stars = vec3(0.0);
      stars += starLayer(spaceP + vec2(u_time * 0.0035,  u_time * 0.0014) + m * 0.25, 42.0, 0.55, 0.42, 0.0);
      stars += starLayer(spaceP + vec2(u_time * 0.0065, -u_time * 0.0022) + m * 0.50, 26.0, 0.42, 0.72, 1.7);
      stars += starLayer(spaceP + vec2(u_time * 0.0105,  u_time * 0.0038) + m * 0.85, 15.0, 0.30, 1.15, 3.4);
      stars += starLayer(spaceP + vec2(u_time * 0.0155, -u_time * 0.0045) + m * 1.25,  8.5, 0.22, 1.45, 5.1);

      // Subtle Einstein-ring magnification brightening right outside the photon sphere
      float einsteinBoost = 1.0 + 0.95 * exp(-abs(dist - rS * 1.32) * 14.0);
      stars *= einsteinBoost;

      // Ultra-subtle deep space nebula / Milky Way dust band
      float dustA = fbm(spaceP * 2.2 + vec2(u_time * 0.008, -u_time * 0.005));
      float dustB = fbm(spaceP * 4.1 + dustA * 1.4);
      float band = exp(-abs(spaceP.y + spaceP.x * 0.35 - 0.06) * 2.6);
      vec3 nebula = mix(vec3(0.012, 0.018, 0.032), vec3(0.055, 0.032, 0.018), dustB) * dustA * band * 0.65;

      vec3 col = vec3(0.004, 0.005, 0.008) + nebula + stars;

      // Pure black event horizon occlusion mask so no background stars bleed into the shadow
      float shadowMask = smoothstep(rS * 0.90, rS * 1.05, dist);
      col *= shadowMask;

      // Filmic soft tone-mapping + micro grain
      col = 1.0 - exp(-col * 1.25);
      float grain = (hash21(gl_FragCoord.xy + fract(u_time) * 100.0) - 0.5) * 0.014;
      col = max(col + grain, 0.0);

      gl_FragColor = vec4(col, 1.0);
    }
  `;

  /* ------------------------------------------------------------------------
     SHADER B: REALISTIC BLACK HOLE (EVENT HORIZON + PHOTON RING + LENSED ARCS)
     ------------------------------------------------------------------------ */
  const BLACKHOLE_FRAGMENT_SHADER = `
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

    void main() {
      vec2 uv = gl_FragCoord.xy / u_resolution.xy;
      vec2 p = (uv - 0.5) * 2.0;
      p.x *= u_resolution.x / max(u_resolution.y, 1.0);

      float r = length(p);
      float angle = atan(p.y, p.x);

      float prog = clamp(u_progress, 0.0, 1.0);
      float R = 0.57; // Event horizon radius (keeps typography inside 100% crisp)

      // Smooth relativistic orbital plasma motion
      float orbitSpeed = 0.42 + prog * 0.25;
      float spiralAngle = angle - u_time * orbitSpeed + 1.85 / (r + 0.18);
      vec2 polarFlow = vec2(cos(spiralAngle), sin(spiralAngle)) * (r * 3.1);

      float n1 = fbm(polarFlow + vec2(u_time * 0.16, -u_time * 0.12));
      float n2 = fbm(polarFlow * 1.9 + vec2(n1 * 2.0 - u_time * 0.22, n1 * 1.5 + u_time * 0.18));

      // Relativistic Doppler beaming (one side naturally burns slightly hotter)
      float doppler = 0.80 + 0.24 * cos(angle - 0.85 - u_time * 0.18);

      // Clockwise subtle goal-progress energy boost (starts at 12 o'clock)
      float clockAngle = fract((1.5707963 - angle) / 6.2831853);
      float progArc = smoothstep(prog + 0.04, prog - 0.02, clockAngle);
      float energyBoost = mix(0.88, 1.18, progArc);

      // 1. Razor-sharp white-hot photon sphere ring
      float ringDist = abs(r - (R + 0.012 + (n2 - 0.5) * 0.008));
      float photonCore = exp(-ringDist * 44.0) * 1.45;
      float photonBloom = exp(-ringDist * 14.0) * 0.88;

      // 2. Swirling golden-amber accretion halo outside the event horizon
      float outerMask = smoothstep(R - 0.015, R + 0.025, r);
      float haloFalloff = exp(-max(r - R, 0.0) * 7.2);
      float filaments = pow(clamp(0.45 + 0.75 * n2, 0.0, 1.3), 1.6);
      float accretionHalo = outerMask * haloFalloff * filaments * 0.92;

      // 3. Gravitationally-lensed concentric star arcs & orbital dust streaks
      float arcZone = smoothstep(R + 0.03, R + 0.10, r) * smoothstep(0.98, 0.68, r);
      float radialBands = sin(r * 135.0 + n1 * 2.5);
      float streakMask = smoothstep(0.72, 0.98, radialBands);
      float angularChunks = noise(vec2(angle * 7.0 - u_time * (0.55 / max(r, 0.25)), floor(r * 32.0)));
      float lensedArcs = arcZone * streakMask * pow(angularChunks, 3.2) * 1.35;

      // Fine swirling stardust halo (subtle granular light like cosmic dust)
      float dustAngle = angle - u_time * (0.28 / max(r, 0.3));
      float dustGrain = hash(floor(vec2(dustAngle * 140.0, r * 140.0)));
      float dustStreak = smoothstep(0.86, 0.99, dustGrain) * arcZone * (0.35 + 0.65 * n1) * 0.55;

      // Combine luminous energy & fade cleanly before square canvas border
      float edgeFade = smoothstep(1.0, 0.72, r);
      float totalGlow = (photonCore + photonBloom + accretionHalo) * doppler * energyBoost * edgeFade;

      // Realistic blackbody accretion palette: deep burnt ember -> warm gold -> incandescent white
      vec3 ember = vec3(0.42, 0.11, 0.03);
      vec3 amber = vec3(0.95, 0.46, 0.16);
      vec3 gold  = vec3(1.00, 0.82, 0.56);
      vec3 white = vec3(1.00, 0.98, 0.95);

      vec3 col = mix(vec3(0.0), ember, smoothstep(0.02, 0.28, totalGlow));
      col = mix(col, amber, smoothstep(0.22, 0.65, totalGlow));
      col = mix(col, gold,  smoothstep(0.60, 1.15, totalGlow));
      col = mix(col, white, smoothstep(1.10, 1.75, totalGlow));

      // Add golden-white lensed star arcs & silver-warm cosmic dust
      col += vec3(1.00, 0.88, 0.65) * lensedArcs * edgeFade;
      col += vec3(0.96, 0.92, 0.86) * dustStreak * edgeFade;

      // Filmic soft clip
      col = 1.0 - exp(-col * 1.35);

      // 4. Event Horizon Shadow (pure abyssal black core with razor-thin inner curvature)
      float innerVoid = smoothstep(R + 0.004, R - 0.022, r);
      float subtleRim = smoothstep(R - 0.14, R - 0.01, r) * 0.035;
      vec3 shadowCol = vec3(subtleRim * 0.9, subtleRim * 0.85, subtleRim * 0.8);
      col = mix(col, shadowCol, innerVoid);

      // Premultiplied alpha: 100% opaque inside event horizon + smooth additive-like outer glow
      float glowAlpha = clamp(totalGlow * 0.92 + lensedArcs * 0.85 + dustStreak * 0.75, 0.0, 1.0);
      float alpha = clamp(max(innerVoid, glowAlpha), 0.0, 1.0);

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
      this.uniforms.progress = gl.getUniformLocation(program, 'u_progress');
      this.uniforms.bhCenter = gl.getUniformLocation(program, 'u_bhCenter');
      this.uniforms.bhRadius = gl.getUniformLocation(program, 'u_bhRadius');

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

    render(timeSec, mouseX, mouseY, progress, bhCenterX, bhCenterY, bhRadius) {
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
      if (this.uniforms.bhCenter) {
        gl.uniform2f(this.uniforms.bhCenter, bhCenterX, bhCenterY);
      }
      if (this.uniforms.bhRadius) {
        gl.uniform1f(this.uniforms.bhRadius, bhRadius);
      }

      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
  }

  /* ------------------------------------------------------------------------
     Unified Shader Engine Controller
     ------------------------------------------------------------------------ */
  class ShaderEngine {
    constructor() {
      this.starCanvas = document.getElementById('prism-canvas');
      this.holeCanvas = document.getElementById('eclipse-canvas');
      this.heroSection = document.getElementById('hero-section');

      this.stars = new ShaderCanvas(this.starCanvas, STARFIELD_FRAGMENT_SHADER, { alpha: false });
      this.hole = new ShaderCanvas(this.holeCanvas, BLACKHOLE_FRAGMENT_SHADER, { alpha: true });

      this.mode = 'DUAL';
      this.tabVisible = !document.hidden;
      this.heroInView = true;

      this.mouseTarget = { x: 0.5, y: 0.5 };
      this.mouseSmooth = { x: 0.5, y: 0.5 };

      this.progressTarget = 0.0;
      this.progressSmooth = 0.0;

      this.bhCenter = { x: 0.5, y: 0.55 };
      this.bhRadius = 0.18;

      this.rafId = null;
      this.startTime = performance.now();
      this.elapsedPaused = 0;

      if (!this.stars.ready && !this.hole.ready) {
        document.body.classList.add('webgl-fallback');
        return;
      }

      this.updateBlackHoleBounds();
      this.bindEvents();
      this.renderSingleFrame();
      this.updateLoopState();
    }

    updateBlackHoleBounds() {
      if (!this.holeCanvas) return;
      const rect = this.holeCanvas.getBoundingClientRect();
      const vw = Math.max(window.innerWidth, 1);
      const vh = Math.max(window.innerHeight, 1);
      this.bhCenter.x = (rect.left + rect.width * 0.5) / vw;
      this.bhCenter.y = 1.0 - (rect.top + rect.height * 0.5) / vh;
      this.bhRadius = (rect.height * 0.5 * 0.57) / vh;
    }

    bindEvents() {
      window.addEventListener('resize', () => {
        this.stars.resize();
        this.hole.resize();
        this.updateBlackHoleBounds();
        this.renderSingleFrame();
      });

      window.addEventListener('scroll', () => {
        this.updateBlackHoleBounds();
      }, { passive: true });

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
      this.stars.resize();
      this.hole.resize();
      this.updateBlackHoleBounds();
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
      this.mouseSmooth.x += (this.mouseTarget.x - this.mouseSmooth.x) * 0.05;
      this.mouseSmooth.y += (this.mouseTarget.y - this.mouseSmooth.y) * 0.05;
      this.progressSmooth += (this.progressTarget - this.progressSmooth) * 0.08;

      if ((this.mode === 'DUAL' || this.mode === 'PRISM') && this.stars.ready) {
        this.stars.render(
          timeSec,
          this.mouseSmooth.x,
          this.mouseSmooth.y,
          this.progressSmooth,
          this.bhCenter.x,
          this.bhCenter.y,
          this.bhRadius
        );
      }

      if ((this.mode === 'DUAL' || this.mode === 'ECLIPSE') && this.hole.ready && this.heroInView) {
        this.hole.render(
          timeSec,
          this.mouseSmooth.x,
          this.mouseSmooth.y,
          this.progressSmooth,
          this.bhCenter.x,
          this.bhCenter.y,
          this.bhRadius
        );
      }
    }
  }

  global.DevexShaderEngine = ShaderEngine;
})(window);
