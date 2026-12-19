/* ==========================================================================
   shaders.js — Relativistic 3D Black Hole & Lensed Deep-Space Starfield
   1. Deep-Space Starfield: 4-tier blackbody pinpoint stars + dark dust lanes
      + real-time Schwarzschild gravitational lensing (Einstein arcs)
   2. 3D Geodesic Black Hole: 64-step Velocity Verlet null geodesics,
      sheared Keplerian accretion disk, relativistic Doppler beaming & ACES
   Zero dependencies · WebGL1/WebGL2 compatible · Auto-expanded anti-clip stage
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
     SHADER A: PHOTOREALISTIC DEEP-SPACE STARFIELD + GRAVITATIONAL LENSING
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

    // Planckian stellar spectral classes (O/B blue -> A white -> G cream -> K/M amber)
    vec3 spectralColor(float seed) {
      if (seed < 0.14) return vec3(0.64, 0.80, 1.00);
      if (seed < 0.34) return vec3(0.84, 0.91, 1.00);
      if (seed < 0.66) return vec3(1.00, 0.98, 0.95);
      if (seed < 0.86) return vec3(1.00, 0.88, 0.70);
      return vec3(1.00, 0.70, 0.44);
    }

    // Crisp pinpoint PSF star layer (auto-stretches into smooth Einstein arcs under lensing)
    vec3 starLayer(
      vec2 uv,
      float scale,
      float density,
      float brightness,
      float minRad,
      float maxRad,
      float spikeStrength,
      float jac
    ) {
      vec2 gv = fract(uv * scale) - 0.5;
      vec2 id = floor(uv * scale);
      vec3 col = vec3(0.0);

      // Keep stars pixel-crisp and anti-aliased even under strong lensing compression
      float pixelFloor = (scale / max(u_resolution.y, 320.0)) * 0.92 * min(jac, 3.2);
      float damp = 1.0 / sqrt(max(jac, 1.0));

      for (int y = -1; y <= 1; y++) {
        for (int x = -1; x <= 1; x++) {
          vec2 offs = vec2(float(x), float(y));
          vec2 cellId = id + offs;
          float rnd = hash21(cellId);
          if (rnd > density) continue;

          vec2 jitter = (hash22(cellId) - 0.5) * 0.82;
          vec2 pos = offs + jitter - gv;
          float d = length(pos);

          float magSeed = hash21(cellId + 17.3);
          float lumWeight = pow(magSeed, 3.2);
          float radius = max(mix(minRad, maxRad, lumWeight), pixelFloor);

          // Tight Airy-like pinpoint core + delicate optical bloom
          float core = exp(-d * d / (radius * radius));
          float halo = (radius * 0.14) / (d * d + radius * radius * 2.2) * (0.18 + 0.82 * lumWeight);

          // Subtle 4-point optical diffraction spikes on the brightest foreground stars
          float spikes = 0.0;
          if (spikeStrength > 0.0 && magSeed > 0.80) {
            float sx = exp(-abs(pos.y) / (radius * 0.75)) * exp(-abs(pos.x) * 8.5);
            float sy = exp(-abs(pos.x) / (radius * 0.75)) * exp(-abs(pos.y) * 8.5);
            spikes = (sx + sy) * spikeStrength * (magSeed - 0.80) * 5.0 * damp;
          }

          float twSpeed = 1.1 + hash21(cellId + 43.1) * 2.6;
          float twinkle = 0.86 + 0.14 * sin(u_time * twSpeed + rnd * 62.83);

          vec3 tint = spectralColor(hash21(cellId + 91.7));
          float intensity = (core * 1.15 + halo * 0.42 + spikes) * twinkle * brightness * (0.30 + 1.15 * lumWeight);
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

      // Exact Schwarzschild + strong-field light deflection centered on the black hole
      vec2 d = p - bh;
      float dist = length(d);
      vec2 dir = d / max(dist, 1e-5);
      float rS = max(u_bhRadius, 0.04);
      float u = dist / rS;

      // Einstein ring sits naturally outside the photon sphere (~1.42x shadow radius)
      float einsteinR = rS * 1.42;
      float weakBend = (einsteinR * einsteinR) / max(dist, rS * 0.52);
      float strongBend = rS * 0.24 / pow(max(u - 0.90, 0.10), 1.08);
      float totalBend = weakBend + strongBend;

      // Deflected sky coordinates: naturally shears passing stars into tangential Einstein arcs
      vec2 skyP = p - dir * totalBend;

      // Subtle relativistic frame-dragging twist right outside the photon sphere
      float frameDrag = 0.16 / pow(max(u, 0.95), 2.8);
      skyP = bh + rot2(frameDrag) * (skyP - bh);

      // Radial compression Jacobian for smooth anti-aliased lensing arcs
      float jac = 1.0 + (einsteinR * einsteinR) / max(dist * dist, rS * rS * 0.7);

      // Majestic slow cosmic rotation + multi-layer parallax drift
      vec2 spaceBase = rot2(u_time * 0.0075) * skyP;

      // Faint realistic Milky Way galactic band + dark obscuring dust lanes
      vec2 mwCoord = rot2(-0.46) * (spaceBase + vec2(u_time * 0.002, 0.0) + m * 0.15);
      float bandProfile = exp(-abs(mwCoord.y + 0.04) * 3.8);
      float starCloud = fbm(mwCoord * vec2(2.6, 5.2) + vec2(1.4, -0.8));
      float fineCloud = fbm(mwCoord * vec2(6.5, 11.0) + starCloud * 1.6);
      float darkLane = smoothstep(0.36, 0.72, fbm(mwCoord * vec2(4.2, 8.8) + vec2(8.3, 2.1)));

      vec3 galacticLight = mix(
        vec3(0.022, 0.032, 0.056),
        vec3(0.072, 0.054, 0.038),
        smoothstep(0.25, 0.75, fineCloud)
      ) * bandProfile * pow(starCloud, 1.35) * (1.0 - 0.72 * darkLane) * 0.85;

      // Faint background extinction from dark dust clouds
      float dustDim = 1.0 - 0.55 * darkLane * bandProfile;

      // 4 depth-parallax star tiers (micro dust -> dense field -> medium -> hero stars)
      vec3 stars = vec3(0.0);
      stars += starLayer(spaceBase + vec2(u_time * 0.0022,  u_time * 0.0008) + m * 0.18, 72.0, 0.56, 0.45 * dustDim, 0.010, 0.026, 0.0,  jac);
      stars += starLayer(spaceBase + vec2(u_time * 0.0044, -u_time * 0.0014) + m * 0.40, 38.0, 0.44, 0.78 * dustDim, 0.012, 0.036, 0.0,  jac);
      stars += starLayer(spaceBase + vec2(u_time * 0.0072,  u_time * 0.0022) + m * 0.72, 20.0, 0.32, 1.15,           0.014, 0.046, 0.22, jac);
      stars += starLayer(spaceBase + vec2(u_time * 0.0105, -u_time * 0.0030) + m * 1.05, 10.5, 0.20, 1.55,           0.016, 0.058, 0.52, jac);

      // Physical Einstein-ring magnification brightening & faint warm gravitational scatter
      float einsteinMag = 1.0 + 1.15 * exp(-abs(u - 1.36) * 5.2);
      stars *= einsteinMag;

      vec3 col = vec3(0.0025, 0.0030, 0.0048) + galacticLight + stars;

      // Pure black event horizon occlusion
      float shadowMask = smoothstep(rS * 0.96, rS * 1.03, dist);
      col *= shadowMask;

      col = aces(col * 1.15);

      // Subtle photographic sensor grain
      float grain = (hash21(gl_FragCoord.xy + fract(u_time) * 100.0) - 0.5) * 0.012;
      col = max(col + grain, 0.0);

      gl_FragColor = vec4(col, 1.0);
    }
  `;

  /* ------------------------------------------------------------------------
     SHADER B: 3D GEODESIC RAY-MARCHED RELATIVISTIC BLACK HOLE
     Exact Schwarzschild null geodesic (acc = -1.5 * h^2 * pos / r^5)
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

    // Physical blackbody radiation approximation (T normalized 0..1.5)
    vec3 blackbody(float temp) {
      float t = clamp(temp, 0.0, 1.6);
      vec3 c0 = vec3(0.28, 0.03, 0.005); // Deep crimson ember
      vec3 c1 = vec3(0.92, 0.24, 0.03);  // Molten orange
      vec3 c2 = vec3(1.00, 0.66, 0.24);  // Radiant gold
      vec3 c3 = vec3(1.00, 0.94, 0.84);  // Incandescent white-gold
      vec3 c4 = vec3(0.92, 0.96, 1.00);  // Relativistic blue-white plasma

      vec3 col = mix(c0, c1, smoothstep(0.0, 0.35, t));
      col = mix(col, c2, smoothstep(0.30, 0.72, t));
      col = mix(col, c3, smoothstep(0.68, 1.15, t));
      col = mix(col, c4, smoothstep(1.12, 1.55, t));
      return col;
    }

    vec3 aces(vec3 x) {
      return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
    }

    // Evaluate thin relativistic MHD accretion disk emission at equatorial hit point
    void sampleAccretionDisk(
      vec3 hit,
      vec3 rayDir,
      float time,
      float prog,
      out vec3 emitCol,
      out float opacity
    ) {
      float r = length(hit.xz);

      // Inner cutoff right near ISCO (keeps central event horizon shadow pitch black)
      float innerEdge = smoothstep(2.68, 3.05, r);
      float outerEdge = smoothstep(6.35, 3.65, r);
      float radialEnv = innerEdge * outerEdge;

      if (radialEnv <= 0.001) {
        emitCol = vec3(0.0);
        opacity = 0.0;
        return;
      }

      // Differential Keplerian shear: inner orbits whip around much faster than outer rings
      float speed = 0.42 + prog * 0.22;
      float shearAngle = time * speed * pow(3.0 / max(r, 1.5), 1.35) + 2.35 * log(r);

      // Seamless rotated Cartesian sampling (zero atan branch seam!)
      vec2 p1 = rot2(shearAngle) * hit.xz;
      vec2 p2 = rot2(shearAngle * 1.48 - 0.9) * hit.xz;

      float turbA = fbm2(p1 * 1.35);
      float turbB = fbm2(p2 * 2.65 + vec2(turbA * 1.8, -turbA * 1.4));

      // Fine concentric magneto-rotational plasma rings + wispy spiral filaments
      float fineRings = 0.58 + 0.42 * sin(r * 13.5 + turbA * 5.2 - time * 0.45);
      float filaments = smoothstep(0.18, 0.88, turbB * 0.68 + turbA * 0.32);
      float innerHeatBoost = 1.0 + 1.85 * exp(-(r - 2.85) * 2.2);

      // Relativistic Doppler beaming & gravitational redshift
      vec3 orbDir = normalize(vec3(-hit.z, 0.0, hit.x));
      float beta = clamp(sqrt(0.46 / max(r - 0.9, 0.35)), 0.0, 0.52);
      float doppler = sqrt(1.0 - beta * beta) / max(1.0 - beta * dot(orbDir, -rayDir), 0.38);
      float gravRed = sqrt(clamp(1.0 - 1.0 / max(r, 1.02), 0.12, 1.0));
      float g = doppler * gravRed;

      // Temperature falls off radially and shifts with Doppler factor g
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

      // Steep cinematic camera elevation (~66 deg) + subtle interactive 3D mouse orbit
      float camDist = 18.0;
      float elev = 1.155 + (u_mouse.y - 0.5) * 0.14;
      float azim = 0.42 + (u_mouse.x - 0.5) * 0.22;

      vec3 camPos = camDist * vec3(
        cos(elev) * sin(azim),
        sin(elev),
        cos(elev) * cos(azim)
      );

      vec3 forward = normalize(-camPos);
      vec3 right = normalize(cross(forward, vec3(0.0, 1.0, 0.0)));
      vec3 up = cross(right, forward);

      // Calibrated FOV: critical shadow (b_c = 2.598) projects cleanly to |p| = 0.36
      float fovScale = 0.4052;
      vec3 rd = normalize(forward + fovScale * (p.x * right + p.y * up));

      // Conserved specific angular momentum squared for exact Schwarzschild geodesic
      vec3 pos = camPos;
      vec3 vel = rd;
      vec3 L = cross(pos, vel);
      float h2 = dot(L, L);

      vec3 accumCol = vec3(0.0);
      float transmittance = 1.0;
      bool captured = false;
      float minR = 100.0;
      float photonGlow = 0.0;

      // 64-step symplectic Velocity Verlet geodesic ray-march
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

        // Exact equatorial plane intersection (captures primary disk + secondary lensed ring!)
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

        // Subtle relativistic photon-sphere scatter as rays graze r = 1.5 r_s
        if (r < 2.25) {
          float shell = exp(-abs(r - 1.52) * 5.8);
          photonGlow += shell * dt * 0.18 * transmittance;
        }
      }

      // Razor-sharp relativistic photon ring right at the shadow boundary (n >= 1 orbits)
      if (!captured) {
        float ringFactor = exp(-max(minR - 1.50, 0.0) * 6.5);
        float dopplerRim = 0.78 + 0.28 * cos(atan(p.y, p.x) + 0.65);
        vec3 photonRingCol = blackbody(1.22 * dopplerRim) * (ringFactor * 1.15 + photonGlow * 0.75) * dopplerRim;
        accumCol += photonRingCol * (0.45 + 0.55 * transmittance);
      }

      // Soft outer edge fade so glowing plasma never touches the expanded canvas border
      float edgeFade = smoothstep(0.99, 0.78, length(p));
      accumCol *= edgeFade;

      // Filmic tone mapping
      vec3 col = aces(accumCol * 1.18);

      // Inside event horizon: pure abyssal black (100% opaque to block background stars)
      if (captured) {
        // Keep the shadow pure black so centered UI typography has maximum contrast
        float rimLeak = smoothstep(0.31, 0.365, length(p));
        col *= rimLeak;
      }

      // Valid premultiplied alpha: opaque inside shadow, glowing translucent plasma outside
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
     Unified Shader Engine Controller
     ------------------------------------------------------------------------ */
  class ShaderEngine {
    constructor() {
      this.starCanvas = document.getElementById('prism-canvas');
      this.holeCanvas = document.getElementById('eclipse-canvas');
      this.heroSection = document.getElementById('hero-section');

      // Expand black hole canvas beyond its layout box so accretion disk never clips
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
      // Exact match to calibrated shadowNDC = 0.36 inside BLACKHOLE_FRAGMENT_SHADER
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
    }
  }

  global.DevexShaderEngine = ShaderEngine;
})(window);
