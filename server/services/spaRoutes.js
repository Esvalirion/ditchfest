// Which paths the Vue client actually has a page for. The client build emits
// dist/routes.json (see client/vite.config.js) straight from vue-router's
// route table; the SPA catch-all in app.js uses it to answer HTTP 404 for
// everything else instead of a 200 with an empty-looking page.
//
// Matching follows vue-router's defaults: case-insensitive, an optional
// trailing slash, and a `:param` is one non-empty path segment.
const fs = require('fs');

function compile(pattern) {
  const parts = pattern.split('/').filter(Boolean);
  const names = [];
  const re = parts
    .map((p) => {
      if (p.startsWith(':')) {
        names.push(p.slice(1));
        return '/([^/]+)';
      }
      return '/' + p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    })
    .join('');
  return { pattern, names, re: new RegExp(`^${re || ''}/?$`, 'i') };
}

/** Reads routes.json once at boot. Returns match(path) → { pattern, params }
 *  or null, or null itself when the file is missing (a build without the
 *  manifest): then the caller keeps the old answer-200-for-everything. */
function loadSpaRoutes(file) {
  if (!fs.existsSync(file)) return null;
  const compiled = JSON.parse(fs.readFileSync(file, 'utf8')).map(compile);
  return function match(path) {
    for (const c of compiled) {
      const m = c.re.exec(path);
      if (!m) continue;
      const params = {};
      c.names.forEach((n, i) => {
        try {
          params[n] = decodeURIComponent(m[i + 1]);
        } catch {
          params[n] = m[i + 1];
        }
      });
      return { pattern: c.pattern, params };
    }
    return null;
  };
}

module.exports = { loadSpaRoutes };
