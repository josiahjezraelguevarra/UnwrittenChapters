import type {
  AppPublicConfig,
  GalleryCaptionMode,
  GalleryCardRadius,
  GalleryCardStyle,
  GalleryFolder,
  GalleryFontPreset,
  GalleryGridGap,
  GalleryHeroStyle,
  GalleryLayout,
  GalleryTheme,
  GalleryViewResponse,
  MediaItem,
  PublicGalleryConfig,
  RecentGalleryEntry,
  RecordVisitResponse,
  SiteStatsResponse
} from '../../shared/types';
import { canUsePreferenceStorage } from './cookieConsent';

const VISITOR_KEY = 'uc_visitor_id';
const RECENT_KEY = 'uc_recent_galleries';
const VISIT_RECORDED_KEY = 'uc_visit_recorded';
const VISIT_SESSION_KEY = 'uc_visit_recorded_session';

export class ApiError extends Error {
  status: number;
  code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

async function parseJson<T>(res: Response): Promise<T> {
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    throw new ApiError(
      typeof data.error === 'string' ? data.error : `Request failed (${res.status})`,
      res.status,
      typeof data.code === 'string' ? data.code : undefined
    );
  }
  return data as T;
}

export function getOrCreateVisitorId(): string {
  try {
    const existing = localStorage.getItem(VISITOR_KEY);
    if (existing && /^[a-zA-Z0-9_-]{8,64}$/.test(existing)) {
      return existing;
    }
    const generated = crypto.randomUUID().replace(/-/g, '');
    if (canUsePreferenceStorage()) {
      localStorage.setItem(VISITOR_KEY, generated);
    }
    return generated;
  } catch {
    return 'anonymous_visitor';
  }
}

export function getRecentGalleries(): RecentGalleryEntry[] {
  try {
    const raw = localStorage.getItem(RECENT_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as RecentGalleryEntry[];
    if (!Array.isArray(parsed)) return [];
    return parsed.map((entry) => ({
      ...entry,
      managePath: typeof entry.managePath === 'string' ? entry.managePath.split('#')[0] : `/g/${entry.slug}/manage`
    }));
  } catch {
    return [];
  }
}

export function saveRecentGallery(entry: RecentGalleryEntry): void {
  if (!canUsePreferenceStorage()) return;
  try {
    // Never persist secret #manageToken fragments in localStorage
    const sanitizedEntry: RecentGalleryEntry = {
      ...entry,
      managePath: entry.managePath.split('#')[0]
    };
    const current = getRecentGalleries().filter((g) => g.slug !== sanitizedEntry.slug);
    const updated = [sanitizedEntry, ...current].slice(0, 12);
    localStorage.setItem(RECENT_KEY, JSON.stringify(updated));
  } catch {
    // Ignore storage quota issues
  }
}

export function removeRecentGallery(slug: string): void {
  try {
    const updated = getRecentGalleries().filter((g) => g.slug !== slug);
    localStorage.setItem(RECENT_KEY, JSON.stringify(updated));
  } catch {
    // Ignore
  }
}

export async function fetchAppConfig(): Promise<AppPublicConfig> {
  const res = await fetch('/api/config');
  return parseJson<AppPublicConfig>(res);
}

export interface CreateGalleryPayload {
  driveUrl?: string;
  driveUrls?: string[];
  title?: string;
  description?: string;
  brandName?: string;
  brandUrl?: string;
  layout?: GalleryLayout;
  theme?: GalleryTheme;
  fontPreset?: GalleryFontPreset;
  accentColor?: string;
  backgroundColor?: string;
  surfaceColor?: string;
  textColor?: string;
  heroStyle?: GalleryHeroStyle;
  cardStyle?: GalleryCardStyle;
  captionMode?: GalleryCaptionMode;
  gridGap?: GalleryGridGap;
  cardRadius?: GalleryCardRadius;
  password?: string;
  expiresInDays?: number | null;
  allowDownload?: boolean;
  allowLikes?: boolean;
  autoSync?: boolean;
  customSlug?: string;
  turnstileToken?: string;
}

export interface CreateGalleryResponse {
  slug: string;
  sharePath: string;
  managePath: string;
  gallery: PublicGalleryConfig;
  truncated: boolean;
}

export async function createGallery(payload: CreateGalleryPayload): Promise<CreateGalleryResponse> {
  const res = await fetch('/api/galleries', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  return parseJson<CreateGalleryResponse>(res);
}

export async function fetchGalleryView(slug: string): Promise<GalleryViewResponse> {
  const res = await fetch(`/api/galleries/${encodeURIComponent(slug)}`, {
    credentials: 'same-origin',
    headers: { 'X-Visitor-Id': getOrCreateVisitorId() }
  });
  return parseJson<GalleryViewResponse>(res);
}

export async function unlockGallery(slug: string, password: string): Promise<void> {
  const res = await fetch(`/api/galleries/${encodeURIComponent(slug)}/unlock`, {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ password })
  });
  await parseJson<{ unlocked: boolean }>(res);
}

export async function toggleLike(
  slug: string,
  fileId: string
): Promise<{ liked: boolean; count: number }> {
  const res = await fetch(`/api/galleries/${encodeURIComponent(slug)}/likes`, {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ fileId, visitorId: getOrCreateVisitorId() })
  });
  return parseJson<{ liked: boolean; count: number }>(res);
}

export interface ManageGalleryResponse {
  gallery: PublicGalleryConfig;
  driveFolderId: string;
  driveSources?: string[];
  items: MediaItem[];
  folders: GalleryFolder[];
  likeCounts: Record<string, number>;
}

export async function exchangeManageSession(slug: string, token: string): Promise<void> {
  const res = await fetch(`/api/galleries/${encodeURIComponent(slug)}/manage/session`, {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token })
  });
  await parseJson<{ authenticated: boolean }>(res);
}

export async function rotateManageToken(slug: string): Promise<{ managePath: string }> {
  const res = await fetch(`/api/galleries/${encodeURIComponent(slug)}/manage/rotate-token`, {
    method: 'POST',
    credentials: 'same-origin'
  });
  return parseJson<{ managePath: string }>(res);
}

export async function fetchManageGallery(
  slug: string,
  adminToken?: string
): Promise<ManageGalleryResponse> {
  const headers: Record<string, string> = {};
  if (adminToken) headers.Authorization = `Bearer ${adminToken}`;
  const res = await fetch(`/api/galleries/${encodeURIComponent(slug)}/manage`, {
    credentials: 'same-origin',
    headers
  });
  return parseJson<ManageGalleryResponse>(res);
}

export async function updateManageGallery(
  slug: string,
  patch: Record<string, unknown>,
  adminToken?: string
): Promise<{
  gallery: PublicGalleryConfig;
  items?: MediaItem[];
  folders?: GalleryFolder[];
  driveSources?: string[];
}> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (adminToken) headers.Authorization = `Bearer ${adminToken}`;
  const res = await fetch(`/api/galleries/${encodeURIComponent(slug)}/manage`, {
    method: 'PATCH',
    credentials: 'same-origin',
    headers,
    body: JSON.stringify(patch)
  });
  return parseJson(res);
}

export async function syncGalleryDrive(
  slug: string,
  adminToken?: string
): Promise<{
  itemCount: number;
  syncedAt: number;
  truncated: boolean;
  items: MediaItem[];
  folders: GalleryFolder[];
}> {
  const headers: Record<string, string> = {};
  if (adminToken) headers.Authorization = `Bearer ${adminToken}`;
  const res = await fetch(`/api/galleries/${encodeURIComponent(slug)}/sync`, {
    method: 'POST',
    credentials: 'same-origin',
    headers
  });
  return parseJson(res);
}

export async function deleteGallery(slug: string, adminToken?: string): Promise<void> {
  const headers: Record<string, string> = {};
  if (adminToken) headers.Authorization = `Bearer ${adminToken}`;
  const res = await fetch(`/api/galleries/${encodeURIComponent(slug)}`, {
    method: 'DELETE',
    credentials: 'same-origin',
    headers
  });
  await parseJson<{ deleted: boolean }>(res);
}

export async function reportGallery(
  slug: string,
  reason: string,
  details: string,
  turnstileToken?: string
): Promise<void> {
  const res = await fetch(`/api/galleries/${encodeURIComponent(slug)}/report`, {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ reason, details, turnstileToken })
  });
  await parseJson<{ reported: boolean }>(res);
}

export interface BibleVerseResponse {
  reference: string;
  text: string;
  translation: 'ESV';
  source?: 'curated' | 'api' | 'fallback';
}

export async function fetchRandomBibleVerse(
  signal?: AbortSignal,
  excludeRef?: string
): Promise<BibleVerseResponse> {
  const qs = excludeRef ? `?exclude=${encodeURIComponent(excludeRef)}` : '';
  const res = await fetch(`/api/bible/random${qs}`, { signal, cache: 'no-store' });
  return parseJson<BibleVerseResponse>(res);
}

export function mediaThumbUrl(slug: string, fileId: string, width = 800): string {
  return `/api/media/${encodeURIComponent(slug)}/${encodeURIComponent(fileId)}?variant=thumb&w=${width}`;
}

export function mediaFullUrl(slug: string, fileId: string, download = false): string {
  return `/api/media/${encodeURIComponent(slug)}/${encodeURIComponent(fileId)}?variant=full${
    download ? '&download=1' : ''
  }`;
}

export async function fetchSiteStats(signal?: AbortSignal): Promise<SiteStatsResponse> {
  const res = await fetch('/api/stats', { signal });
  return parseJson<SiteStatsResponse>(res);
}

let inFlightVisitPromise: Promise<RecordVisitResponse | null> | null = null;

function hasRecordedVisitFlag(): boolean {
  try {
    if (canUsePreferenceStorage() && localStorage.getItem(VISIT_RECORDED_KEY) === '1') {
      return true;
    }
    if (sessionStorage.getItem(VISIT_SESSION_KEY) === '1') {
      return true;
    }
  } catch {
    // Ignore storage access errors
  }
  return false;
}

function markVisitRecordedFlag(): void {
  try {
    sessionStorage.setItem(VISIT_SESSION_KEY, '1');
    if (canUsePreferenceStorage()) {
      localStorage.setItem(VISIT_RECORDED_KEY, '1');
    }
  } catch {
    // Ignore storage access errors
  }
}

export function ensureSiteVisitRecorded(): Promise<RecordVisitResponse | null> {
  if (hasRecordedVisitFlag()) {
    return Promise.resolve(null);
  }
  if (inFlightVisitPromise) {
    return inFlightVisitPromise;
  }

  const allowPreferences = canUsePreferenceStorage();
  const payload = allowPreferences ? { visitorId: getOrCreateVisitorId() } : {};

  inFlightVisitPromise = fetch('/api/stats/visit', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  })
    .then((res) => parseJson<RecordVisitResponse>(res))
    .then((data) => {
      markVisitRecordedFlag();
      return data;
    })
    .catch(() => null)
    .finally(() => {
      inFlightVisitPromise = null;
    });

  return inFlightVisitPromise;
}
