import http from 'node:http'
import { readdirSync, readFileSync } from 'node:fs'
import compression from 'compression'
import handler from 'serve-handler'
import { pageServer } from './seo.mjs'

/**
 * Serves the built app: files from dist through serve-handler, with the headers
 * in dist/serve.json, and every other address through seo.mjs, which writes
 * into the page what search engines need, redirects old addresses and answers
 * 404 where the app has no page. /sitemap-data.xml is fetched from the backend
 * so the data sitemap lives on this domain, as Search Console requires.
 *
 * Only the embedded widget (/embed/...) may be shown inside other websites;
 * every other page refuses to be framed, so no one can lay the app under a
 * fake page and trick a signed-in user into clicking (clickjacking).
 * public/.htaccess does the same on Apache hosting; keep the two in step.
 */

/**
 * On every answer. In turn: browsers come back over HTTPS only; a file is only
 * what its type says it is; other websites learn which site a visitor came
 * from, not which page (some addresses hold a personal key); no page, nor
 * anything in it, may ask for the camera, the microphone or the position.
 */
const SECURITY_HEADERS = {
  'Strict-Transport-Security': 'max-age=31536000',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
}

const PUBLIC = 'dist'
const PORT = Number(process.env.PORT || 3000)
const API_URL = (process.env.API_URL || process.env.VITE_API_URL || '').replace(/\/+$/, '')

const config = {
  ...JSON.parse(readFileSync(`${PUBLIC}/serve.json`, 'utf8')),
  public: PUBLIC,
  etag: true,
  // Off, or /embed.html would be sent on to /embed, and the service worker
  // could not store it.
  cleanUrls: false,
}

const files = new Set(
  readdirSync(PUBLIC, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => `${entry.parentPath.replaceAll('\\', '/')}/${entry.name}`.slice(PUBLIC.length))
)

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

// The app's page with nothing written into it. The service worker keeps this
// one and opens every address with it, so it must not describe any of them.
const shell = readFileSync(`${PUBLIC}/index.html`, 'utf8')
const SITE_URL = (process.env.SITE_URL || 'https://atm-online.cz').replace(/\/+$/, '')

const pageAt = pageServer({
  html: shell,
  seo: JSON.parse(readFileSync(`${PUBLIC}/seo.json`, 'utf8')),
  api: API_URL,
  site: SITE_URL,
})

const compress = compression()

function badRequest(res) {
  if (!res.headersSent) res.writeHead(400, { 'Content-Type': 'text/plain' })
  res.end('Bad request')
}

function sendPage(res, status, html) {
  res.writeHead(status, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache', Vary: 'Accept-Language' })
  res.end(html)
}

// Null for an address that cannot be read. `new URL` throws on some ("//"), and
// an error thrown here would stop the server for everyone.
function pathnameOf(req) {
  // Several leading slashes would read the first part as a host name.
  req.url = (req.url ?? '/').replace(/^[/\\]+/, '/')
  // E-mails sent before January 2027 have their logo at this address.
  if (req.url === '/assets/logo-full-CODeYc4u.png') req.url = '/logo-full.png'
  try {
    return new URL(req.url, 'http://localhost').pathname
  } catch {
    return null
  }
}

http
  .createServer((req, res) => {
    for (const [name, value] of Object.entries(SECURITY_HEADERS)) res.setHeader(name, value)
    compress(req, res, async () => {
      const pathname = pathnameOf(req)
      if (pathname === null) {
        badRequest(res)
        return
      }
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        res.writeHead(405, { Allow: 'GET, HEAD' })
        res.end()
        return
      }
      if (req.headers.host?.startsWith('www.')) {
        res.writeHead(301, { Location: `${SITE_URL}${req.url}` })
        res.end()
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
        res.setHeader('Content-Security-Policy', "frame-ancestors 'self'; base-uri 'self'; object-src 'none'")
        res.setHeader('X-Frame-Options', 'SAMEORIGIN')
      }
      if (pathname === '/sitemap-data.xml') {
        void dataSitemap(res)
        return
      }
      if (pathname === '/index.html') {
        sendPage(res, 200, shell)
        return
      }
      if (files.has(pathname)) {
        handler(req, res, config).catch((error) => {
          console.error('Static file error:', error)
          badRequest(res)
        })
        return
      }
      const page = await pageAt(pathname, req)
      if (page.location) {
        // Permanent for search engines. Browsers ask again each time: a record
        // can be renamed back, or hidden and reached by its id once more.
        res.writeHead(301, { Location: page.location, 'Cache-Control': 'no-cache' })
        res.end()
        return
      }
      sendPage(res, page.status, page.html)
    })
  })
  .listen(PORT, () => {
    console.log(`Serving ${PUBLIC} on port ${PORT}`)
  })
