/* ==========================================================================
   shaders.js — Relativistic 3D Black Hole + Exact Gravitational Star Lensing
   1. Deep-Space Starfield with Schwarzschild Einstein-ring star arcs & twin
      inverted counter-images as stars drift behind the event horizon
   2. Seamless 64-step 3D Geodesic Black Hole with Doppler-beamed plasma
   3. Subtle real-time gravitational-lens shimmer & parallax on center info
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
     SHADER A: DEEP-SPACE STARFIELD WITH STRONG SCHWARZSCHILD LENSING ARCS
     ------------------------------------------------------------------------ */
  const STARFIELD_FRAGMENT_SHADER = `
    precision highp float;

    uniform vec2 u_resolution;
    uniform float u_time;
    uniform vec2 u_mouse;
    uniform vec2 u_bhCenter;
    uniform float u_bhRadius;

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
        p = rot * p * 2.04 + vec2(3.7, 1.9);
        amp *= 0.5;
      }
      return v;
    }

    mat2 rot2(float a) {
      float s = sin(a), c = cos(a);
      return mat2(c, -s, s, c);
    }

    vec3 aces(vec3 x) {
      return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
    }

    vec3 spectralColor(float seed) {
      if (seed < 0.16) return vec3(0.62, 0.80, 1.00);
      if (seed < 0.38) return vec3(0.86, 0.92, 1.00);
      if (seed < 0.68) return vec3(1.00, 0.98, 0.95);
      if (seed < 0.86) return vec3(1.00, 0.86, 0.66);
      return vec3(1.00, 0.68, 0.42);
    }

    // Star layer evaluated in true gravitationally-deflected sky coordinates:
    // Distant stars stay pinpoint crisp, while stars near the Einstein ring
    // physically stretch into thin curved tangential arcs!
    vec3 starLayer(
      vec2 skyUV,
      float scale,
      float density,
      float brightness,
      float minRad,
      float maxRad,
      float spikeStrength,
      float lensingFactor
    ) {
      vec2 gv = fract(skyUV * scale) - 0.5;
      vec2 id = floor(skyUV * scale);
      vec3 col = vec3(0.0);

      // Keep radial floor tight so Einstein arcs remain crisp ribbons instead of blobs
      float pixelFloor = (scale / max(u_resolution.y, 480.0)) * 0.68;

      for (int y = -1; y <= 1; y++) {
        for (int x = -1; x <= 1; x++) {
          vec2 offs = vec2(float(x), float(y));
          vec2 cellId = id + offs;
          float rnd = hash21(cellId);
          if (rnd > density) continue;

          vec2 jitter = (hash22(cellId) - 0.5) * 0.80;
          vec2 pos = offs + jitter - gv;
          float d = length(pos);

          float magSeed = hash21(cellId + 17.3);
          float lumWeight = pow(magSeed, 2.8);
          float radius = max(mix(minRad, maxRad, lumWeight), pixelFloor);

          float core = exp(-d * d / (radius * radius));
          float halo = (radius * 0.14) / (d * d + radius * radius * 2.1) * (0.20 + 0.80 * lumWeight);

          // Suppress cross spikes inside strong lensing zone so arcs stay pure curves
          float spikes = 0.0;
          if (spikeStrength > 0.0 && magSeed > 0.80 && lensingFactor < 0.35) {
            float sx = exp(-abs(pos.y) / (radius * 0.72)) * exp(-abs(pos.x) * 8.5);
            float sy = exp(-abs(pos.x) / (radius * 0.72)) * exp(-abs(pos.y) * 8.5);
            spikes = (sx + sy) * spikeStrength * (magSeed - 0.80) * 5.0 * (1.0 - lensingFactor * 2.5);
          }

          float twSpeed = 1.1 + hash21(cellId + 43.1) * 2.6;
          float twinkle = 0.86 + 0.14 * sin(u_time * twSpeed + rnd * 62.83);

          vec3 tint = spectralColor(hash21(cellId + 91.7));
          float intensity = (core * 1.2 + halo * 0.45 + spikes) * twinkle * brightness * (0.32 + 1.18 * lumWeight);
          col += tint * intensity;
        }
      }
      return col;
    }

    void main() {
      float aspect = u_resolution.x / max(u_resolution.y, 1.0);
      vec2 uv = gl_FragCoord.xy / u_resolution.xy;

      vec2 p = (uv - 0.5) * vec2(aspect, 1.0);
      vec2 bh = (u_bhCenter - 0.5) * vec2(aspect, 1.0);
      vec2 m = (u_mouse - 0.5) * 0.032;

      // Exact Schwarzschild gravitational lens mapping: beta = d * (1 - rE^2 / r^2)
      // Stars passing near rE stretch tangentially into Einstein arcs and produce
      // inverted secondary counter-images between rS and rE!
      vec2 d = p - bh;
      float dist = length(d);
      vec2 dir = d / max(dist, 1e-5);
      float rS = max(u_bhRadius, 0.04);
      float u = dist / rS;

      // Einstein radius sits visibly outside the golden accretion halo
      float rE = rS * 1.54;
      float invU2 = (rE * rE) / max(dist * dist, rS * rS * 0.85);

      // Strong-field logarithmic deflection near the photon sphere (u -> 1.0)
      float strongPull = rS * 0.18 * log(1.0 + 1.15 / max(u - 0.92, 0.05));
      vec2 beta = d * (1.0 - invU2) - dir * strongPull;

      // Relativistic Kerr frame-dragging swirl near the black hole
      float dragAngle = 0.34 / pow(max(u, 0.94), 2.35);
      beta = rot2(dragAngle) * beta;

      vec2 skyP = bh + beta;

      // How strongly this pixel is lensed (0 far away -> 1 right on the Einstein ring)
      float lensZone = clamp(exp(-abs(dist - rE) / (rS * 0.65)) + exp(-max(u - 1.0, 0.0) * 2.2), 0.0, 1.0);

      // Steady cosmic drift so you watch stars glide into the gravity well and bend into arcs
      vec2 spaceBase = rot2(u_time * 0.008) * skyP;

      // Faint realistic Milky Way band & obscuring dark dust lanes (also lensed!)
      vec2 mwCoord = rot2(-0.46) * (spaceBase + vec2(u_time * 0.003, 0.0) + m * 0.14);
      float bandProfile = exp(-abs(mwCoord.y + 0.04) * 3.6);
      float starCloud = fbm(mwCoord * vec2(2.6, 5.2) + vec2(1.4, -0.8));
      float fineCloud = fbm(mwCoord * vec2(6.5, 11.0) + starCloud * 1.6);
      float darkLane = smoothstep(0.36, 0.72, fbm(mwCoord * vec2(4.2, 8.8) + vec2(8.3, 2.1)));

      vec3 galacticLight = mix(
        vec3(0.022, 0.034, 0.062),
        vec3(0.075, 0.054, 0.036),
        smoothstep(0.25, 0.75, fineCloud)
      ) * bandProfile * pow(starCloud, 1.35) * (1.0 - 0.70 * darkLane) * 0.85;

      float dustDim = 1.0 - 0.50 * darkLane * bandProfile;

      // 4 depth-parallax star layers (faster drift makes live star-bending clearly visible)
      vec3 stars = vec3(0.0);
      stars += starLayer(spaceBase + vec2(u_time * 0.0045,  u_time * 0.0014) + m * 0.18, 68.0, 0.58, 0.48 * dustDim, 0.011, 0.028, 0.0,  lensZone);
      stars += starLayer(spaceBase + vec2(u_time * 0.0085, -u_time * 0.0022) + m * 0.42, 36.0, 0.48, 0.84 * dustDim, 0.014, 0.040, 0.0,  lensZone);
      stars += starLayer(spaceBase + vec2(u_time * 0.0135,  u_time * 0.0034) + m * 0.74, 19.0, 0.36, 1.24,           0.016, 0.052, 0.22, lensZone);
      stars += starLayer(spaceBase + vec2(u_time * 0.0195, -u_time * 0.0046) + m * 1.08, 10.5, 0.24, 1.60,           0.020, 0.066, 0.48, lensZone);

      // Physical gravitational magnification right along the Einstein ring
      float einsteinMag = 1.0 + 1.35 * exp(-abs(dist - rE) / (rS * 0.34));
      stars *= einsteinMag;

      // Subtle warm golden light scatter bleeding softly from the photon sphere
      float gravHaze = exp(-max(u - 1.0, 0.0) * 3.1) * 0.055;
      vec3 col = vec3(0.002, 0.0028, 0.0048) + galacticLight + stars + vec3(1.0, 0.62, 0.32) * gravHaze;

      // Pure black event horizon occlusion
      float shadowMask = smoothstep(rS * 0.96, rS * 1.03, dist);
      col *= shadowMask;

      col = aces(col * 1.18);

      float grain = (hash21(gl_FragCoord.xy + fract(u_time) * 100.0) - 0.5) * 0.012;
      col = max(col + grain, 0.0);

      gl_FragColor = vec4(col, 1.0);
    }
  `;

  /* ------------------------------------------------------------------------
     SHADER B: SEAMLESS 3D GEODESIC RAY-MARCHED RELATIVISTIC BLACK HOLE
     ------------------------------------------------------------------------ */
  const BLACKHOLE_FRAGMENT_SHADER = `
    precision highp float;

    uniform vec2 u_resolution;
    uniform float u_time;
    uniform float u_progress;
    uniform vec2 u_mouse;

    float hash21(vec2 p) {
      p = fract(p * vec2(234.34, 435.345));
      p += dot(p, p + 34.23);
      return fract(p.x * p.y);
    }

    float noise2(vec2 p) {
      vec2 i = floor(p);
      vec2 f = fract(p);
      vec2 u = f * f * (3.0 - 2.0 * f);
      float a = hash21(i);
      float b = hash21(i + vec2(1.0, 0.0));
      float c = hash21(i + vec2(0.0, 1.0));
      float d = hash21(i + vec2(1.0, 1.0));
      return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
    }

    float fbm2(vec2 p) {
      float v = 0.0;
      float amp = 0.52;
      mat2 m = mat2(0.80, 0.60, -0.60, 0.80);
      for (int i = 0; i < 4; i++) {
        v += amp * noise2(p);
        p = m * p * 2.05 + vec2(2.3, 1.7);
        amp *= 0.5;
      }
      return v;
    }

    mat2 rot2(float a) {
      float s = sin(a), c = cos(a);
      return mat2(c, -s, s, c);
    }

    vec3 blackbody(float temp) {
      float t = clamp(temp, 0.0, 1.6);
      vec3 c0 = vec3(0.26, 0.03, 0.005);
      vec3 c1 = vec3(0.92, 0.25, 0.04);
      vec3 c2 = vec3(1.00, 0.68, 0.28);
      vec3 c3 = vec3(1.00, 0.95, 0.86);
      vec3 c4 = vec3(0.92, 0.96, 1.00);

      vec3 col = mix(c0, c1, smoothstep(0.0, 0.35, t));
      col = mix(col, c2, smoothstep(0.30, 0.72, t));
      col = mix(col, c3, smoothstep(0.68, 1.15, t));
      col = mix(col, c4, smoothstep(1.12, 1.55, t));
      return col;
    }

    vec3 aces(vec3 x) {
      return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
    }

    void sampleAccretionDisk(
      vec3 hit,
      vec3 rayDir,
      float time,
      float prog,
      out vec3 emitCol,
      out float opacity
    ) {
      float r = length(hit.xz);

      float innerEdge = smoothstep(2.68, 3.05, r);
      float outerEdge = smoothstep(6.25, 3.60, r);
      float radialEnv = innerEdge * outerEdge;

      if (radialEnv <= 0.001) {
        emitCol = vec3(0.0);
        opacity = 0.0;
        return;
      }

      // Differential Keplerian shear (100% seamless — zero atan discontinuities)
      float speed = 0.44 + prog * 0.22;
      float shearAngle = time * speed * pow(3.0 / max(r, 1.5), 1.35) + 2.4 * log(r);

      vec2 p1 = rot2(shearAngle) * hit.xz;
      vec2 p2 = rot2(shearAngle * 1.48 - 0.9) * hit.xz;

      float turbA = fbm2(p1 * 1.40);
      float turbB = fbm2(p2 * 2.75 + vec2(turbA * 1.8, -turbA * 1.4));

      float fineRings = 0.58 + 0.42 * sin(r * 13.5 + turbA * 5.2 - time * 0.45);
      float filaments = smoothstep(0.18, 0.88, turbB * 0.68 + turbA * 0.32);
      float innerHeatBoost = 1.0 + 1.85 * exp(-(r - 2.85) * 2.2);

      vec3 orbDir = normalize(vec3(-hit.z, 0.0, hit.x));
      float beta = clamp(sqrt(0.46 / max(r - 0.9, 0.35)), 0.0, 0.52);
      float doppler = sqrt(1.0 - beta * beta) / max(1.0 - beta * dot(orbDir, -rayDir), 0.38);
      float gravRed = sqrt(clamp(1.0 - 1.0 / max(r, 1.02), 0.12, 1.0));
      float g = doppler * gravRed;

      float baseTemp = mix(1.08, 0.18, clamp((r - 2.75) / 3.4, 0.0, 1.0));
      float localTemp = baseTemp * pow(g, 0.95) * (0.72 + 0.48 * filaments);

      float density = radialEnv * fineRings * (0.28 + 0.95 * filaments);
      float intensity = density * innerHeatBoost * pow(g, 2.65) * 1.45;

      emitCol = blackbody(localTemp) * intensity;
      opacity = clamp(density * 0.78, 0.0, 0.88);
    }

    void main() {
      vec2 uv = gl_FragCoord.xy / u_resolution.xy;
      vec2 p = (uv - 0.5) * 2.0;
      p.x *= u_resolution.x / max(u_resolution.y, 1.0);

      float camDist = 18.0;
      float elev = 1.18 + (u_mouse.y - 0.5) * 0.14;
      float azim = 0.42 + (u_mouse.x - 0.5) * 0.22;

      vec3 camPos = camDist * vec3(
        cos(elev) * sin(azim),
        sin(elev),
        cos(elev) * cos(azim)
      );

      vec3 forward = normalize(-camPos);
      vec3 right = normalize(cross(forward, vec3(0.0, 1.0, 0.0)));
      vec3 up = cross(right, forward);

      // Calibrated FOV: event horizon shadow projects cleanly to |p| = 0.36
      float fovScale = 0.4052;
      vec3 rd = normalize(forward + fovScale * (p.x * right + p.y * up));

      vec3 pos = camPos;
      vec3 vel = rd;
      vec3 L = cross(pos, vel);
      float h2 = dot(L, L);

      vec3 accumCol = vec3(0.0);
      float transmittance = 1.0;
      bool captured = false;
      float minR = 100.0;
      float photonGlow = 0.0;

      for (int i = 0; i < 64; i++) {
        float r2 = dot(pos, pos);
        float r = sqrt(r2);
        minR = min(minR, r);

        if (r < 1.03) {
          captured = true;
          break;
        }
        if (r > 24.0 && dot(pos, vel) > 0.0) {
          break;
        }

        float dt = clamp(0.115 * (r - 0.62), 0.036, 0.88);
        vec3 acc0 = -1.5 * h2 * pos / (r2 * r2 * r);

        vec3 prevPos = pos;
        pos = pos + vel * dt + 0.5 * acc0 * dt * dt;

        float r2n = dot(pos, pos);
        float rn = sqrt(r2n);
        if (rn < 1.03) {
          captured = true;
          break;
        }

        vec3 acc1 = -1.5 * h2 * pos / (r2n * r2n * rn);
        vel = vel + 0.5 * (acc0 + acc1) * dt;

        if (prevPos.y * pos.y <= 0.0) {
          float denom = prevPos.y - pos.y;
          float frac = abs(denom) > 1e-6 ? clamp(prevPos.y / denom, 0.0, 1.0) : 0.5;
          vec3 hit = mix(prevPos, pos, frac);

          vec3 emitCol;
          float hitOpacity;
          sampleAccretionDisk(hit, normalize(vel), u_time, u_progress, emitCol, hitOpacity);

          accumCol += transmittance * emitCol;
          transmittance *= (1.0 - hitOpacity * 0.72);
          if (transmittance < 0.03) break;
        }

        if (r < 2.25) {
          float shell = exp(-abs(r - 1.52) * 5.8);
          photonGlow += shell * dt * 0.18 * transmittance;
        }
      }

      if (!captured) {
        float ringFactor = exp(-max(minR - 1.50, 0.0) * 6.5);
        // Smooth seamless Doppler rim (using normalized unit vector, never discontinuous atan)
        vec2 nP = p / max(length(p), 1e-5);
        float dopplerRim = 0.80 + 0.25 * dot(nP, vec2(0.79, -0.61));
        vec3 photonRingCol = blackbody(1.22 * dopplerRim) * (ringFactor * 1.18 + photonGlow * 0.76) * dopplerRim;
        accumCol += photonRingCol * (0.45 + 0.55 * transmittance);
      }

      float edgeFade = smoothstep(0.99, 0.78, length(p));
      accumCol *= edgeFade;

      vec3 col = aces(accumCol * 1.18);

      if (captured) {
        float rimLeak = smoothstep(0.315, 0.365, length(p));
        col *= rimLeak;
      }

      float maxCh = max(col.r, max(col.g, col.b));
      float diskAlpha = clamp(max(1.0 - transmittance, maxCh), 0.0, 1.0);
      float alpha = captured ? 1.0 : clamp(max(diskAlpha * edgeFade, maxCh), 0.0, 1.0);

      gl_FragColor = vec4(col, alpha);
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
     Unified Shader Engine + Subtle Gravitational HUD Distortion Controller
     ------------------------------------------------------------------------ */
  class ShaderEngine {
    constructor() {
      this.starCanvas = document.getElementById('prism-canvas');
      this.holeCanvas = document.getElementById('eclipse-canvas');
      this.heroSection = document.getElementById('hero-section');
      this.coreEl = document.getElementById('eclipse-core');
      this.warpTurb = document.getElementById('bh-warp-turb');
      this.warpDisp = document.getElementById('bh-warp-disp');

      if (this.holeCanvas) {
        this.holeCanvas.style.inset = '-28%';
        this.holeCanvas.style.width = '156%';
        this.holeCanvas.style.height = '156%';
      }

      this.stars = new ShaderCanvas(this.starCanvas, STARFIELD_FRAGMENT_SHADER, { alpha: false });
      this.hole = new ShaderCanvas(this.holeCanvas, BLACKHOLE_FRAGMENT_SHADER, { alpha: true });

      this.mode = 'DUAL';
      this.tabVisible = !document.hidden;
      this.heroInView = true;
      this.boundsDirty = true;

      this.mouseTarget = { x: 0.5, y: 0.5 };
      this.mouseSmooth = { x: 0.5, y: 0.5 };

      this.progressTarget = 0.0;
      this.progressSmooth = 0.0;

      this.bhCenter = { x: 0.5, y: 0.55 };
      this.bhRadius = 0.16;

      this.rafId = null;
      this.startTime = performance.now();
      this.elapsedPaused = 0;
      this.lastWarpUpdate = 0;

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
      this.bhRadius = (rect.height * 0.5 * 0.36) / vh;
      this.boundsDirty = false;
    }

    bindEvents() {
      window.addEventListener('resize', () => {
        this.stars.resize();
        this.hole.resize();
        this.updateBlackHoleBounds();
        this.renderSingleFrame();
      });

      window.addEventListener(
        'scroll',
        () => {
          this.boundsDirty = true;
        },
        { passive: true }
      );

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
          { rootMargin: '300px 0px' }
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
      this.drawFrame(this.elapsedPaused * 0.001 + 2.4);
    }

    updateInfoDistortion(timeSec) {
      if (!this.coreEl) return;
      if (this.mode === 'LOW' || !this.heroInView) {
        this.coreEl.style.transform = '';
        return;
      }

      // Ultra-subtle gravitational optical tilt & breathing magnification
      const mx = (this.mouseSmooth.x - 0.5) * 2.0;
      const my = (this.mouseSmooth.y - 0.5) * 2.0;
      const rx = (-my * 2.4 + Math.sin(timeSec * 0.55) * 0.6).toFixed(2);
      const ry = (mx * 2.8 + Math.cos(timeSec * 0.48) * 0.6).toFixed(2);
      const sc = (1.0 + Math.sin(timeSec * 0.7) * 0.0045).toFixed(4);
      this.coreEl.style.transform = `perspective(820px) rotateX(${rx}deg) rotateY(${ry}deg) scale(${sc})`;

      // Gently breathe the SVG gravitational displacement map (~18fps for zero CPU overhead)
      if (timeSec - this.lastWarpUpdate > 0.055 && this.warpTurb && this.warpDisp) {
        this.lastWarpUpdate = timeSec;
        const fx = (0.0105 + Math.sin(timeSec * 0.42) * 0.0018).toFixed(4);
        const fy = (0.0135 + Math.cos(timeSec * 0.36) * 0.0018).toFixed(4);
        const amp = (1.75 + Math.sin(timeSec * 0.85) * 0.42).toFixed(2);
        this.warpTurb.setAttribute('baseFrequency', `${fx} ${fy}`);
        this.warpDisp.setAttribute('scale', amp);
      }
    }

    drawFrame(timeSec) {
      if (this.boundsDirty) {
        this.updateBlackHoleBounds();
      }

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

      this.updateInfoDistortion(timeSec);
    }
  }

  global.DevexShaderEngine = ShaderEngine;
})(window);
