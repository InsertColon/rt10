/* ==========================================================================
   app.js — Roblox Developer Goal & Portfolio Analytics Dashboard
   Live 60s auto-polling · Quick-Add by Place/Universe ID · localStorage sync
   ========================================================================== */

(function () {
  'use strict';

  const STORAGE_KEY = 'devex_portfolio_state_v1';
  const API_CACHE_KEY = 'devex_roblox_api_cache_v1';
  const CACHE_TTL_MS = 15 * 60 * 1000;
  const LIVE_POLL_SECONDS = 60;

  const FALLBACK_DATA = {
    config: {
      userId: 'YOUR_ROBLOX_USER_ID',
      proxyBaseUrl: '',
      shaderMode: 'DUAL',
      visualVersion: 2,
      displayUnit: 'USD',
      goal: {
        title: 'ROAD TO $10,000',
        targetAmount: 10000,
        currencySymbol: '$',
        deadline: '2027-06-30',
        devexRate: 0.0038,
        useManualOverride: false,
        manualEarningsUsd: 0
      }
    },
    games: [
      {
        id: 'game-liminal-09',
        universeId: '5491827361',
        rootPlaceId: '15829104721',
        name: 'SECTOR 09 // LIMINAL HORROR',
        genre: 'Psychological Horror',
        status: 'Live',
        description:
          'First-person found-footage survival inside procedurally lit fluorescent corridors. Custom volumetric atmosphere and cooperative anomaly puzzles.',
        thumbnailUrl: '',
        created: '2025-11-14',
        updated: '2026-12-10',
        playing: 412,
        visits: 1842500,
        favorites: 64210,
        upVotes: 19840,
        downVotes: 1620,
        maxPlayers: 8,
        earnedRobux: 895000,
        monthlyRevenueUsd: 920,
        notes: 'D1 Retention: 18.4% | D7: 6.2%\nAvg Session Length: 19.5 min\nTop Gamepass: VHS Camcorder Night-Vision (149 R$)\nNext Update: Floor 3 generator boss + badge skins.',
        history: [
          { month: '2026-07', revenueUsd: 210, visits: 145000 },
          { month: '2026-08', revenueUsd: 380, visits: 260000 },
          { month: '2026-09', revenueUsd: 540, visits: 310000 },
          { month: '2026-10', revenueUsd: 790, visits: 430000 },
          { month: '2026-11', revenueUsd: 860, visits: 355000 },
          { month: '2026-12', revenueUsd: 920, visits: 342500 }
        ]
      },
      {
        id: 'game-neon-drift',
        universeId: '4910283745',
        rootPlaceId: '14209381726',
        name: 'APEX DRIFT // TOKYO UNDERGROUND',
        genre: 'Racing',
        status: 'Live',
        description:
          'Arcade-sim midnight highway racing with custom chassis physics, decal workshop, and seasonal ranked tandem battles.',
        thumbnailUrl: '',
        created: '2025-05-03',
        updated: '2026-12-04',
        playing: 238,
        visits: 2410000,
        favorites: 81400,
        upVotes: 24500,
        downVotes: 2980,
        maxPlayers: 16,
        earnedRobux: 642000,
        monthlyRevenueUsd: 615,
        notes: 'D1 Retention: 14.1% | D7: 4.8%\nAvg Session Length: 15.2 min\nStrong ARPPU from Turbo Crate bundles.\nTODO: Optimize tire smoke particles on mobile.',
        history: [
          { month: '2026-07', revenueUsd: 490, visits: 380000 },
          { month: '2026-08', revenueUsd: 520, visits: 410000 },
          { month: '2026-09', revenueUsd: 470, visits: 365000 },
          { month: '2026-10', revenueUsd: 545, visits: 405000 },
          { month: '2026-11', revenueUsd: 590, visits: 420000 },
          { month: '2026-12', revenueUsd: 615, visits: 430000 }
        ]
      },
      {
        id: 'game-orbital-forge',
        universeId: '6182930471',
        rootPlaceId: '16902384712',
        name: 'ORBITAL FORGE TYCOON',
        genre: 'Tycoon / Sci-Fi',
        status: 'Live',
        description:
          'Build an automated asteroid refinery in low orbit. Upgrade laser drills, dispatch cargo shuttles, and unlock prestige reactors.',
        thumbnailUrl: '',
        created: '2026-02-19',
        updated: '2026-11-28',
        playing: 94,
        visits: 695000,
        favorites: 22900,
        upVotes: 6410,
        downVotes: 910,
        maxPlayers: 10,
        earnedRobux: 248000,
        monthlyRevenueUsd: 240,
        notes: 'D1 Retention: 12.8% | Avg Session: 24.1 min\n2x Cash & Auto-Collect passes drive 71% of Robux revenue.',
        history: [
          { month: '2026-07', revenueUsd: 110, visits: 85000 },
          { month: '2026-08', revenueUsd: 155, visits: 115000 },
          { month: '2026-09', revenueUsd: 190, visits: 130000 },
          { month: '2026-10', revenueUsd: 225, visits: 145000 },
          { month: '2026-11', revenueUsd: 215, visits: 110000 },
          { month: '2026-12', revenueUsd: 240, visits: 110000 }
        ]
      },
      {
        id: 'game-blackbox-proto',
        universeId: '',
        rootPlaceId: '',
        name: 'PROJECT: BLACKBOX (QA BUILD)',
        genre: 'Tactical Extraction',
        status: 'In Development',
        description:
          'Unreleased hard-surface tactical extraction shooter with diegetic HUD, custom PBR lighting, and 4-player squad contracts.',
        thumbnailUrl: '',
        created: '2026-09-12',
        updated: '2026-12-18',
        playing: 6,
        visits: 4820,
        favorites: 1340,
        upVotes: 420,
        downVotes: 18,
        maxPlayers: 12,
        earnedRobux: 18500,
        monthlyRevenueUsd: 70,
        notes: 'Closed Alpha Early Access pass (250 R$).\nPre-launch checklist: Finish weapon recoil curves, add sponsor creatives, set up 50k R$ launch ad test.',
        history: [
          { month: '2026-10', revenueUsd: 18, visits: 920 },
          { month: '2026-11', revenueUsd: 42, visits: 1650 },
          { month: '2026-12', revenueUsd: 70, visits: 2250 }
        ]
      }
    ]
  };

  /* ------------------------------------------------------------------------
     Application State
     ------------------------------------------------------------------------ */
  let state = null;
  let repoDefaults = null;
  let shaderEngine = null;
  let activeGameId = null;
  let isDrawerEditing = false;
  let lastFetchedMeta = null;

  const motion = window.DevexMotion;
  const $ = (id) => document.getElementById(id);

  let pollCountdown = LIVE_POLL_SECONDS;
  let pollTimerId = null;

  const filters = {
    search: '',
    status: 'ALL',
    sort: 'revenue'
  };

  /* ------------------------------------------------------------------------
     Utility Formatters & Procedural Cover Art
     ------------------------------------------------------------------------ */
  function deepClone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function formatCompact(num) {
    const n = Number(num) || 0;
    if (n >= 1_000_000_000) return (n / 1_000_000_000).toFixed(2) + 'B';
    if (n >= 1_000_000) return (n / 1_000_000).toFixed(2) + 'M';
    if (n >= 1_000) return (n / 1_000).toFixed(1) + 'K';
    return Math.round(n).toLocaleString();
  }

  function formatMoney(amount, symbol = '$', decimals = 0) {
    const val = Number(amount) || 0;
    return (
      symbol +
      val.toLocaleString(undefined, {
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals
      })
    );
  }

  function formatRobux(robux) {
    const r = Math.round(Number(robux) || 0);
    return r.toLocaleString() + ' R$';
  }

  function getLikeRatio(game) {
    const up = Number(game.upVotes) || 0;
    const down = Number(game.downVotes) || 0;
    const total = up + down;
    if (total === 0) return 0;
    return (up / total) * 100;
  }

  function getGameUsd(game) {
    const rate = Number(state.config.goal.devexRate) || 0.0038;
    return (Number(game.earnedRobux) || 0) * rate;
  }

  function getTotalEarningsUsd() {
    const goal = state.config.goal;
    if (goal.useManualOverride) {
      return Number(goal.manualEarningsUsd) || 0;
    }
    return state.games.reduce((sum, g) => sum + getGameUsd(g), 0);
  }

  function getTotalEarnedRobux() {
    const rate = Number(state.config.goal.devexRate) || 0.0038;
    if (state.config.goal.useManualOverride) {
      return rate > 0 ? Math.round((Number(state.config.goal.manualEarningsUsd) || 0) / rate) : 0;
    }
    return state.games.reduce((sum, g) => sum + (Number(g.earnedRobux) || 0), 0);
  }

  function buildProceduralThumb(game) {
    let hash = 0;
    const seed = String(game.name || game.id || 'roblox');
    for (let i = 0; i < seed.length; i++) {
      hash = (hash * 31 + seed.charCodeAt(i)) % 360;
    }
    const isDev = game.status === 'In Development';
    const c1 = isDev ? '#9a9a9a' : '#ffffff';
    const c2 = hash % 2 === 0 ? '#6a6a6a' : '#b4b4b4';
    const safeTitle = (game.name || 'UNTITLED')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .slice(0, 26);

    const svg = `
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 360">
        <defs>
          <radialGradient id="g1" cx="${25 + (hash % 50)}%" cy="35%" r="65%">
            <stop offset="0%" stop-color="${c1}" stop-opacity="0.42"/>
            <stop offset="100%" stop-color="#050505" stop-opacity="0"/>
          </radialGradient>
          <radialGradient id="g2" cx="${75 - (hash % 40)}%" cy="72%" r="60%">
            <stop offset="0%" stop-color="${c2}" stop-opacity="0.38"/>
            <stop offset="100%" stop-color="#050505" stop-opacity="0"/>
          </radialGradient>
          <pattern id="grid" width="24" height="24" patternUnits="userSpaceOnUse">
            <path d="M 24 0 L 0 0 0 24" fill="none" stroke="rgba(255,255,255,0.06)" stroke-width="1"/>
          </pattern>
        </defs>
        <rect width="640" height="360" fill="#060606"/>
        <rect width="640" height="360" fill="url(#grid)"/>
        <rect width="640" height="360" fill="url(#g1)"/>
        <rect width="640" height="360" fill="url(#g2)"/>
        <circle cx="320" cy="180" r="88" fill="none" stroke="${c1}" stroke-opacity="0.55" stroke-width="1.5" stroke-dasharray="6 4"/>
        <circle cx="320" cy="180" r="64" fill="#050505" fill-opacity="0.72" stroke="rgba(255,255,255,0.12)"/>
        <text x="320" y="185" fill="#ffffff" font-family="monospace" font-size="18" font-weight="700" text-anchor="middle" letter-spacing="2">${safeTitle}</text>
      </svg>`;
    return 'data:image/svg+xml;charset=UTF-8,' + encodeURIComponent(svg);
  }

  function showToast(message, type = 'info') {
    const container = document.getElementById('toast-container');
    const el = document.createElement('div');
    el.className = 'toast' + (type === 'warn' ? ' warn' : '');
    el.textContent = message;
    container.appendChild(el);
    setTimeout(() => {
      el.classList.add('leaving');
      setTimeout(() => el.remove(), 320);
    }, 3400);
  }

  /* ------------------------------------------------------------------------
     Storage & Initial Load
     ------------------------------------------------------------------------ */
  async function loadInitialState() {
    try {
      const res = await fetch('./games.json', { cache: 'no-store' });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      repoDefaults = await res.json();
    } catch (_) {
      repoDefaults = deepClone(FALLBACK_DATA);
    }

    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.config && Array.isArray(parsed.games)) {
          // one-time switch so returning visitors see the rebuilt black hole
          if (!parsed.config.visualVersion) {
            parsed.config.shaderMode = 'DUAL';
            parsed.config.visualVersion = 2;
          }
          state = mergeDefaults(parsed, repoDefaults);
          return;
        }
      }
    } catch (err) {
      console.warn('localStorage parse failed, using defaults:', err);
    }

    state = deepClone(repoDefaults);
  }

  function mergeDefaults(saved, defaults) {
    return {
      config: {
        ...defaults.config,
        ...saved.config,
        goal: {
          ...defaults.config.goal,
          ...(saved.config.goal || {})
        }
      },
      games: saved.games
    };
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (err) {
      showToast('STORAGE QUOTA EXCEEDED — EXPORT JSON BACKUP', 'warn');
    }
  }

  /* ------------------------------------------------------------------------
     Roblox Live API Sync via CORS Proxy + 60s Live Auto-Polling
     ------------------------------------------------------------------------ */
  function buildProxyUrl(proxyBase, domainType, path) {
    const base = (proxyBase || '').trim().replace(/\/+$/, '');
    if (!base) return null;

    if (base.includes('roproxy.com')) {
      const hostMap = {
        games: 'https://games.roproxy.com',
        thumbnails: 'https://thumbnails.roproxy.com',
        apis: 'https://apis.roproxy.com'
      };
      return (hostMap[domainType] || hostMap.games) + path;
    }

    return `${base}/${domainType}${path}`;
  }

  async function fetchJsonSafe(url) {
    const res = await fetch(url);
    if (res.status === 429) {
      const err = new Error('RATE_LIMITED');
      err.code = 429;
      throw err;
    }
    if (!res.ok) {
      throw new Error('HTTP ' + res.status);
    }
    return res.json();
  }

  async function syncLiveRobloxStats(force = false, quiet = false) {
    const userId = (state.config.userId || '').trim();
    const proxyBase = (state.config.proxyBaseUrl || '').trim();
    const statusLabel = document.getElementById('sync-status-label');

    if (!proxyBase) {
      statusLabel.textContent = 'LOCAL PORTFOLIO (PROXY OFF)';
      if (force && !quiet) {
        showToast('CONFIGURE A CORS PROXY IN SETTINGS FOR LIVE ROBLOX SYNC', 'warn');
      }
      return;
    }

    if (!force) {
      try {
        const cached = JSON.parse(localStorage.getItem(API_CACHE_KEY) || 'null');
        if (cached && Date.now() - cached.timestamp < CACHE_TTL_MS && cached.userId === userId) {
          applyLivePayload(cached.payload);
          statusLabel.textContent = 'LIVE SYNCED (CACHED)';
          return;
        }
      } catch (_) {}
    }

    statusLabel.textContent = 'SYNCING ROBLOX API...';

    try {
      const existingUniverseIds = state.games
        .map((g) => String(g.universeId || '').trim())
        .filter((id) => /^\d+$/.test(id));

      let discoveredGames = [];
      if (/^\d+$/.test(userId)) {
        const listUrl = buildProxyUrl(
          proxyBase,
          'games',
          `/v2/users/${userId}/games?accessFilter=Public&limit=50`
        );
        const listData = await fetchJsonSafe(listUrl);
        discoveredGames = Array.isArray(listData.data) ? listData.data : [];
      }

      const allUniverseIds = Array.from(
        new Set([
          ...existingUniverseIds,
          ...discoveredGames.map((g) => String(g.id))
        ])
      ).slice(0, 50);

      if (allUniverseIds.length === 0) {
        statusLabel.textContent = 'NO PUBLIC UNIVERSE IDS';
        if (force && !quiet) showToast('ADD A NUMERIC ROBLOX USER ID OR UNIVERSE ID FIRST', 'warn');
        return;
      }

      const idsParam = allUniverseIds.join(',');

      const [statsRes, votesRes, iconsRes, thumbsRes] = await Promise.all([
        fetchJsonSafe(buildProxyUrl(proxyBase, 'games', `/v1/games?universeIds=${idsParam}`)),
        fetchJsonSafe(buildProxyUrl(proxyBase, 'games', `/v1/games/votes?universeIds=${idsParam}`)),
        fetchJsonSafe(
          buildProxyUrl(
            proxyBase,
            'thumbnails',
            `/v1/games/icons?universeIds=${idsParam}&returnPolicy=PlaceHolder&size=512x512&format=Png&isCircular=false`
          )
        ),
        fetchJsonSafe(
          buildProxyUrl(
            proxyBase,
            'thumbnails',
            `/v1/games/multiget/thumbnails?universeIds=${idsParam}&countPerUniverse=5&defaults=true&size=768x432&format=Png&isCircular=false`
          )
        )
      ]);

      const payload = {
        stats: statsRes.data || [],
        votes: votesRes.data || [],
        icons: iconsRes.data || [],
        thumbs: thumbsRes.data || []
      };

      localStorage.setItem(
        API_CACHE_KEY,
        JSON.stringify({ timestamp: Date.now(), userId, payload })
      );

      applyLivePayload(payload);
      saveState();
      renderAll();

      if (activeGameId && !isDrawerEditing) {
        const active = state.games.find((g) => g.id === activeGameId);
        if (active) renderDrawerContent(active);
      }

      pollCountdown = LIVE_POLL_SECONDS;
      statusLabel.textContent =
        'LIVE SYNCED // ' +
        new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) +
        ` · NEXT ${pollCountdown}S`;

      if (force && !quiet) {
        showToast(`SYNCED ${payload.stats.length} ROBLOX GAMES`);
      }
    } catch (err) {
      if (err && err.code === 429) {
        statusLabel.textContent = 'RATE LIMITED (429) — FALLBACK';
        if (!quiet) showToast('ROBLOX API RATE LIMITED (HTTP 429) — USING CACHED/LOCAL DATA', 'warn');
      } else {
        statusLabel.textContent = 'OFFLINE FALLBACK';
        if (force && !quiet) {
          showToast('LIVE PROXY UNREACHABLE — FALLING BACK TO LOCAL DATA', 'warn');
        }
      }
    }
  }

  function applyLivePayload(payload) {
    const votesMap = new Map((payload.votes || []).map((v) => [String(v.id), v]));
    const iconMap = new Map((payload.icons || []).map((i) => [String(i.targetId), i.imageUrl]));
    const thumbMap = new Map(
      (payload.thumbs || []).map((t) => [
        String(t.universeId),
        t.thumbnails && t.thumbnails[0] ? t.thumbnails[0].imageUrl : ''
      ])
    );

    (payload.stats || []).forEach((apiGame) => {
      const uid = String(apiGame.id);
      const vote = votesMap.get(uid) || {};
      const liveThumb = thumbMap.get(uid) || iconMap.get(uid) || '';

      let local = state.games.find((g) => String(g.universeId) === uid);
      if (local) {
        local.name = apiGame.name || local.name;
        local.description = apiGame.description || local.description;
        local.rootPlaceId = String(apiGame.rootPlaceId || local.rootPlaceId || '');
        local.playing = Number(apiGame.playing) || 0;
        local.visits = Number(apiGame.visits) || 0;
        local.favorites = Number(apiGame.favoritedCount) || 0;
        local.maxPlayers = Number(apiGame.maxPlayers) || local.maxPlayers || 12;
        local.upVotes = Number(vote.upVotes) || local.upVotes || 0;
        local.downVotes = Number(vote.downVotes) || local.downVotes || 0;
        local.genre = apiGame.genre || local.genre;
        if (apiGame.created) local.created = apiGame.created.slice(0, 10);
        if (apiGame.updated) local.updated = apiGame.updated.slice(0, 10);
        if (liveThumb) local.thumbnailUrl = liveThumb;
      } else {
        state.games.push({
          id: 'uid-' + uid,
          universeId: uid,
          rootPlaceId: String(apiGame.rootPlaceId || ''),
          name: apiGame.name || 'Untitled Experience',
          genre: apiGame.genre || 'All',
          status: 'Live',
          description: apiGame.description || '',
          thumbnailUrl: liveThumb,
          created: apiGame.created ? apiGame.created.slice(0, 10) : '',
          updated: apiGame.updated ? apiGame.updated.slice(0, 10) : '',
          playing: Number(apiGame.playing) || 0,
          visits: Number(apiGame.visits) || 0,
          favorites: Number(apiGame.favoritedCount) || 0,
          upVotes: Number(vote.upVotes) || 0,
          downVotes: Number(vote.downVotes) || 0,
          maxPlayers: Number(apiGame.maxPlayers) || 12,
          earnedRobux: 0,
          monthlyRevenueUsd: 0,
          notes: 'Auto-discovered from public Roblox profile. Click EDIT STATS to log private DevEx earnings.',
          history: []
        });
      }
    });
  }

  function startLivePolling() {
    if (pollTimerId) clearInterval(pollTimerId);
    pollCountdown = LIVE_POLL_SECONDS;

    pollTimerId = setInterval(() => {
      if (document.hidden || !state.config.proxyBaseUrl) return;

      pollCountdown -= 1;
      const statusLabel = document.getElementById('sync-status-label');
      if (statusLabel && statusLabel.textContent.startsWith('LIVE SYNCED')) {
        const base = statusLabel.textContent.split('·')[0].trim();
        statusLabel.textContent = `${base} · NEXT ${pollCountdown}S`;
      }

      if (pollCountdown <= 0) {
        pollCountdown = LIVE_POLL_SECONDS;
        syncLiveRobloxStats(true, true);
      }
    }, 1000);
  }

  /* ------------------------------------------------------------------------
     Render Hero Goal & KPI Strip
     ------------------------------------------------------------------------ */
  function renderHero() {
    const goal = state.config.goal;
    const sym = goal.currencySymbol || '$';
    const rate = Number(goal.devexRate) || 0.0038;
    const unit = state.config.displayUnit || 'USD';

    const earnedUsd = getTotalEarningsUsd();
    const earnedRobux = getTotalEarnedRobux();
    const targetUsd = Math.max(1, Number(goal.targetAmount) || 10000);
    const targetRobux = Math.round(targetUsd / rate);

    const progress = Math.max(0, Math.min(1, earnedUsd / targetUsd));
    const pct = (earnedUsd / targetUsd) * 100;
    const remainingUsd = Math.max(0, targetUsd - earnedUsd);
    const remainingRobux = Math.max(0, targetRobux - earnedRobux);

    if (shaderEngine) {
      shaderEngine.setProgress(progress);
    }

    document.getElementById('goal-title-btn').textContent = goal.title || 'ROAD TO $10,000';

    const usdText = (v) => formatMoney(v, sym, 0);
    const robuxText = (v) => formatCompact(v) + ' R$';

    if (unit === 'USD') {
      motion.number($('hero-earned-display'), earnedUsd, usdText, 2200);
      $('hero-target-btn').textContent = formatMoney(targetUsd, sym, 0);
      $('hero-secondary-display').textContent = formatRobux(earnedRobux);
      $('hero-remaining-display').textContent = `${formatMoney(remainingUsd, sym, 0)} LEFT`;
    } else {
      motion.number($('hero-earned-display'), earnedRobux, robuxText, 2200);
      $('hero-target-btn').textContent = formatCompact(targetRobux) + ' R$';
      $('hero-secondary-display').textContent = formatMoney(earnedUsd, sym, 0);
      $('hero-remaining-display').textContent = `${formatCompact(remainingRobux)} R$ LEFT`;
    }

    motion.number($('hero-pct-display'), pct, (v) => `${v.toFixed(1)}%`, 2200);
    $('goal-ring-fill').style.strokeDashoffset = String(100 - progress * 100);
    $('goal-ring-head').style.transform = `rotate(${(progress * 360).toFixed(2)}deg)`;

    const paceEl = document.getElementById('hero-pace-display');
    if (goal.deadline) {
      const now = new Date();
      const targetDate = new Date(goal.deadline + 'T23:59:59');
      const diffDays = Math.ceil((targetDate - now) / (1000 * 60 * 60 * 24));
      if (remainingUsd <= 0) {
        paceEl.textContent = `GOAL ACHIEVED // TARGET DATE ${goal.deadline}`;
      } else if (diffDays > 0) {
        const daily = remainingUsd / diffDays;
        const monthly = daily * 30.4375;
        paceEl.textContent = `${diffDays}D LEFT · NEED ${formatMoney(daily, sym, 1)}/DAY (${formatMoney(monthly, sym, 0)}/MO)`;
      } else {
        paceEl.textContent = `DEADLINE PASSED (${goal.deadline}) · EDIT TO EXTEND`;
      }
    } else {
      paceEl.textContent = 'NO DEADLINE SET · CLICK TARGET TO SCHEDULE';
    }

    const modeTag = goal.useManualOverride ? 'MANUAL OVERRIDE' : 'AUTO-SUM';
    document.getElementById('hero-rate-badge').textContent = `DEVEX ${sym}${rate.toFixed(4)} / R$ · ${modeTag}`;

    document.getElementById('unit-usd-btn').classList.toggle('active', unit === 'USD');
    document.getElementById('unit-robux-btn').classList.toggle('active', unit === 'ROBUX');

    const totalVisits = state.games.reduce((s, g) => s + (Number(g.visits) || 0), 0);
    const totalCcu = state.games.reduce((s, g) => s + (Number(g.playing) || 0), 0);
    const totalFavs = state.games.reduce((s, g) => s + (Number(g.favorites) || 0), 0);
    const totalUp = state.games.reduce((s, g) => s + (Number(g.upVotes) || 0), 0);
    const totalDown = state.games.reduce((s, g) => s + (Number(g.downVotes) || 0), 0);
    const avgLike = totalUp + totalDown > 0 ? (totalUp / (totalUp + totalDown)) * 100 : 0;
    const rpm = totalVisits > 0 ? (earnedUsd / totalVisits) * 1000 : 0;

    motion.number($('kpi-visits'), totalVisits, formatCompact);
    motion.number($('kpi-ccu'), totalCcu, (v) => Math.round(v).toLocaleString());
    motion.number($('kpi-favorites'), totalFavs, formatCompact);
    motion.number($('kpi-like-ratio'), avgLike, (v) => `${v.toFixed(1)}%`);
    motion.number($('kpi-rpm'), rpm, (v) => formatMoney(v, sym, 2));
  }

  /* ------------------------------------------------------------------------
     Render Games Grid
     ------------------------------------------------------------------------ */
  function getFilteredSortedGames() {
    const q = filters.search.trim().toLowerCase();
    const list = state.games.filter((g) => {
      if (filters.status !== 'ALL' && g.status !== filters.status) return false;
      if (!q) return true;
      return (
        (g.name || '').toLowerCase().includes(q) ||
        (g.genre || '').toLowerCase().includes(q) ||
        String(g.universeId || '').includes(q)
      );
    });

    list.sort((a, b) => {
      switch (filters.sort) {
        case 'visits':
          return (Number(b.visits) || 0) - (Number(a.visits) || 0);
        case 'ccu':
          return (Number(b.playing) || 0) - (Number(a.playing) || 0);
        case 'likeRatio':
          return getLikeRatio(b) - getLikeRatio(a);
        case 'updated':
          return String(b.updated || '').localeCompare(String(a.updated || ''));
        case 'revenue':
        default:
          return getGameUsd(b) - getGameUsd(a);
      }
    });

    return list;
  }

  function renderGamesGrid() {
    const grid = document.getElementById('games-grid');
    const empty = document.getElementById('games-empty');
    const list = getFilteredSortedGames();
    const goal = state.config.goal;
    const sym = goal.currencySymbol || '$';
    const targetUsd = Math.max(1, Number(goal.targetAmount) || 10000);

    document.getElementById('games-count-label').textContent = `${list.length} / ${state.games.length} GAMES`;

    if (list.length === 0) {
      grid.innerHTML = '';
      gameCards.clear();
      empty.classList.remove('hidden');
      return;
    }

    empty.classList.add('hidden');
    const cards = list
      .map((game) => {
        const usd = getGameUsd(game);
        const sharePct = Math.min(100, (usd / targetUsd) * 100);
        const likePct = getLikeRatio(game);
        const thumb = game.thumbnailUrl || buildProceduralThumb(game);
        const badgeClass =
          game.status === 'Live' ? 'live' : game.status === 'In Development' ? 'dev' : 'archived';

        return `
          <article class="game-card" data-game-id="${escapeAttr(game.id)}" tabindex="0" role="button" aria-label="View stats for ${escapeAttr(game.name)}">
            <div class="game-card-thumb">
              <img src="${escapeAttr(thumb)}" alt="${escapeAttr(game.name)}" loading="lazy" />
              <div class="card-thumb-overlay"></div>
              <div class="card-top-badges">
                <span class="status-badge ${badgeClass}">${escapeHtml(game.status || 'Live')}</span>
                <span class="ccu-badge">
                  <span class="pulse-dot emerald"></span>
                  ${Number(game.playing || 0).toLocaleString()} CCU
                </span>
              </div>
            </div>
            <div class="game-card-body">
              <div class="game-card-title-row">
                <h3 class="game-card-title">${escapeHtml(game.name)}</h3>
                <span class="game-genre-tag">${escapeHtml(game.genre || 'EXPERIENCE')}</span>
              </div>

              <div class="card-metrics-row">
                <div class="card-metric">
                  <span class="card-metric-label">TOTAL VISITS</span>
                  <span class="card-metric-val">${formatCompact(game.visits)}</span>
                </div>
                <div class="card-metric">
                  <span class="card-metric-label">LIKE RATIO (${likePct.toFixed(0)}%)</span>
                  <div class="like-bar-track">
                    <div class="like-bar-fill" style="width: ${Math.min(100, likePct)}%"></div>
                  </div>
                </div>
              </div>

              <div class="card-revenue-block">
                <div class="card-revenue-top">
                  <span class="card-rev-usd">${formatMoney(usd, sym, 0)}</span>
                  <span class="card-rev-share">${((usd / targetUsd) * 100).toFixed(1)}% OF GOAL</span>
                </div>
                <span class="card-rev-robux">${formatRobux(game.earnedRobux)}</span>
                <div class="goal-share-track">
                  <div class="goal-share-fill" style="width: ${sharePct}%"></div>
                </div>
              </div>
            </div>
          </article>
        `;
      });

    motion.flip(grid, () => syncCards(grid, list, cards));
  }

  const gameCards = new Map();

  function syncCards(grid, list, markup) {
    const keep = new Set();
    list.forEach((game, i) => {
      keep.add(game.id);
      let entry = gameCards.get(game.id);
      if (!entry || entry.markup !== markup[i]) {
        const tpl = document.createElement('template');
        tpl.innerHTML = markup[i].trim();
        const el = tpl.content.firstElementChild;
        if (entry && entry.el.parentNode === grid) {
          entry.el.replaceWith(el);
        } else {
          motion.reveal(el);
        }
        entry = { el, markup: markup[i] };
        gameCards.set(game.id, entry);
      }
      if (grid.children[i] !== entry.el) grid.insertBefore(entry.el, grid.children[i] || null);
    });
    while (grid.children.length > list.length) grid.lastElementChild.remove();
    gameCards.forEach((_, id) => {
      if (!keep.has(id)) gameCards.delete(id);
    });
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  function escapeAttr(str) {
    return escapeHtml(str).replace(/"/g, '&quot;');
  }

  /* ------------------------------------------------------------------------
     Interactive Game Details Slide-Over Drawer
     ------------------------------------------------------------------------ */
  function openGameDrawer(gameId, startInEditMode = false) {
    const game = state.games.find((g) => g.id === gameId);
    if (!game) return;

    activeGameId = gameId;
    isDrawerEditing = startInEditMode;

    renderDrawerContent(game);
    motion.show($('drawer-backdrop'));
    motion.show($('game-drawer'));
    $('game-drawer').querySelector('.drawer-body').scrollTop = 0;
    document.body.style.overflow = 'hidden';
  }

  function closeGameDrawer() {
    activeGameId = null;
    isDrawerEditing = false;
    motion.hide($('drawer-backdrop'));
    motion.hide($('game-drawer'));
    document.body.style.overflow = '';
  }

  function renderDrawerContent(game) {
    const goal = state.config.goal;
    const sym = goal.currencySymbol || '$';
    const targetUsd = Math.max(1, Number(goal.targetAmount) || 10000);
    const usd = getGameUsd(game);
    const sharePct = (usd / targetUsd) * 100;
    const likePct = getLikeRatio(game);
    const visits = Number(game.visits) || 0;
    const rpm = visits > 0 ? (usd / visits) * 1000 : 0;

    const badge = document.getElementById('drawer-status-badge');
    badge.textContent = game.status || 'Live';
    badge.className =
      'status-badge ' +
      (game.status === 'Live' ? 'live' : game.status === 'In Development' ? 'dev' : 'archived');

    document.getElementById('drawer-universe-label').textContent = game.universeId
      ? `UID: ${game.universeId}`
      : 'LOCAL / UNRELEASED';

    document.getElementById('drawer-toggle-edit-btn').textContent = isDrawerEditing
      ? 'VIEW STATS'
      : 'EDIT STATS';

    const viewEl = document.getElementById('drawer-view-mode');
    const formEl = document.getElementById('drawer-edit-form');
    viewEl.classList.toggle('hidden', isDrawerEditing);
    formEl.classList.toggle('hidden', !isDrawerEditing);

    if (!isDrawerEditing) {
      document.getElementById('drawer-banner-img').src = game.thumbnailUrl || buildProceduralThumb(game);
      document.getElementById('drawer-banner-img').alt = game.name;

      const playLink = document.getElementById('drawer-play-link');
      if (game.rootPlaceId) {
        playLink.href = `https://www.roblox.com/games/${game.rootPlaceId}`;
        playLink.classList.remove('hidden');
      } else {
        playLink.classList.add('hidden');
      }

      document.getElementById('drawer-title').textContent = game.name;
      document.getElementById('drawer-description').textContent =
        game.description || 'No description added yet.';
      document.getElementById('drawer-created').textContent = game.created || '—';
      document.getElementById('drawer-updated').textContent = game.updated || '—';

      document.getElementById('drawer-goal-share-badge').textContent = `${sharePct.toFixed(1)}% OF GOAL`;
      document.getElementById('drawer-usd').textContent = formatMoney(usd, sym, 0);
      document.getElementById('drawer-robux').textContent = formatRobux(game.earnedRobux);
      document.getElementById('drawer-monthly-rev').textContent = formatMoney(game.monthlyRevenueUsd || 0, sym, 0);
      document.getElementById('drawer-rpm').textContent = formatMoney(rpm, sym, 2);
      document.getElementById('drawer-progress-fill').style.width = `${Math.min(100, sharePct)}%`;

      document.getElementById('drawer-like-pct').textContent = `${likePct.toFixed(1)}% LIKED`;
      document.getElementById('drawer-ccu').textContent = Number(game.playing || 0).toLocaleString();
      document.getElementById('drawer-visits').textContent = formatCompact(game.visits);
      document.getElementById('drawer-favorites').textContent = formatCompact(game.favorites);
      document.getElementById('drawer-upvotes').textContent = formatCompact(game.upVotes);
      document.getElementById('drawer-downvotes').textContent = formatCompact(game.downVotes);
      document.getElementById('drawer-max-players').textContent = String(game.maxPlayers || 12);
      document.getElementById('drawer-notes').textContent = game.notes || 'No notes added yet.';

      renderHistoryChart(game);
    } else {
      populateEditForm(game);
    }
  }

  function renderHistoryChart(game) {
    const container = document.getElementById('drawer-chart-container');
    const tooltip = document.getElementById('chart-tooltip');
    tooltip.classList.add('hidden');

    const history = Array.isArray(game.history) ? game.history : [];
    const sym = state.config.goal.currencySymbol || '$';

    if (history.length === 0) {
      container.innerHTML = `<div class="mono-muted" style="padding: 26px; text-align: center;">NO MONTHLY DATA POINTS — CLICK EDIT STATS TO LOG HISTORY</div>`;
      return;
    }

    const W = 560;
    const H = 200;
    const padL = 44;
    const padR = 44;
    const padT = 18;
    const padB = 30;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;

    const maxRev = Math.max(10, ...history.map((d) => Number(d.revenueUsd) || 0));
    const maxVisits = Math.max(100, ...history.map((d) => Number(d.visits) || 0));

    const xFor = (i) =>
      history.length === 1 ? padL + plotW / 2 : padL + (i / (history.length - 1)) * plotW;
    const yRev = (v) => padT + plotH - ((Number(v) || 0) / maxRev) * plotH;
    const yVis = (v) => padT + plotH - ((Number(v) || 0) / maxVisits) * plotH;

    const revPoints = history.map((d, i) => `${xFor(i).toFixed(1)},${yRev(d.revenueUsd).toFixed(1)}`).join(' ');
    const visPoints = history.map((d, i) => `${xFor(i).toFixed(1)},${yVis(d.visits).toFixed(1)}`).join(' ');

    const areaPath =
      history.length > 1
        ? `M ${xFor(0).toFixed(1)},${(padT + plotH).toFixed(1)} ` +
          history.map((d, i) => `L ${xFor(i).toFixed(1)},${yRev(d.revenueUsd).toFixed(1)}`).join(' ') +
          ` L ${xFor(history.length - 1).toFixed(1)},${(padT + plotH).toFixed(1)} Z`
        : '';

    const gridLines = [0, 0.25, 0.5, 0.75, 1]
      .map((f) => {
        const y = padT + plotH * (1 - f);
        const revLabel = formatMoney(maxRev * f, sym, 0);
        const visLabel = formatCompact(maxVisits * f);
        return `
          <line x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}" stroke="rgba(255,255,255,0.07)" stroke-dasharray="2 3"/>
          <text x="${padL - 6}" y="${y + 3}" fill="#ffffff" font-family="JetBrains Mono, monospace" font-size="9" text-anchor="end">${revLabel}</text>
          <text x="${W - padR + 6}" y="${y + 3}" fill="#8c8c8c" font-family="JetBrains Mono, monospace" font-size="9" text-anchor="start">${visLabel}</text>
        `;
      })
      .join('');

    const dotsAndLabels = history
      .map((d, i) => {
        const x = xFor(i);
        const yr = yRev(d.revenueUsd);
        const yv = yVis(d.visits);
        return `
          <text x="${x}" y="${H - 8}" fill="#777777" font-family="JetBrains Mono, monospace" font-size="9" text-anchor="middle">${escapeHtml(d.month)}</text>
          <circle cx="${x}" cy="${yv}" r="3.2" fill="#8c8c8c"/>
          <circle cx="${x}" cy="${yr}" r="3.8" fill="#ffffff"/>
          <rect class="chart-hit" data-idx="${i}" x="${x - 22}" y="${padT}" width="44" height="${plotH}" fill="transparent" style="cursor: crosshair"/>
        `;
      })
      .join('');

    container.innerHTML = `
      <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Monthly revenue and visits chart">
        <defs>
          <linearGradient id="emeraldArea" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#ffffff" stop-opacity="0.22"/>
            <stop offset="100%" stop-color="#ffffff" stop-opacity="0.0"/>
          </linearGradient>
        </defs>
        ${gridLines}
        <g class="chart-series">
        ${areaPath ? `<path d="${areaPath}" fill="url(#emeraldArea)"/>` : ''}
        ${history.length > 1 ? `<polyline points="${visPoints}" fill="none" stroke="#8c8c8c" stroke-width="1.8" stroke-dasharray="4 3"/>` : ''}
        ${history.length > 1 ? `<polyline points="${revPoints}" fill="none" stroke="#ffffff" stroke-width="2.2"/>` : ''}
        </g>
        ${dotsAndLabels}
      </svg>
    `;

    container.querySelectorAll('.chart-hit').forEach((hit) => {
      hit.addEventListener('mouseenter', () => {
        const idx = Number(hit.dataset.idx);
        const pt = history[idx];
        if (!pt) return;
        tooltip.classList.remove('hidden');
        tooltip.innerHTML = `
          <span>MONTH: <strong>${escapeHtml(pt.month)}</strong></span>
          <span class="mono-emerald">REV: ${formatMoney(pt.revenueUsd, sym, 0)}</span>
          <span style="color:#8c8c8c">VISITS: ${Number(pt.visits || 0).toLocaleString()}</span>
        `;
      });
    });
  }

  function populateEditForm(game) {
    const form = document.getElementById('drawer-edit-form');
    form.elements.name.value = game.name || '';
    form.elements.status.value = game.status || 'Live';
    form.elements.genre.value = game.genre || '';
    form.elements.universeId.value = game.universeId || '';
    form.elements.rootPlaceId.value = game.rootPlaceId || '';
    form.elements.thumbnailUrl.value = game.thumbnailUrl || '';
    form.elements.description.value = game.description || '';
    form.elements.earnedRobux.value = Number(game.earnedRobux) || 0;
    form.elements.monthlyRevenueUsd.value = Number(game.monthlyRevenueUsd) || 0;
    form.elements.playing.value = Number(game.playing) || 0;
    form.elements.visits.value = Number(game.visits) || 0;
    form.elements.favorites.value = Number(game.favorites) || 0;
    form.elements.maxPlayers.value = Number(game.maxPlayers) || 12;
    form.elements.upVotes.value = Number(game.upVotes) || 0;
    form.elements.downVotes.value = Number(game.downVotes) || 0;
    form.elements.notes.value = game.notes || '';

    const rowsWrap = document.getElementById('history-editor-rows');
    rowsWrap.innerHTML = '';
    (game.history || []).forEach((pt) => appendHistoryRow(pt));
  }

  function appendHistoryRow(pt = { month: '', revenueUsd: 0, visits: 0 }) {
    const rowsWrap = document.getElementById('history-editor-rows');
    const row = document.createElement('div');
    row.className = 'history-row';
    row.innerHTML = `
      <input type="text" class="hist-month" placeholder="YYYY-MM" value="${escapeAttr(pt.month || '')}" />
      <input type="number" class="hist-rev" placeholder="Rev USD" min="0" step="0.01" value="${Number(pt.revenueUsd) || 0}" />
      <input type="number" class="hist-vis" placeholder="Visits" min="0" step="1" value="${Number(pt.visits) || 0}" />
      <button type="button" class="icon-close-btn remove-hist-btn" aria-label="Remove month">✕</button>
    `;
    row.querySelector('.remove-hist-btn').addEventListener('click', () => row.remove());
    rowsWrap.appendChild(row);
  }

  function saveDrawerEdits(e) {
    e.preventDefault();
    const game = state.games.find((g) => g.id === activeGameId);
    if (!game) return;

    const form = e.target;
    game.name = form.elements.name.value.trim() || 'Untitled Experience';
    game.status = form.elements.status.value;
    game.genre = form.elements.genre.value.trim();
    game.universeId = form.elements.universeId.value.trim();
    game.rootPlaceId = form.elements.rootPlaceId.value.trim();
    game.thumbnailUrl = form.elements.thumbnailUrl.value.trim();
    game.description = form.elements.description.value.trim();
    game.earnedRobux = Math.max(0, Number(form.elements.earnedRobux.value) || 0);
    game.monthlyRevenueUsd = Math.max(0, Number(form.elements.monthlyRevenueUsd.value) || 0);
    game.playing = Math.max(0, Number(form.elements.playing.value) || 0);
    game.visits = Math.max(0, Number(form.elements.visits.value) || 0);
    game.favorites = Math.max(0, Number(form.elements.favorites.value) || 0);
    game.maxPlayers = Math.max(1, Number(form.elements.maxPlayers.value) || 12);
    game.upVotes = Math.max(0, Number(form.elements.upVotes.value) || 0);
    game.downVotes = Math.max(0, Number(form.elements.downVotes.value) || 0);
    game.notes = form.elements.notes.value;
    game.updated = new Date().toISOString().slice(0, 10);

    const historyRows = Array.from(document.querySelectorAll('#history-editor-rows .history-row'));
    game.history = historyRows
      .map((r) => ({
        month: r.querySelector('.hist-month').value.trim(),
        revenueUsd: Math.max(0, Number(r.querySelector('.hist-rev').value) || 0),
        visits: Math.max(0, Number(r.querySelector('.hist-vis').value) || 0)
      }))
      .filter((pt) => pt.month.length > 0);

    saveState();
    isDrawerEditing = false;
    renderAll();
    renderDrawerContent(game);
    showToast(`SAVED STATS FOR ${game.name.toUpperCase()}`);
  }

  /* ------------------------------------------------------------------------
     Modals: Goal Editor, Add Game, Settings & Backup
     ------------------------------------------------------------------------ */
  function openModal(id) {
    motion.show($('drawer-backdrop'));
    motion.show($(id));
    document.body.style.overflow = 'hidden';
  }

  function closeAllModals() {
    document.querySelectorAll('.modal-dialog').forEach((m) => motion.hide(m));
    if (!activeGameId) {
      motion.hide($('drawer-backdrop'));
      document.body.style.overflow = '';
    }
  }

  function openGoalModal() {
    const form = document.getElementById('goal-form');
    const goal = state.config.goal;
    form.elements.title.value = goal.title || 'ROAD TO $10,000';
    form.elements.targetAmount.value = goal.targetAmount || 10000;
    form.elements.currencySymbol.value = goal.currencySymbol || '$';
    form.elements.deadline.value = goal.deadline || '';
    form.elements.devexRate.value = goal.devexRate || 0.0038;
    form.elements.useManualOverride.checked = Boolean(goal.useManualOverride);
    form.elements.manualEarningsUsd.value = goal.manualEarningsUsd || 0;

    updateDevexHint();
    toggleManualOverrideInput();
    openModal('goal-modal');
  }

  function updateDevexHint() {
    const form = document.getElementById('goal-form');
    const target = Math.max(1, Number(form.elements.targetAmount.value) || 10000);
    const rate = Math.max(0.0001, Number(form.elements.devexRate.value) || 0.0038);
    const sym = form.elements.currencySymbol.value || '$';
    const robuxNeeded = Math.round(target / rate);

    document.getElementById('devex-calc-hint').textContent =
      `${formatMoney(target, sym, 0)} TARGET ≈ ${robuxNeeded.toLocaleString()} EARNED ROBUX AT ${sym}${rate.toFixed(4)}/R$`;

    document.querySelectorAll('#devex-presets .preset-btn').forEach((btn) => {
      btn.classList.toggle('active', Math.abs(Number(btn.dataset.rate) - rate) < 0.00001);
    });
  }

  function toggleManualOverrideInput() {
    const checked = document.getElementById('use-manual-override-cb').checked;
    document.getElementById('manual-override-field').style.opacity = checked ? '1' : '0.45';
  }

  function openSettingsModal() {
    const form = document.getElementById('settings-form');
    form.elements.userId.value = state.config.userId || '';
    form.elements.proxyBaseUrl.value = state.config.proxyBaseUrl || '';
    openModal('settings-modal');
  }

  function exportJsonFile() {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'games.json';
    a.click();
    URL.revokeObjectURL(url);
    showToast('DOWNLOADED GAMES.JSON');
  }

  async function copyJsonToClipboard() {
    try {
      await navigator.clipboard.writeText(JSON.stringify(state, null, 2));
      showToast('COPIED GAMES.JSON TO CLIPBOARD');
    } catch (_) {
      showToast('CLIPBOARD BLOCKED — USE EXPORT JSON INSTEAD', 'warn');
    }
  }

  /* ------------------------------------------------------------------------
     Event Wiring
     ------------------------------------------------------------------------ */
  function bindUIEvents() {
    document.querySelectorAll('.shader-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const mode = btn.dataset.mode;
        state.config.shaderMode = mode;
        saveState();
        applyShaderModeUI(mode);
      });
    });

    document.querySelectorAll('.unit-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.config.displayUnit = btn.dataset.unit;
        saveState();
        renderHero();
      });
    });

    ['goal-title-btn', 'goal-amount-btn', 'hero-target-btn', 'edit-goal-btn'].forEach((id) => {
      document.getElementById(id).addEventListener('click', openGoalModal);
    });

    ['add-game-btn', 'empty-add-game-btn'].forEach((id) => {
      document.getElementById(id).addEventListener('click', () => {
        lastFetchedMeta = null;
        document.getElementById('add-game-form').reset();
        openModal('add-game-modal');
      });
    });

    document.getElementById('open-settings-btn').addEventListener('click', openSettingsModal);
    document.getElementById('refresh-live-btn').addEventListener('click', () => syncLiveRobloxStats(true, false));
    document.getElementById('settings-refresh-btn').addEventListener('click', () => {
      const form = document.getElementById('settings-form');
      state.config.userId = form.elements.userId.value.trim();
      state.config.proxyBaseUrl = form.elements.proxyBaseUrl.value.trim();
      saveState();
      syncLiveRobloxStats(true, false);
      if (state.config.proxyBaseUrl) startLivePolling();
    });
    document.getElementById('quick-export-btn').addEventListener('click', exportJsonFile);
    document.getElementById('export-json-btn').addEventListener('click', exportJsonFile);
    document.getElementById('copy-json-btn').addEventListener('click', copyJsonToClipboard);

    document.getElementById('import-json-input').addEventListener('change', (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = JSON.parse(reader.result);
          if (!parsed || !parsed.config || !Array.isArray(parsed.games)) {
            throw new Error('Invalid format');
          }
          state = mergeDefaults(parsed, repoDefaults);
          saveState();
          applyShaderModeUI(state.config.shaderMode);
          renderAll();
          closeAllModals();
          if (state.config.proxyBaseUrl) startLivePolling();
          showToast(`IMPORTED ${state.games.length} GAMES FROM JSON`);
        } catch (_) {
          showToast('INVALID GAMES.JSON FILE', 'warn');
        }
      };
      reader.readAsText(file);
      e.target.value = '';
    });

    document.getElementById('reset-defaults-btn').addEventListener('click', () => {
      if (!confirm('Reset all local edits back to repo games.json defaults?')) return;
      localStorage.removeItem(STORAGE_KEY);
      localStorage.removeItem(API_CACHE_KEY);
      state = deepClone(repoDefaults);
      applyShaderModeUI(state.config.shaderMode);
      renderAll();
      closeAllModals();
      showToast('RESET TO REPO DEFAULTS');
    });

    document.getElementById('game-search-input').addEventListener('input', (e) => {
      filters.search = e.target.value;
      renderGamesGrid();
    });

    document.querySelectorAll('.filter-tab').forEach((tab) => {
      tab.addEventListener('click', () => {
        document.querySelectorAll('.filter-tab').forEach((t) => t.classList.remove('active'));
        tab.classList.add('active');
        filters.status = tab.dataset.status;
        renderGamesGrid();
      });
    });

    document.getElementById('game-sort-select').addEventListener('change', (e) => {
      filters.sort = e.target.value;
      renderGamesGrid();
    });

    document.getElementById('games-grid').addEventListener('click', (e) => {
      const card = e.target.closest('.game-card');
      if (card) openGameDrawer(card.dataset.gameId, false);
    });
    document.getElementById('games-grid').addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        const card = e.target.closest('.game-card');
        if (card) {
          e.preventDefault();
          openGameDrawer(card.dataset.gameId, false);
        }
      }
    });

    document.getElementById('drawer-close-btn').addEventListener('click', closeGameDrawer);
    document.getElementById('drawer-backdrop').addEventListener('click', () => {
      closeAllModals();
      closeGameDrawer();
    });
    document.getElementById('drawer-toggle-edit-btn').addEventListener('click', () => {
      const game = state.games.find((g) => g.id === activeGameId);
      if (!game) return;
      isDrawerEditing = !isDrawerEditing;
      renderDrawerContent(game);
    });
    document.getElementById('drawer-cancel-edit-btn').addEventListener('click', () => {
      const game = state.games.find((g) => g.id === activeGameId);
      if (!game) return;
      isDrawerEditing = false;
      renderDrawerContent(game);
    });
    document.getElementById('add-history-row-btn').addEventListener('click', () => {
      const ym = new Date().toISOString().slice(0, 7);
      appendHistoryRow({ month: ym, revenueUsd: 0, visits: 0 });
    });
    document.getElementById('drawer-edit-form').addEventListener('submit', saveDrawerEdits);
    document.getElementById('drawer-delete-btn').addEventListener('click', () => {
      const game = state.games.find((g) => g.id === activeGameId);
      if (!game) return;
      if (!confirm(`Delete "${game.name}" from your dashboard?`)) return;
      state.games = state.games.filter((g) => g.id !== activeGameId);
      saveState();
      closeGameDrawer();
      renderAll();
      showToast('GAME DELETED', 'warn');
    });

    document.querySelectorAll('[data-close-modal]').forEach((btn) => {
      btn.addEventListener('click', closeAllModals);
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        closeAllModals();
        closeGameDrawer();
      }
    });

    // Quick-fetch Roblox game by Place ID, Universe ID, or URL
    const fetchIdBtn = document.getElementById('quick-fetch-id-btn');
    if (fetchIdBtn) {
      fetchIdBtn.addEventListener('click', async () => {
        const raw = document.getElementById('quick-add-id-input').value.trim();
        const proxyBase = (state.config.proxyBaseUrl || '').trim();
        if (!raw) {
          showToast('PASTE A PLACE ID, UNIVERSE ID, OR ROBLOX URL', 'warn');
          return;
        }
        if (!proxyBase) {
          showToast('SET A CORS PROXY URL IN SETTINGS / SYNC FIRST', 'warn');
          return;
        }

        const urlMatch = raw.match(/\/games\/(\d+)/);
        const id = urlMatch ? urlMatch[1] : (raw.match(/^\d+$/) ? raw : '');
        if (!id) {
          showToast('COULD NOT FIND A VALID NUMERIC ID', 'warn');
          return;
        }

        fetchIdBtn.textContent = 'FETCHING...';
        fetchIdBtn.disabled = true;

        try {
          let universeId = id;
          try {
            const uniRes = await fetchJsonSafe(
              buildProxyUrl(proxyBase, 'apis', `/universes/v1/places/${id}/universe`)
            );
            if (uniRes && uniRes.universeId) {
              universeId = String(uniRes.universeId);
            }
          } catch (_) {
            // Fall through and try treating ID directly as a Universe ID
          }

          const [statsRes, votesRes, thumbsRes, iconsRes] = await Promise.all([
            fetchJsonSafe(buildProxyUrl(proxyBase, 'games', `/v1/games?universeIds=${universeId}`)),
            fetchJsonSafe(buildProxyUrl(proxyBase, 'games', `/v1/games/votes?universeIds=${universeId}`)),
            fetchJsonSafe(
              buildProxyUrl(
                proxyBase,
                'thumbnails',
                `/v1/games/multiget/thumbnails?universeIds=${universeId}&countPerUniverse=1&defaults=true&size=768x432&format=Png&isCircular=false`
              )
            ),
            fetchJsonSafe(
              buildProxyUrl(
                proxyBase,
                'thumbnails',
                `/v1/games/icons?universeIds=${universeId}&returnPolicy=PlaceHolder&size=512x512&format=Png&isCircular=false`
              )
            )
          ]);

          const game = statsRes.data && statsRes.data[0];
          if (!game) {
            showToast('GAME NOT FOUND — CHECK THE ID', 'warn');
            return;
          }

          const vote = (votesRes.data && votesRes.data[0]) || {};
          const thumb =
            (thumbsRes.data &&
              thumbsRes.data[0] &&
              thumbsRes.data[0].thumbnails &&
              thumbsRes.data[0].thumbnails[0] &&
              thumbsRes.data[0].thumbnails[0].imageUrl) ||
            (iconsRes.data && iconsRes.data[0] && iconsRes.data[0].imageUrl) ||
            '';

          lastFetchedMeta = {
            favorites: Number(game.favoritedCount) || 0,
            upVotes: Number(vote.upVotes) || 0,
            downVotes: Number(vote.downVotes) || 0,
            maxPlayers: Number(game.maxPlayers) || 12,
            created: game.created ? game.created.slice(0, 10) : '',
            updated: game.updated ? game.updated.slice(0, 10) : ''
          };

          const f = document.getElementById('add-game-form');
          f.elements.name.value = game.name || '';
          f.elements.universeId.value = String(game.id);
          f.elements.rootPlaceId.value = String(game.rootPlaceId || id);
          f.elements.genre.value = game.genre || 'All';
          f.elements.visits.value = Number(game.visits) || 0;
          f.elements.playing.value = Number(game.playing) || 0;
          f.elements.description.value = game.description || '';
          f.elements.thumbnailUrl.value = thumb;
          f.elements.status.value = 'Live';

          showToast(`LOADED "${(game.name || '').toUpperCase()}" — CLICK CREATE GAME`);
        } catch (err) {
          showToast('FAILED TO FETCH GAME STATS (CHECK PROXY)', 'warn');
        } finally {
          fetchIdBtn.textContent = 'FETCH ID';
          fetchIdBtn.disabled = false;
        }
      });
    }

    const goalForm = document.getElementById('goal-form');
    goalForm.elements.targetAmount.addEventListener('input', updateDevexHint);
    goalForm.elements.devexRate.addEventListener('input', updateDevexHint);
    goalForm.elements.currencySymbol.addEventListener('input', updateDevexHint);
    document.getElementById('use-manual-override-cb').addEventListener('change', toggleManualOverrideInput);

    document.querySelectorAll('#devex-presets .preset-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        goalForm.elements.devexRate.value = btn.dataset.rate;
        updateDevexHint();
      });
    });

    goalForm.addEventListener('submit', (e) => {
      e.preventDefault();
      state.config.goal = {
        title: goalForm.elements.title.value.trim() || 'ROAD TO $10,000',
        targetAmount: Math.max(1, Number(goalForm.elements.targetAmount.value) || 10000),
        currencySymbol: goalForm.elements.currencySymbol.value.trim() || '$',
        deadline: goalForm.elements.deadline.value,
        devexRate: Math.max(0.0001, Number(goalForm.elements.devexRate.value) || 0.0038),
        useManualOverride: goalForm.elements.useManualOverride.checked,
        manualEarningsUsd: Math.max(0, Number(goalForm.elements.manualEarningsUsd.value) || 0)
      };
      saveState();
      renderAll();
      closeAllModals();
      showToast('GOAL & DEVEX SETTINGS SAVED');
    });

    document.getElementById('add-game-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const f = e.target;
      const today = new Date().toISOString().slice(0, 10);
      const meta = lastFetchedMeta || {};
      const newGame = {
        id: 'game-' + Date.now(),
        universeId: f.elements.universeId.value.trim(),
        rootPlaceId: f.elements.rootPlaceId.value.trim(),
        name: f.elements.name.value.trim(),
        genre: f.elements.genre.value.trim() || 'Experience',
        status: f.elements.status.value,
        description: f.elements.description.value.trim(),
        thumbnailUrl: f.elements.thumbnailUrl.value.trim(),
        created: meta.created || today,
        updated: meta.updated || today,
        playing: Math.max(0, Number(f.elements.playing.value) || 0),
        visits: Math.max(0, Number(f.elements.visits.value) || 0),
        favorites: meta.favorites || 0,
        upVotes: meta.upVotes || 0,
        downVotes: meta.downVotes || 0,
        maxPlayers: meta.maxPlayers || 12,
        earnedRobux: Math.max(0, Number(f.elements.earnedRobux.value) || 0),
        monthlyRevenueUsd: Math.max(0, Number(f.elements.monthlyRevenueUsd.value) || 0),
        notes: '',
        history: [
          {
            month: today.slice(0, 7),
            revenueUsd: Math.max(0, Number(f.elements.monthlyRevenueUsd.value) || 0),
            visits: Math.max(0, Number(f.elements.visits.value) || 0)
          }
        ]
      };
      lastFetchedMeta = null;
      state.games.unshift(newGame);
      saveState();
      renderAll();
      closeAllModals();
      showToast(`ADDED "${newGame.name.toUpperCase()}"`);
    });

    document.getElementById('settings-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const f = e.target;
      state.config.userId = f.elements.userId.value.trim();
      state.config.proxyBaseUrl = f.elements.proxyBaseUrl.value.trim();
      saveState();
      closeAllModals();
      showToast('SYNC CONFIG SAVED');
      if (state.config.proxyBaseUrl) {
        syncLiveRobloxStats(true, false);
        startLivePolling();
      }
    });
  }

  function applyShaderModeUI(mode) {
    const validMode = mode || 'DUAL';
    document.querySelectorAll('.shader-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.mode === validMode);
    });
    if (shaderEngine) {
      shaderEngine.setMode(validMode);
    }
  }

  function renderAll() {
    renderHero();
    renderGamesGrid();
  }

  /* ------------------------------------------------------------------------
     Bootstrap
     ------------------------------------------------------------------------ */
  async function init() {
    shaderEngine = new window.DevexShaderEngine();
    await loadInitialState();
    bindUIEvents();
    applyShaderModeUI(state.config.shaderMode);
    motion.init();
    motion.tilt($('games-grid'), '.game-card');
    renderAll();

    if (state.config.proxyBaseUrl) {
      await syncLiveRobloxStats(true, true);
      startLivePolling();
    }
  }

  document.addEventListener('DOMContentLoaded', init);
})();
