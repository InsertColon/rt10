# DEVEX.OS — Roblox Developer Goal & Portfolio Dashboard

A zero-build, pure HTML/CSS/JS + raw WebGL GLSL dashboard designed to be hosted for free on **GitHub Pages**.

## Features
- **Ray-Traced Black Hole (`shaders.js`)**: light paths around a Schwarzschild black hole are integrated per pixel in raw WebGL, giving the lensed accretion disk, Doppler beaming, photon ring and warped star field, finished with HDR bloom. The image is black and white, and the disk runs brighter and faster as goal progress grows.
  - Header switcher: `DUAL` (disk + stars) / `STARS` / `HOLE` / `LOW FX`. Internal resolution adapts to the GPU and rendering pauses in hidden tabs. It animates even when the system asks for reduced motion; `LOW FX` stops the black hole.
- **Interface motion (`motion.js`)**: intro sequence, rolling numbers, scroll reveals, sliding toggles, tilting cards and animated drawer and dialogs.
- **Editable $10,000 DevEx Goal Tracker**: Click the title or earnings figure to change the target, currency symbol, deadline, manual override, or DevEx rate (`$0.0038` Standard, `$0.0054` U.S. 18+, `$0.0035` Legacy, or custom).
- **Interactive Roblox Games Grid & Slide-Over Drawer**: Click any game to inspect engagement stats, edit private Robux earnings, edit monthly Revenue/Visits history charts, or delete/add custom games.
- **Zero Secrets**: Never stores Roblox cookies or Open Cloud API keys.

---

## Step-by-Step: Host Free on GitHub Pages

1. Create a new **public** repository on GitHub (e.g., `roblox-devex-dashboard`).
2. Upload all 7 files (`index.html`, `styles.css`, `shaders.js`, `motion.js`, `app.js`, `games.json`, `README.md`) to the root of the `main` branch.
3. In your repository, go to **Settings → Pages**.
4. Under **Build and deployment → Source**, choose **Deploy from a branch**.
5. Select branch **`main`** and folder **`/ (root)`**, then click **Save**.
6. Wait ~1 minute and open `https://<your-username>.github.io/<repo-name>/`.

---

## Optional: Free Cloudflare Worker for CORS-Free Live Roblox Stats

Roblox's public APIs do not send browser CORS headers. You can either enter `https://roproxy.com` in **SETTINGS / SYNC**, or deploy your own free Cloudflare Worker (100,000 requests/day free):

1. Log in to [Cloudflare Dashboard](https://dash.cloudflare.com/) → **Workers & Pages → Create Worker**.
2. Replace the worker code with:

```javascript
export default {
  async fetch(request) {
    const url = new URL(request.url);
    const corsHeaders = {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type'
    };

    if (request.method === 'OPTIONS') {
      return new Response(null, { headers: corsHeaders });
    }

    let upstream = null;
    if (url.pathname.startsWith('/games/')) {
      upstream = '[https://games.roblox.com](https://games.roblox.com)' + url.pathname.replace('/games', '') + url.search;
    } else if (url.pathname.startsWith('/thumbnails/')) {
      upstream = '[https://thumbnails.roblox.com](https://thumbnails.roblox.com)' + url.pathname.replace('/thumbnails', '') + url.search;
    } else {
      return new Response('Use /games/... or /thumbnails/...', { status: 404, headers: corsHeaders });
    }

    const res = await fetch(upstream, {
      headers: { 'User-Agent': 'DevexPortfolioProxy/1.0' }
    });

    const body = await res.arrayBuffer();
    return new Response(body, {
      status: res.status,
      headers: {
        ...corsHeaders,
        'Content-Type': res.headers.get('Content-Type') || 'application/json',
        'Cache-Control': 'public, max-age=300'
      }
    });
  }
};