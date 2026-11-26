import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { fileURLToPath, pathToFileURL } from 'node:url'

// dist/routes.json: the client route patterns ('/', '/map/:mapUid', …) for
// server/app.js, which answers HTTP 404 for paths the SPA doesn't know.
// The list comes straight from src/router/routes.js, so a new route can't be
// forgotten on the server. The import goes through a runtime URL so the
// config bundler leaves routes.js alone; Node loads it as-is (the lazy
// `() => import('*.vue')` components are never called here).
function routeManifest() {
  return {
    name: 'route-manifest',
    apply: 'build',
    async generateBundle() {
      const file = fileURLToPath(new URL('./src/router/routes.js', import.meta.url))
      const { routes } = await import(pathToFileURL(file).href)
      const paths = routes.map((r) => r.path).filter((p) => !p.includes('pathMatch'))
      this.emitFile({ type: 'asset', fileName: 'routes.json', source: JSON.stringify(paths) })
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [vue(), routeManifest()],
  server: {
    proxy: {
      // server/ (Express) runs separately in dev — see server/README or
      // `npm run dev` in server/. In production the same Express app also
      // serves this client's build output, so no proxy is needed there.
      '/api': 'http://localhost:3000',
      '/auth': 'http://localhost:3000',
    },
  },
})
