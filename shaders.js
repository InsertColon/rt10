/* ==========================================================================
   shaders.js — Monochrome Vertical Relativistic Black Hole + Lensed Starfield
   1. Deep-Space Starfield: 4-tier stars + Schwarzschild Einstein-ring arcs
   2. 72-Step 3D Geodesic Black Hole: Tilted near-vertical edge-on Gargantua
      geometry, fine concentric silver streamlines, smoky foreground dust
      band, blazing photon-ring cusps, and monochrome silver-halide grading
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
     SHADER A: DEEP-SPACE STARFIELD WITH SCHWARZSCHILD GRAVITATIONAL LENSING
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

    // Subtle cool silver-white stellar spectrum (harmonizes with monochrome black hole)
    vec3 spectralColor(float seed) {
      if (seed < 0.22) return vec3(0.82, 0.89, 1.00);
      if (seed < 0.65) return vec3(0.96, 0.97, 1.00);
      if (seed < 0.88) return vec3(1.00, 0.97, 0.92);
      return vec3(0.92, 0.88, 0.84);
    }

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
          float halo = (radius * 0.13) / (d * d + radius * radius * 2.1) * (0.20 + 0.80 * lumWeight);

          float spikes = 0.0;
          if (spikeStrength > 0.0 && magSeed > 0.82 && lensingFactor < 0.35) {
            float sx = exp(-abs(pos.y) / (radius * 0.72)) * exp(-abs(pos.x) * 8.5);
            float sy = exp(-abs(pos.x) / (radius * 0.72)) * exp(-abs(pos.y) * 8.5);
            spikes = (sx + sy) * spikeStrength * (magSeed - 0.82) * 5.0 * (1.0 - lensingFactor * 2.5);
          }

          float twSpeed = 1.1 + hash21(cellId + 43.1) * 2.6;
          float twinkle = 0.86 + 0.14 * sin(u_time * twSpeed + rnd * 62.83);

          vec3 tint = spectralColor(hash21(cellId + 91.7));
          float intensity = (core * 1.15 + halo * 0.40 + spikes) * twinkle * brightness * (0.30 + 1.15 * lumWeight);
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
      vec2 m = (u_mouse - 0.5) * 0.03;

      // Exact Schwarzschild gravitational lens deflection around the live black hole
      vec2 d = p - bh;
      float dist = length(d);
      vec2 dir = d / max(dist, 1e-5);
      float rS = max(u_bhRadius, 0.04);
      float u = dist / rS;

      float rE = rS * 1.56;
      float invU2 = (rE * rE) / max(dist * dist, rS * rS * 0.85);
      float strongPull = rS * 0.18 * log(1.0 + 1.15 / max(u - 0.92, 0.05));
      vec2 beta = d * (1.0 - invU2) - dir * strongPull;

      float dragAngle = 0.30 / pow(max(u, 0.94), 2.35);
      beta = rot2(dragAngle) * beta;

      vec2 skyP = bh + beta;
      float lensZone = clamp(exp(-abs(dist - rE) / (rS * 0.65)) + exp(-max(u - 1.0, 0.0) * 2.2), 0.0, 1.0);

      vec2 spaceBase = rot2(u_time * 0.0075) * skyP;

      // Subtle monochrome deep-space dust veil
      vec2 mwCoord = rot2(-0.52) * (spaceBase + vec2(u_time * 0.0025, 0.0) + m * 0.14);
      float bandProfile = exp(-abs(mwCoord.y + 0.04) * 3.8);
      float starCloud = fbm(mwCoord * vec2(2.6, 5.2) + vec2(1.4, -0.8));
      float darkLane = smoothstep(0.36, 0.72, fbm(mwCoord * vec2(4.2, 8.8) + vec2(8.3, 2.1)));
      vec3 galacticLight = vec3(0.036, 0.040, 0.048) * bandProfile * pow(starCloud, 1.4) * (1.0 - 0.72 * darkLane) * 0.65;
      float dustDim = 1.0 - 0.48 * darkLane * bandProfile;

      // 4 parallax star tiers drifting smoothly through the gravity well
      vec3 stars = vec3(0.0);
      stars += starLayer(spaceBase + vec2(u_time * 0.0042,  u_time * 0.0012) + m * 0.18, 70.0, 0.54, 0.44 * dustDim, 0.010, 0.026, 0.0,  lensZone);
      stars += starLayer(spaceBase + vec2(u_time * 0.0080, -u_time * 0.0020) + m * 0.40, 38.0, 0.44, 0.78 * dustDim, 0.013, 0.038, 0.0,  lensZone);
      stars += starLayer(spaceBase + vec2(u_time * 0.0128,  u_time * 0.0032) + m * 0.70, 20.0, 0.32, 1.15,           0.015, 0.048, 0.20, lensZone);
      stars += starLayer(spaceBase + vec2(u_time * 0.0185, -u_time * 0.0042) + m * 1.02, 11.0, 0.20, 1.48,           0.018, 0.060, 0.42, lensZone);

      // Physical Einstein-ring magnification brightening
      float einsteinMag = 1.0 + 1.30 * exp(-abs(dist - rE) / (rS * 0.34));
      stars *= einsteinMag;

      // Soft cool silver scatter near the photon sphere
      float gravHaze = exp(-max(u - 1.0, 0.0) * 3.0) * 0.045;
      vec3 col = vec3(0.004, 0.0045, 0.0055) + galacticLight + stars + vec3(0.85, 0.88, 0.94) * gravHaze;

      float shadowMask = smoothstep(rS * 0.96, rS * 1.03, dist);
      col *= shadowMask;

      col = aces(col * 1.15);

      float grain = (hash21(gl_FragCoord.xy + fract(u_time) * 100.0) - 0.5) * 0.015;
      col = max(col + grain, 0.0);

      gl_FragColor = vec4(col, 1.0);
    }
  `;

  /* ------------------------------------------------------------------------
     SHADER B: MONOCHROME VERTICAL EDGE-ON 3D GEODESIC BLACK HOLE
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
        p = m * p * 2.06 + vec2(2.3, 1.7);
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

    // Evaluate silky striated monochrome accretion disk plasma at equatorial hit
    void sampleAccretionDisk(
      vec3 hit,
      vec3 rayDir,
      float time,
      float prog,
      bool isFrontPass,
      float screenR,
      out float emitLum,
      out float opacity
    ) {
      float r = length(hit.xz);

      // Inner boundary hugs close to ISCO for bright flares; outer tails stretch far vertically
      float innerEdge = smoothstep(1.92, 2.52, r);
      float outerEdge = smoothstep(11.6, 3.85, r);
      float radialEnv = innerEdge * outerEdge;

      if (radialEnv <= 0.001) {
        emitLum = 0.0;
        opacity = 0.0;
        return;
      }

      // Differential Keplerian shear — inner streamlines orbit smoothly faster
      float speed = 0.34 + prog * 0.16;
      float shearAngle = time * speed * pow(3.0 / max(r, 1.4), 1.28) + 2.65 * log(r);

      vec2 p1 = rot2(shearAngle) * hit.xz;
      vec2 p2 = rot2(shearAngle * 1.42 - 1.1) * hit.xz;

      float turbA = fbm2(p1 * 1.25);
      float turbB = fbm2(p2 * 2.85 + vec2(turbA * 1.9, -turbA * 1.5));

      // Fine brushed concentric orbital rings (signature silky streaking of the reference)
      float fineRingsA = 0.55 + 0.45 * sin(r * 24.0 + turbA * 4.2 - time * 0.55);
      float fineRingsB = 0.65 + 0.35 * sin(r * 52.0 - turbB * 3.4 + time * 0.35);
      float rings = fineRingsA * fineRingsB;

      float filaments = smoothstep(0.14, 0.88, turbB * 0.65 + turbA * 0.35);

      // Bright inner core falloff
      float radialLum = pow(2.8 / max(r, 2.0), 1.45) * (0.75 + 1.35 * exp(-(r - 2.35) * 1.35));

      // Relativistic Doppler beaming (bottom tail + lower-right arch burn brighter, upper tail tapers softly)
      vec3 orbDir = normalize(vec3(-hit.z, 0.0, hit.x));
      float beta = clamp(sqrt(0.30 / max(r - 0.82, 0.42)), 0.0, 0.36);
      float doppler = sqrt(1.0 - beta * beta) / max(1.0 - beta * dot(orbDir, -rayDir), 0.48);
      float gravRed = sqrt(clamp(1.0 - 0.92 / max(r, 1.02), 0.22, 1.0));
      float g = doppler * gravRed;

      // Subtle dark fibrous dust lanes inside the foreground equatorial band
      if (isFrontPass) {
        float dustNoise = fbm2(p1 * 3.1 + vec2(turbB * 2.2, 4.7));
        float darkDust = smoothstep(0.28, 0.72, dustNoise);

        // Keep center of shadow smoky & readable for Liquid Glass typography, flaring bright outside
        float coreQuiet = mix(0.32, 1.0, smoothstep(0.16, 0.275, screenR));

        // Emphasize fibrous mid-band streaks with dark silhouetted veins
        float bandDensity = radialEnv * (0.35 + 0.65 * rings) * (0.28 + 0.92 * filaments);
        emitLum = bandDensity * radialLum * pow(g, 1.55) * (1.0 - 0.64 * darkDust) * coreQuiet * 1.42;
        opacity = clamp(bandDensity * (0.58 + 0.38 * darkDust), 0.0, 0.92);
      } else {
        // Back-side gravitationally lensed sweeping arches (bright silky silver-white rings)
        float archDensity = radialEnv * (0.32 + 0.92 * rings) * (0.35 + 0.85 * filaments);
        emitLum = archDensity * radialLum * pow(g, 1.65) * 1.95;
        opacity = clamp(archDensity * 0.72, 0.0, 0.86);
      }
    }

    void main() {
      vec2 uv = gl_FragCoord.xy / u_resolution.xy;
      float aspect = u_resolution.x / max(u_resolution.y, 1.0);
      vec2 p = (uv - 0.5) * 2.0;
      p.x *= aspect;

      float screenR = length(p);

      // Rotate +81.5 deg: horizontal Gargantua disk becomes near-vertical
      // (top tilts slightly left, thick bright lensed arch sweeps on the RIGHT,
      // thinner concentric arch on the LEFT, foreground band slightly left of center)
      vec2 pBH = rot2(1.4224) * p;

      // Nearly edge-on camera slightly above equatorial plane + subtle mouse 3D sway
      float camDist = 18.0;
      float elev = 0.205 + (u_mouse.x - 0.5) * 0.07;
      float azim = (u_mouse.y - 0.5) * 0.14;

      vec3 camPos = camDist * vec3(
        cos(elev) * sin(azim),
        sin(elev),
        cos(elev) * cos(azim)
      );

      vec3 forward = normalize(-camPos);
      vec3 right = normalize(cross(forward, vec3(0.0, 1.0, 0.0)));
      vec3 up = cross(right, forward);

      // Calibrated FOV for 200% x 260% canvas: shadow projects cleanly to |p| = 0.2308
      float fovScale = 0.6320;
      vec3 rd = normalize(forward + fovScale * (pBH.x * right + pBH.y * up));

      vec3 pos = camPos;
      vec3 vel = rd;
      vec3 L = cross(pos, vel);
      float h2 = dot(L, L);

      float accumLum = 0.0;
      float transmittance = 1.0;
      bool captured = false;
      float minR = 100.0;
      float coronaGlow = 0.0;

      // 72-step symplectic Velocity Verlet null-geodesic integration
      for (int i = 0; i < 72; i++) {
        float r2 = dot(pos, pos);
        float r = sqrt(r2);
        minR = min(minR, r);

        if (r < 1.02) {
          captured = true;
          break;
        }
        if (r > 26.0 && dot(pos, vel) > 0.0) {
          break;
        }

        float dt = clamp(0.105 * (r - 0.64), 0.032, 0.74);
        vec3 acc0 = -1.5 * h2 * pos / (r2 * r2 * r);

        vec3 prevPos = pos;
        pos = pos + vel * dt + 0.5 * acc0 * dt * dt;

        float r2n = dot(pos, pos);
        float rn = sqrt(r2n);
        if (rn < 1.02) {
          captured = true;
          break;
        }

        vec3 acc1 = -1.5 * h2 * pos / (r2n * r2n * rn);
        vel = vel + 0.5 * (acc0 + acc1) * dt;

        // Exact equatorial plane intersection (front dust band + primary & secondary lensed arches)
        if (prevPos.y * pos.y <= 0.0) {
          float denom = prevPos.y - pos.y;
          float frac = abs(denom) > 1e-6 ? clamp(prevPos.y / denom, 0.0, 1.0) : 0.5;
          vec3 hit = mix(prevPos, pos, frac);

          bool isFrontPass = dot(hit, camPos) > 0.0;
          float emitLum;
          float hitOpacity;
          sampleAccretionDisk(hit, normalize(vel), u_time, u_progress, isFrontPass, screenR, emitLum, hitOpacity);

          accumLum += transmittance * emitLum;
          transmittance *= (1.0 - hitOpacity * 0.78);
          if (transmittance < 0.025) break;
        }

        // Soft volumetric plasma mist near equatorial plane & photon sphere
        float planeDist = abs(pos.y);
        if (planeDist < 1.35 && r > 1.75 && r < 10.5) {
          float mist = exp(-planeDist * 3.1) * exp(-(r - 2.1) * 0.36) * smoothstep(1.75, 2.35, r);
          float mistQuiet = (dot(pos, camPos) > 0.0) ? mix(0.20, 1.0, smoothstep(0.16, 0.28, screenR)) : 1.0;
          coronaGlow += mist * dt * 0.085 * transmittance * mistQuiet;
        }
      }

      // Razor-sharp incandescent white photon ring hugging the black sphere edge
      if (!captured) {
        float tightRing = exp(-max(minR - 1.50, 0.0) * 11.5);
        float softHalo  = exp(-max(minR - 1.50, 0.0) * 3.6);
        // Stronger photon rim on the right & top/bottom cusps, fine silver thread on the left
        vec2 nP = p / max(screenR, 1e-5);
        float rimAsym = 0.55 + 0.50 * smoothstep(-0.6, 0.85, nP.x);
        float photonRing = (tightRing * 1.85 + softHalo * 0.34) * rimAsym;
        accumLum += photonRing * (0.42 + 0.58 * transmittance);
      }

      // Soft outer volumetric glow (gives that bright photographic bloom around the flaring cusps)
      accumLum += coronaGlow * 1.15;

      // Rectangular soft fade so long vertical tails never hit a visible canvas seam
      float edgeX = smoothstep(0.0, 0.14, uv.x) * smoothstep(1.0, 0.86, uv.x);
      float edgeY = smoothstep(0.0, 0.12, uv.y) * smoothstep(1.0, 0.88, uv.y);
      float edgeFade = edgeX * edgeY;

      accumLum *= edgeFade;

      // Stark monochrome silver-halide film grading + ACES contrast curve
      vec3 silverTint = mix(vec3(0.92, 0.94, 0.97), vec3(1.00, 1.00, 1.00), smoothstep(0.2, 1.4, accumLum));
      vec3 col = aces(silverTint * accumLum * 1.24);

      // Tactile fine photographic film grain across glowing regions
      float grain = (hash21(gl_FragCoord.xy + fract(u_time) * 100.0) - 0.5) * 0.032;
      col = max(col + grain * smoothstep(0.01, 0.25, accumLum), 0.0);

      // Valid premultiplied alpha: 100% opaque across event horizon shadow, luminous mist outside
      float maxCh = max(col.r, max(col.g, col.b));
      float diskAlpha = clamp(max(1.0 - transmittance, maxCh), 0.0, 1.0);
      float alpha = captured ? 1.0 : clamp(max(diskAlpha * edgeFade, maxCh), 0.0, 1.0);

      // Ensure RGB stays strictly <= alpha for clean premultiplied compositing
      col = min(col, vec3(alpha));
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
      this.maxDpr = options.maxDpr || 1.5;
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
      const dpr = Math.min(window.devicePixelRatio || 1, this.maxDpr);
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

      // Expand black hole canvas vertically so dramatic top/bottom plumes never clip,
      // and sit cleanly behind hero controls/KPI strip while staying above the starfield
      if (this.holeCanvas) {
        this.holeCanvas.style.inset = 'auto';
        this.holeCanvas.style.left = '-50%';
        this.holeCanvas.style.top = '-80%';
        this.holeCanvas.style.right = 'auto';
        this.holeCanvas.style.bottom = 'auto';
        this.holeCanvas.style.width = '200%';
        this.holeCanvas.style.height = '260%';
        this.holeCanvas.style.zIndex = '-1';
      }

      this.stars = new ShaderCanvas(this.starCanvas, STARFIELD_FRAGMENT_SHADER, { alpha: false, maxDpr: 1.5 });
      this.hole = new ShaderCanvas(this.holeCanvas, BLACKHOLE_FRAGMENT_SHADER, { alpha: true, maxDpr: 1.25 });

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
      // Exact pixel match to calibrated shadow radius p_shadow = 0.2308 in BLACKHOLE_FRAGMENT_SHADER
      this.bhRadius = (rect.height * 0.5 * 0.2308) / vh;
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
          { rootMargin: '400px 0px' }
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

      const mx = (this.mouseSmooth.x - 0.5) * 2.0;
      const my = (this.mouseSmooth.y - 0.5) * 2.0;
      const rx = (-my * 2.2 + Math.sin(timeSec * 0.55) * 0.55).toFixed(2);
      const ry = (mx * 2.6 + Math.cos(timeSec * 0.48) * 0.55).toFixed(2);
      const sc = (1.0 + Math.sin(timeSec * 0.7) * 0.004).toFixed(4);
      this.coreEl.style.transform = `perspective(820px) rotateX(${rx}deg) rotateY(${ry}deg) scale(${sc})`;

      if (timeSec - this.lastWarpUpdate > 0.055 && this.warpTurb && this.warpDisp) {
        this.lastWarpUpdate = timeSec;
        const fx = (0.0105 + Math.sin(timeSec * 0.42) * 0.0018).toFixed(4);
        const fy = (0.0135 + Math.cos(timeSec * 0.36) * 0.0018).toFixed(4);
        const amp = (1.65 + Math.sin(timeSec * 0.85) * 0.40).toFixed(2);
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
