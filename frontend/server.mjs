import http from 'node:http'
import { readFileSync } from 'node:fs'
import compression from 'compression'
import handler from 'serve-handler'
import { recordPages } from './seo.mjs'

/**
 * Serves the built app the way `serve -s dist` did - same serve-handler, same
 * dist/serve.json, every unknown path falling back to index.html - plus one
 * route `serve` cannot do: /sitemap-data.xml, fetched from the backend so the
 * data sitemap lives on this domain, as Search Console requires. Pages of a
 * league, season, team and so on go through seo.mjs, which redirects old
 * addresses and writes a season into its page.
 *
 * Only the embedded widget (/embed/...) may be shown inside other websites;
 * every other page refuses to be framed, so no one can lay the app under a
 * fake page and trick a signed-in user into clicking (clickjacking).
 * public/.htaccess does the same on Apache hosting; keep the two in step.
 */

const PUBLIC = 'dist'
const PORT = Number(process.env.PORT || 3000)
const API_URL = (process.env.API_URL || process.env.VITE_API_URL || '').replace(/\/+$/, '')

const config = {
  ...JSON.parse(readFileSync(`${PUBLIC}/serve.json`, 'utf8')),
  public: PUBLIC,
  etag: true,
  rewrites: [{ source: '**', destination: '/index.html' }],
}

async function dataSitemap(res) {
  try {
    const upstream = await fetch(`${API_URL}/sitemap.xml`)
    const body = await upstream.text()
    res.writeHead(upstream.status, {
      'Content-Type': upstream.headers.get('content-type') ?? 'application/xml',
      'Cache-Control': upstream.headers.get('cache-control') ?? 'public, max-age=3600',
    })
    res.end(body)
  } catch (error) {
    console.error('Sitemap proxy error:', error)
    res.writeHead(502, { 'Content-Type': 'text/plain' })
    res.end('Sitemap unavailable')
  }
}

// The widget's own page. serve-handler would hand a rewrite to embed.html on
// to the '**' fallback as well, so widget paths are answered here directly.
const embedHtml = readFileSync(`${PUBLIC}/embed.html`)

const recordPage = recordPages({
  html: readFileSync(`${PUBLIC}/index.html`, 'utf8'),
  texts: JSON.parse(readFileSync(`${PUBLIC}/seo.json`, 'utf8')),
  api: API_URL,
  site: (process.env.SITE_URL || 'https://atm-online.cz').replace(/\/+$/, ''),
})

const compress = compression()

function badRequest(res) {
  if (!res.headersSent) res.writeHead(400, { 'Content-Type': 'text/plain' })
  res.end('Bad request')
}

// Null for an address that cannot be read. `new URL` throws on some ("//"), and
// an error thrown here would stop the server for everyone.
function pathnameOf(req) {
  // Several leading slashes would read the first part as a host name.
  req.url = (req.url ?? '/').replace(/^[/\\]+/, '/')
  try {
    return new URL(req.url, 'http://localhost').pathname
  } catch {
    return null
  }
}

http
  .createServer((req, res) => {
    compress(req, res, async () => {
      const pathname = pathnameOf(req)
      if (pathname === null) {
        badRequest(res)
        return
      }
      if (/^\/embed[/.]/.test(pathname)) {
        res.setHeader('Content-Security-Policy', 'frame-ancestors *')
        if (pathname.startsWith('/embed/')) {
          res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache' })
          res.end(embedHtml)
          return
        }
      } else {
        res.setHeader('Content-Security-Policy', "frame-ancestors 'self'")
        res.setHeader('X-Frame-Options', 'SAMEORIGIN')
      }
      if (pathname === '/sitemap-data.xml') {
        void dataSitemap(res)
        return
      }
      const page = await recordPage(pathname, req)
      if (page?.location) {
        // Permanent for search engines. Browsers ask again each time: a record
        // can be renamed back, or hidden and reached by its id once more.
        res.writeHead(301, { Location: page.location, 'Cache-Control': 'no-cache' })
        res.end()
        return
      }
      if (page) {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache', Vary: 'Accept-Language' })
        res.end(page.html)
        return
      }
      handler(req, res, config).catch((error) => {
        console.error('Static file error:', error)
        badRequest(res)
      })
    })
  })
  .listen(PORT, () => {
    console.log(`Serving ${PUBLIC} on port ${PORT}`)
  })
