const express = require('express');
const path = require('path');
const fs = require('fs');
const router = require('./routes');
const {
  SITE_NAME,
  SITE_DESCRIPTION,
  getMapForOg,
  getMapperForOg,
  getMapsPageForOg,
  injectOg,
} = require('./services/og');
const { injectAnalytics } = require('./services/analytics');
const { robotsTxt, sitemapXml } = require('./services/seo');
const { loadSpaRoutes } = require('./services/spaRoutes');

const app = express();

// Sits behind Nginx in production (see COTD_MIGRATION_PLAN.md Фаза 7). Without
// this, req.protocol always reports 'http' (the scheme Nginx actually connects
// with), even for real HTTPS visitors — and routes/auth.js's redirectUri()
// would then send TM OAuth an http:// callback that doesn't match what's
// registered on the OAuth app.
app.set('trust proxy', 1);
app.disable('x-powered-by');

// Baseline security headers for every response. No CSP yet: the page pulls
// Umami, Nadeo/TMX thumbnails and canvas exports from several origins, and a
// too-tight policy would silently break Sign Studio. HSTS without
// includeSubDomains, so it pins only this host, not the rest of esvalirion.tech.
app.use((_req, res, next) => {
  res.set({
    'Strict-Transport-Security': 'max-age=15552000',
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'SAMEORIGIN',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
  });
  next();
});

app.use(express.json());
app.use(router);

// An unknown /api or /auth path is a client bug, not a page: answer JSON 404
// instead of falling through to the SPA's index.html with a 200.
app.use(['/api', '/auth'], (_req, res) => {
  res.status(404).json({ error: 'not_found' });
});

app.get('/robots.txt', (req, res) => {
  res.type('text/plain').send(robotsTxt(`${req.protocol}://${req.get('host')}`));
});

app.get('/sitemap.xml', async (req, res, next) => {
  try {
    res.type('application/xml').send(await sitemapXml(`${req.protocol}://${req.get('host')}`));
  } catch (e) {
    next(e);
  }
});

// Serve the built Vue client in production (Docker); skipped in local dev,
// where the client runs its own Vite dev server and proxies /api + /auth
// here instead (see client/vite.config.js).
const PUBLIC = path.join(__dirname, 'public');
const INDEX_HTML_PATH = path.join(PUBLIC, 'index.html');
const SERVES_CLIENT = fs.existsSync(PUBLIC);
// routes/auth.js checks this to decide whether the post-login redirect goes
// back to the domain the request came in on (prod, same origin serves API +
// client — works for every domain this app is mirrored on) or to the fixed
// TM_FRONTEND_URL (dev, separate Vite server on its own port).
app.locals.servesClient = SERVES_CLIENT;
if (SERVES_CLIENT) {
  // index.html is read once at boot and reused for every response: injecting
  // OG tags into a fresh copy per request would mean a disk read on every
  // crawler fetch. The built file is immutable per deploy, so this is safe.
  // The Umami tracker tag (if configured) goes in here once too, so both the
  // OG-injected responses and the fallback below carry it.
  const INDEX_HTML = injectAnalytics(fs.readFileSync(INDEX_HTML_PATH, 'utf8'));
  // index:false so GET / doesn't short-circuit on public/index.html before
  // reaching the catch-all below — without this, the root (and only the root)
  // would be served raw, bypassing the OG injection and leaking the relative
  // og:image baked into index.html. Asset paths (/assets/*, /res/*, /Signs/*)
  // are unaffected: they still resolve to files here as before.
  // Vite puts a content hash in every /assets/* filename, so those can be
  // cached for a year; everything else (res/, Signs/) keeps revalidating.
  app.use(express.static(PUBLIC, {
    index: false,
    setHeaders(res, filePath) {
      if (filePath.startsWith(path.join(PUBLIC, 'assets') + path.sep)) {
        res.set('Cache-Control', 'public, max-age=31536000, immutable');
      }
    },
  }));

  // Which paths are real client pages (dist/routes.json, emitted from
  // vue-router's table by client/vite.config.js). null for a build without
  // the manifest: then every path keeps the old 200.
  const matchSpaRoute = loadSpaRoutes(path.join(PUBLIC, 'routes.json'));

  // Rich previews (Discord/Telegram/Slack/Twitter). Crawlers don't run JS, so
  // a Vue SPA's <head> is empty for them — here we inject OG/Twitter meta tags
  // into index.html before serving. For /map/:mapUid, /mapper/:id and /maps the
  // card varies (resolved from the DB); every other route gets the default
  // site card. The origin is derived per request so og:image/og:url are
  // always absolute, which the OG spec requires and crawlers expect — important
  // because the app is mirrored across multiple domains.
  //
  // Status: a path vue-router doesn't know, and a /map or /mapper id the
  // database doesn't know, get the same index.html with HTTP 404 — the SPA
  // still boots and shows its own "not found" (NotFoundView, or the view's
  // error state), but crawlers stop indexing junk URLs as real pages.
  app.get('*path', async (req, res) => {
    const origin = `${req.protocol}://${req.get('host')}`;
    const url = origin + req.originalUrl.split('?')[0];
    const defaultCard = { title: SITE_NAME, description: SITE_DESCRIPTION, image: null, url, origin };
    const route = matchSpaRoute ? matchSpaRoute(req.path) : { pattern: null, params: {} };
    if (!route) {
      return res.status(404).type('html').send(injectOg(INDEX_HTML, defaultCard));
    }
    try {
      let og;
      let isKnown = true;
      if (route.pattern === '/map/:mapUid') {
        og = await getMapForOg(route.params.mapUid);
        isKnown = og !== null;
      } else if (route.pattern === '/mapper/:id') {
        og = await getMapperForOg(route.params.id);
        isKnown = og !== null;
      } else if (route.pattern === '/maps') {
        og = await getMapsPageForOg();
      }
      // Every other route (home, /top-mappers, admin, …): default card.
      // Routed through injectOg too so og:image/og:url are absolute.
      const data = og ? { ...og, url, origin } : defaultCard;
      res.status(isKnown ? 200 : 404).type('html').send(injectOg(INDEX_HTML, data));
    } catch (e) {
      // A DB error is not "missing": never 404 or hang on it — serve the page
      // with the default card and let the SPA load its data itself.
      console.error('og injection failed', String(e));
      res.type('html').send(injectOg(INDEX_HTML, defaultCard));
    }
  });
}

app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(500).json({ error: 'internal_error' });
});

module.exports = app;
