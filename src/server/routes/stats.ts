import { Hono } from 'hono';
import type { RecordVisitResponse, SiteStatsResponse } from '../../shared/types';
import { sha256Hex } from '../crypto';
import { isValidVisitorId, readBoundedJsonObject } from '../security';
import { checkEdgeRateLimit } from '../storage';
import type { Env } from '../types';

export const statsRouter = new Hono<{ Bindings: Env }>();

const STATS_SINCE_LABEL = 'December 2026';
const STATS_CACHE_TTL_MS = 30_000;
const ALLOWED_VISIT_KEYS = new Set(['visitorId']);
const BOT_UA_RE =
  /(?:bot|crawler|spider)\b|\b(?:slurp|bingpreview|facebookexternalhit|whatsapp|headlesschrome|lighthouse|curl|wget|python-requests|go-http-client|axios|node-fetch)\b/i;

const isolateStatsCache = new WeakMap<
  D1Database,
  { data: SiteStatsResponse; expiresAt: number }
>();

export function invalidateStatsCache(db: D1Database): void {
  isolateStatsCache.delete(db);
}

function getClientIp(c: { req: { header: (name: string) => string | undefined } }): string {
  return c.req.header('cf-connecting-ip')?.trim() || 'unknown';
}

async function queryTotalVisitors(db: D1Database): Promise<number> {
  try {
    const row = await db
      .prepare('SELECT COUNT(*) AS total_visitors FROM site_visitors')
      .first<{ total_visitors: number }>();
    return Number(row?.total_visitors ?? 0);
  } catch {
    // Graceful fallback if migration 0006_site_stats.sql has not been applied yet
    return 0;
  }
}

async function querySiteStats(db: D1Database): Promise<SiteStatsResponse> {
  const now = Date.now();
  const [galleryRow, likesRow, totalVisitors] = await Promise.all([
    db
      .prepare(
        `SELECT
          COUNT(CASE WHEN status = 'active' AND (expires_at IS NULL OR expires_at > ?1) THEN 1 END) AS active_galleries,
          COALESCE(SUM(CASE WHEN status != 'blocked' THEN view_count ELSE 0 END), 0) AS total_views
         FROM galleries`
      )
      .bind(now)
      .first<{ active_galleries: number; total_views: number }>(),
    db
      .prepare(
        `SELECT COUNT(*) AS total_favorites
         FROM likes l
         INNER JOIN galleries g ON g.id = l.gallery_id
         WHERE g.status != 'blocked'`
      )
      .first<{ total_favorites: number }>(),
    queryTotalVisitors(db)
  ]);

  return {
    activeGalleries: Number(galleryRow?.active_galleries ?? 0),
    totalViews: Number(galleryRow?.total_views ?? 0),
    totalFavorites: Number(likesRow?.total_favorites ?? 0),
    totalVisitors,
    since: STATS_SINCE_LABEL
  };
}

statsRouter.get('/stats', async (c) => {
  const ip = getClientIp(c);
  if (!checkEdgeRateLimit(`rl:stats:get:${ip}`, 120, 60)) {
    return c.json({ error: 'Too many requests. Please slow down.', code: 'RATE_LIMITED' }, 429);
  }

  c.header('Cache-Control', 'public, max-age=30, stale-while-revalidate=60');

  const now = Date.now();
  const cached = isolateStatsCache.get(c.env.DB);
  if (cached && cached.expiresAt > now) {
    return c.json(cached.data);
  }

  const data = await querySiteStats(c.env.DB);
  isolateStatsCache.set(c.env.DB, {
    data,
    expiresAt: now + STATS_CACHE_TTL_MS
  });

  return c.json(data);
});

statsRouter.post('/stats/visit', async (c) => {
  c.header('Cache-Control', 'private, no-store');

  const ip = getClientIp(c);
  if (!checkEdgeRateLimit(`rl:stats:visit:${ip}`, 30, 300)) {
    return c.json({ error: 'Too many requests. Please slow down.', code: 'RATE_LIMITED' }, 429);
  }

  const ua = (c.req.header('user-agent') || '').trim();
  if (ua && BOT_UA_RE.test(ua)) {
    const totalVisitors = await queryTotalVisitors(c.env.DB);
    return c.json<RecordVisitResponse>({ counted: false, totalVisitors });
  }

  let validVisitorId = '';
  const contentLengthHeader = c.req.header('content-length');
  const hasContentTypeJson = (c.req.header('content-type') || '').includes('application/json');
  if (hasContentTypeJson || (contentLengthHeader && Number(contentLengthHeader) > 0)) {
    const parsed = await readBoundedJsonObject(c, ALLOWED_VISIT_KEYS, 1024);
    if (!parsed.ok) return parsed.response;
    const rawVisitorId =
      typeof parsed.data.visitorId === 'string' ? parsed.data.visitorId.trim() : '';
    if (rawVisitorId) {
      if (!isValidVisitorId(rawVisitorId)) {
        return c.json({ error: 'Invalid visitor identifier.', code: 'INVALID_INPUT' }, 400);
      }
      validVisitorId = rawVisitorId;
    }
  }

  const salt = c.env.COOKIE_SIGNING_SECRET?.trim() || 'uc-public-stats-v1';
  const identity = validVisitorId ? `vid:${validVisitorId}` : `anon:${ip}|${ua.slice(0, 160)}`;
  const visitorHash = await sha256Hex(`uc-visitor-v1:${salt}:${identity}`);

  let counted = false;
  let totalVisitors = 0;
  try {
    const insertRes = await c.env.DB.prepare(
      'INSERT OR IGNORE INTO site_visitors (visitor_hash, first_seen_at) VALUES (?1, ?2)'
    )
      .bind(visitorHash, Date.now())
      .run();
    counted = Number(insertRes.meta?.changes ?? 0) > 0;
    if (counted) {
      invalidateStatsCache(c.env.DB);
    }
    totalVisitors = await queryTotalVisitors(c.env.DB);
  } catch {
    // Graceful fallback if migration 0006_site_stats.sql has not been applied yet
    counted = false;
    totalVisitors = 0;
  }

  return c.json<RecordVisitResponse>({ counted, totalVisitors });
});
