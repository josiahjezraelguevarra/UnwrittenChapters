import { Hono } from 'hono';
import { SUPPORT_EMAIL } from '../shared/contact';
import { ensureMigrations } from './migrations';
import { bibleRouter } from './routes/bible';
import { galleriesRouter, isDriveError } from './routes/galleries';
import { mediaRouter } from './routes/media';
import { statsRouter } from './routes/stats';
import type { Env } from './types';

const app = new Hono<{ Bindings: Env }>();

const isViteDev = Boolean(import.meta.env?.DEV) && !import.meta.env?.VITEST;

const APP_CSP = [
  "default-src 'self'",
  isViteDev
    ? "script-src 'self' 'unsafe-inline' https://challenges.cloudflare.com"
    : "script-src 'self' https://challenges.cloudflare.com",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com",
  "img-src 'self' data: blob:",
  "media-src 'self' blob:",
  isViteDev
    ? "connect-src 'self' ws: wss: https://challenges.cloudflare.com"
    : "connect-src 'self' https://challenges.cloudflare.com",
  "frame-src https://challenges.cloudflare.com",
  "form-action 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "frame-ancestors 'none'",
  ...(isViteDev ? [] : ['upgrade-insecure-requests'])
].join('; ');

function isSameOriginHeader(headerValue: string, expectedOrigin: string): boolean {
  try {
    return new URL(headerValue).origin === expectedOrigin;
  } catch {
    return false;
  }
}

app.use('/api/*', async (c, next) => {
  const method = c.req.method.toUpperCase();
  if (method === 'POST' || method === 'PUT' || method === 'PATCH' || method === 'DELETE') {
    const reqOrigin = new URL(c.req.url).origin;
    const origin = c.req.header('origin');
    const referer = c.req.header('referer');
    if (origin && !isSameOriginHeader(origin, reqOrigin)) {
      return c.json({ error: 'Cross-origin request blocked.', code: 'FORBIDDEN_ORIGIN' }, 403);
    }
    if (!origin && referer && !isSameOriginHeader(referer, reqOrigin)) {
      return c.json({ error: 'Cross-origin referer blocked.', code: 'FORBIDDEN_ORIGIN' }, 403);
    }
  }
  const path = c.req.path;
  if (
    !import.meta.env?.VITEST &&
    c.env?.DB &&
    path !== '/api/health' &&
    path !== '/api/config' &&
    !path.startsWith('/api/bible/')
  ) {
    await ensureMigrations(c.env.DB);
  }
  await next();
});

app.use('*', async (c, next) => {
  await next();
  c.header('X-Frame-Options', 'DENY');
  c.header('X-Content-Type-Options', 'nosniff');
  c.header('Referrer-Policy', 'no-referrer');
  c.header('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  c.header('Cross-Origin-Opener-Policy', 'same-origin');
  c.header('Cross-Origin-Resource-Policy', 'same-origin');
  if (c.req.url.startsWith('https://')) {
    c.header('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }
  if (!c.req.path.startsWith('/api/media/') && !c.res.headers.has('Content-Security-Policy')) {
    c.header('Content-Security-Policy', APP_CSP);
  }
  if (c.req.path.startsWith('/api/') || c.req.path.startsWith('/g/')) {
    c.header('X-Robots-Tag', 'noindex, nofollow');
  }
});

app.onError((err, c) => {
  if (isDriveError(err)) {
    const safeMessage =
      err.statusCode >= 500
        ? `Unable to reach Google Drive right now. Please try again shortly, or contact ${SUPPORT_EMAIL}.`
        : err.message;
    return c.json(
      { error: safeMessage, code: err.code },
      err.statusCode as 400 | 403 | 404 | 429 | 502
    );
  }
  console.error('Unhandled server error:', err instanceof Error ? err.message : 'Unknown error');
  return c.json(
    {
      error: `Unexpected server or hosting error. Please try again or contact ${SUPPORT_EMAIL}.`,
      code: 'INTERNAL_ERROR'
    },
    500
  );
});

app.get('/robots.txt', (c) => {
  const origin = new URL(c.req.url).origin;
  const body = [
    'User-agent: *',
    'Allow: /',
    'Disallow: /g/',
    'Disallow: /api/',
    `Sitemap: ${origin}/sitemap.xml`,
    ''
  ].join('\n');
  return c.text(body, 200, {
    'Content-Type': 'text/plain; charset=utf-8',
    'Cache-Control': 'public, max-age=3600'
  });
});

app.get('/sitemap.xml', (c) => {
  const origin = new URL(c.req.url).origin;
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url>
    <loc>${origin}/</loc>
    <changefreq>weekly</changefreq>
    <priority>1.0</priority>
  </url>
  <url>
    <loc>${origin}/tools</loc>
    <changefreq>monthly</changefreq>
    <priority>0.8</priority>
  </url>
  <url>
    <loc>${origin}/privacy</loc>
    <changefreq>monthly</changefreq>
    <priority>0.5</priority>
  </url>
  <url>
    <loc>${origin}/terms</loc>
    <changefreq>monthly</changefreq>
    <priority>0.5</priority>
  </url>
</urlset>
`;
  return c.text(xml, 200, {
    'Content-Type': 'application/xml; charset=utf-8',
    'Cache-Control': 'public, max-age=3600'
  });
});

app.get('/api/health', (c) => c.json({ ok: true }));
app.route('/api', bibleRouter);
app.route('/api', galleriesRouter);
app.route('/api', mediaRouter);
app.route('/api', statsRouter);

app.all('/api/*', (c) => c.json({ error: 'API route not found.' }, 404));

const STATIC_ASSET_PREFIXES = ['/assets/', '/icons/', '/photos/', '/qr/'];
const STATIC_ROOT_FILES = new Set([
  '/logo.png',
  '/logo.svg',
  '/og-cover.png',
  '/manifest.webmanifest',
  '/favicon.ico'
]);

const DOTFILE_SEGMENT_RE = /(^|\/)\.(?!well-known(\/|$))/i;
const WORDPRESS_PROBE_RE =
  /(^|\/)(wp-admin|wp-login|wp-content|wp-includes|wp-json|wp-config|xmlrpc\.php|wordpress)(\/|$|\.)/i;
const SENSITIVE_EXT_RE =
  /\.(php|phtml|asp|aspx|jsp|cgi|env|sql|bak|old|orig|swp|ini|yml|yaml|toml|pem|key|p12|log|dist|sh)$/i;
const SCANNER_PREFIX_RE =
  /^\/(cgi-bin|phpmyadmin|pma|vendor|actuator|_profiler|telescope|debug|phpinfo|server-status|server-info|metrics|swagger|graphql|console|admin|config|backup|secrets|aws)(\/|$)/i;

function isVulnerabilityProbePath(pathname: string): boolean {
  let decoded = pathname;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    decoded = pathname;
  }

  for (const candidate of [pathname, decoded]) {
    const lower = candidate.toLowerCase();
    if (
      DOTFILE_SEGMENT_RE.test(lower) ||
      WORDPRESS_PROBE_RE.test(lower) ||
      SENSITIVE_EXT_RE.test(lower)
    ) {
      return true;
    }
    if (!lower.startsWith('/g/') && !lower.startsWith('/api/') && SCANNER_PREFIX_RE.test(lower)) {
      return true;
    }
  }
  return false;
}

function isKnownSpaRoute(pathname: string): boolean {
  if (pathname === '/' || pathname === '') return true;
  if (/^\/(tools|privacy|terms)\/?$/.test(pathname)) return true;
  if (/^\/g\/[a-zA-Z0-9_-]+\/?$/.test(pathname)) return true;
  if (/^\/g\/[a-zA-Z0-9_-]+\/manage\/?$/.test(pathname)) return true;
  if (/^\/g\/[a-zA-Z0-9_-]+\/view\/[a-zA-Z0-9_-]+\/?$/.test(pathname)) return true;
  return false;
}

function isStaticAssetPath(pathname: string): boolean {
  return (
    STATIC_ROOT_FILES.has(pathname) ||
    STATIC_ASSET_PREFIXES.some((prefix) => pathname.startsWith(prefix))
  );
}

// Fallback to Cloudflare Static Assets SPA for frontend routes (/g/:slug, etc.)
app.get('*', async (c) => {
  const pathname = c.req.path;
  if (isVulnerabilityProbePath(pathname)) {
    return c.text('Not Found', 404);
  }
  if (!c.env.ASSETS) {
    return c.text('Not found', 404);
  }
  if (isViteDev || isStaticAssetPath(pathname)) {
    return c.env.ASSETS.fetch(c.req.raw);
  }

  const indexReq = new Request(new URL('/', c.req.url), {
    method: 'GET',
    headers: { Accept: 'text/html' }
  });
  const assetRes = await c.env.ASSETS.fetch(indexReq);
  if (isKnownSpaRoute(pathname)) {
    return assetRes;
  }
  return new Response(assetRes.body, {
    status: 404,
    headers: assetRes.headers
  });
});

export default app;
