import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  Check,
  Copy,
  Heart,
  KeyRound,
  Lock,
  Palette,
  Share2,
  ShieldCheck,
  SlidersHorizontal,
  X
} from 'lucide-react';
import type {
  GalleryCaptionMode,
  GalleryCardRadius,
  GalleryCardStyle,
  GalleryFontPreset,
  GalleryGridGap,
  GalleryHeroStyle,
  GalleryLayout,
  GalleryTheme,
  MediaItem,
  PublicGalleryConfig
} from '../../shared/types';
import { sanitizeHexColor, type GalleryPalettePreset } from '../../shared/customization';
import { ConfirmDeleteModal } from '../components/ConfirmDeleteModal';
import type { CustomSelectOption } from '../components/CustomSelect';
import type { GalleryStyleValues } from '../components/GalleryStyleControls';
import { GallerySurface, type MediaFilter } from '../components/GallerySurface';
import { PhotoLightboxModal } from '../components/PhotoLightboxModal';
import { QrShareModal } from '../components/QrShareModal';
import { StatusErrorPage } from '../components/StatusErrorPage';
import { SupportErrorAlert } from '../components/SupportErrorAlert';
import {
  ManageGlassDock,
  type ManagePanelId
} from '../components/manage/ManageGlassDock';
import {
  ManageGlassDrawer,
  type ManageDrawerSide
} from '../components/manage/ManageGlassDrawer';
import {
  AccessPanel,
  DesignPanel,
  DetailsPanel,
  FavoritesPanel,
  SharePanel
} from '../components/manage/ManagePanels';
import { EXPIRY_SELECT_OPTIONS } from '../config/galleryOptions';
import {
  ApiError,
  deleteGallery,
  exchangeManageSession,
  fetchManageGallery,
  mediaThumbUrl,
  removeRecentGallery,
  rotateManageToken,
  syncGalleryDrive,
  updateManageGallery,
  type ManageGalleryResponse
} from '../lib/api';
import { canUsePreferenceStorage } from '../lib/cookieConsent';
import { usePageSeo } from '../lib/seo';

const MANAGE_DRAWER_SIDE_KEY = 'uc_manage_drawer_side';

function loadInitialDrawerSide(): ManageDrawerSide {
  try {
    return localStorage.getItem(MANAGE_DRAWER_SIDE_KEY) === 'left' ? 'left' : 'right';
  } catch {
    return 'right';
  }
}

interface ManagePageProps {
  slug: string;
  appName?: string;
  feedbackFormUrl?: string;
  reportFormUrl?: string;
  onOpenDonate?: () => void;
  onNavigate: (path: string) => void;
}

const PANEL_META: Record<
  ManagePanelId,
  { title: string; subtitle: string; Icon: typeof Palette; showFormFooter: boolean }
> = {
  design: {
    title: 'Design',
    subtitle: 'Layout, palette, framing & typography',
    Icon: Palette,
    showFormFooter: true
  },
  details: {
    title: 'Details',
    subtitle: 'Title, cover photo, branding & Drive links',
    Icon: SlidersHorizontal,
    showFormFooter: true
  },
  access: {
    title: 'Access & Privacy',
    subtitle: 'Permissions, password, expiry & security',
    Icon: Lock,
    showFormFooter: true
  },
  favorites: {
    title: 'Client Favorites',
    subtitle: 'Review picks & export for Lightroom',
    Icon: Heart,
    showFormFooter: false
  },
  share: {
    title: 'Share & Status',
    subtitle: 'Links, QR print card & Drive sync',
    Icon: Share2,
    showFormFooter: false
  }
};

export function ManagePage({
  slug,
  appName = 'UnwrittenChapters',
  feedbackFormUrl,
  reportFormUrl,
  onOpenDonate,
  onNavigate
}: ManagePageProps) {
  const initialHashToken = window.location.hash.replace(/^#/, '').trim();
  const initialCreated =
    new URLSearchParams(window.location.search).get('created') === '1';

  // Kept in memory only for the current view — never written to localStorage
  const [sessionManageToken, setSessionManageToken] = useState<string>(initialHashToken);
  const [authRequired, setAuthRequired] = useState(false);
  const [tokenInput, setTokenInput] = useState('');
  const [authenticating, setAuthenticating] = useState(false);
  const [authError, setAuthError] = useState('');
  const [justCreated, setJustCreated] = useState(initialCreated);
  const [rotatingToken, setRotatingToken] = useState(false);

  useEffect(() => {
    // Scrub secret manage token & created flag from URL bar & history after reading
    if (window.location.hash || window.location.search) {
      window.history.replaceState(null, '', window.location.pathname);
    }
  }, []);

  const [data, setData] = useState<ManageGalleryResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');
  const toastTimerRef = useRef<number | null>(null);

  const [title, setTitle] = useState('');

  usePageSeo({
    title: title ? `Manage ${title} — ${appName}` : `Manage Gallery — ${appName}`,
    description: 'Manage gallery settings, theme customization, password lock, and client favorites.',
    robots: 'noindex, nofollow',
    canonicalPath: null
  });

  const [description, setDescription] = useState('');
  const [brandName, setBrandName] = useState('');
  const [brandUrl, setBrandUrl] = useState('');
  const [layout, setLayout] = useState<GalleryLayout>('masonry');
  const [theme, setTheme] = useState<GalleryTheme>('light');
  const [fontPreset, setFontPreset] = useState<GalleryFontPreset>('sans');
  const [accentColor, setAccentColor] = useState('');
  const [backgroundColor, setBackgroundColor] = useState('');
  const [surfaceColor, setSurfaceColor] = useState('');
  const [textColor, setTextColor] = useState('');
  const [heroStyle, setHeroStyle] = useState<GalleryHeroStyle>('fullscreen');
  const [cardStyle, setCardStyle] = useState<GalleryCardStyle>('clean');
  const [captionMode, setCaptionMode] = useState<GalleryCaptionMode>('hover');
  const [gridGap, setGridGap] = useState<GalleryGridGap>('normal');
  const [cardRadius, setCardRadius] = useState<GalleryCardRadius>('rounded');
  const [coverFileId, setCoverFileId] = useState<string>('');
  const [allowDownload, setAllowDownload] = useState(true);
  const [allowLikes, setAllowLikes] = useState(true);
  const [autoSync, setAutoSync] = useState(true);
  const [driveSources, setDriveSources] = useState<string[]>([]);
  const [savedDriveSources, setSavedDriveSources] = useState<string[]>([]);
  const [newPassword, setNewPassword] = useState('');
  const [clearPassword, setClearPassword] = useState(false);
  const [expiryAction, setExpiryAction] = useState<string>('');

  const [saving, setSaving] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [copiedShare, setCopiedShare] = useState(false);
  const [copiedManage, setCopiedManage] = useState(false);
  const [copiedLightroom, setCopiedLightroom] = useState(false);

  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [qrOpen, setQrOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [lightboxPhotoId, setLightboxPhotoId] = useState<string | null>(null);

  const [previewFilter, setPreviewFilter] = useState<MediaFilter>('all');
  const [previewFolderPath, setPreviewFolderPath] = useState<string>('__ALL__');
  const [searchQuery, setSearchQuery] = useState('');
  const [previewViewport, setPreviewViewport] = useState<'desktop' | 'mobile'>('desktop');
  const [activePanel, setActivePanel] = useState<ManagePanelId | null>(null);
  const [drawerSide, setDrawerSide] = useState<ManageDrawerSide>(loadInitialDrawerSide);
  const [designSection, setDesignSection] = useState<'layout' | 'colors' | 'framing'>('layout');
  const [dockCollapsed, setDockCollapsed] = useState(false);

  const handleChangeDrawerSide = useCallback((nextSide: ManageDrawerSide) => {
    setDrawerSide(nextSide);
    if (canUsePreferenceStorage()) {
      try {
        localStorage.setItem(MANAGE_DRAWER_SIDE_KEY, nextSide);
      } catch {
        // Ignore storage errors
      }
    }
  }, []);

  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      setToast('');
      toastTimerRef.current = null;
    }, 3200);
  }, []);

  const applyGalleryToForm = useCallback((g: PublicGalleryConfig) => {
    setTitle(g.title);
    setDescription(g.description);
    setBrandName(g.brandName);
    setBrandUrl(g.brandUrl);
    setLayout(g.layout);
    setTheme(g.theme);
    setFontPreset(g.fontPreset || 'sans');
    setAccentColor(g.accentColor || '');
    setBackgroundColor(g.backgroundColor || '');
    setSurfaceColor(g.surfaceColor || '');
    setTextColor(g.textColor || '');
    setHeroStyle(g.heroStyle || 'banner');
    setCardStyle(g.cardStyle || 'clean');
    setCaptionMode(g.captionMode || 'hover');
    setGridGap(g.gridGap || 'normal');
    setCardRadius(g.cardRadius || 'rounded');
    setCoverFileId(g.coverFileId || '');
    setAllowDownload(g.allowDownload);
    setAllowLikes(g.allowLikes);
    setAutoSync(g.autoSync !== false);
    setNewPassword('');
    setClearPassword(false);
    setExpiryAction('');
  }, []);

  const loadManage = useCallback(
    async (hashTokenToExchange?: string) => {
      setLoading(true);
      setError('');
      setAuthError('');
      try {
        if (hashTokenToExchange) {
          await exchangeManageSession(slug, hashTokenToExchange);
        }
        const res = await fetchManageGallery(slug);
        setAuthRequired(false);
        setData(res);
        applyGalleryToForm(res.gallery);
        const sources = res.driveSources || [];
        setDriveSources(sources);
        setSavedDriveSources(sources);
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) {
          setAuthRequired(true);
          setData(null);
        } else {
          setError(err instanceof ApiError ? err.message : 'Unable to load gallery settings.');
        }
      } finally {
        setLoading(false);
      }
    },
    [slug, applyGalleryToForm]
  );

  useEffect(() => {
    void loadManage(initialHashToken && !initialCreated ? initialHashToken : undefined);
    // Run once per slug mount using the initial URL hash if present
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug]);

  const manageExpiryOptions: CustomSelectOption<string>[] = useMemo(() => {
    const currentLabel = data?.gallery.expiresAt
      ? `Keep current (expires ${new Date(data.gallery.expiresAt).toLocaleDateString()})`
      : 'Keep current (never expires)';
    return [
      { value: '', label: currentLabel, description: 'Leave expiration unchanged' },
      ...EXPIRY_SELECT_OPTIONS.map((opt) =>
        opt.value === '' ? { ...opt, value: 'never' } : opt
      )
    ];
  }, [data?.gallery.expiresAt]);

  const coverSelectOptions: CustomSelectOption<string>[] = useMemo(() => {
    if (!data) return [];
    return data.items.slice(0, 100).map((item) => ({
      value: item.id,
      label: item.name,
      description: item.folderPath || 'Root folder',
      thumbUrl: mediaThumbUrl(slug, item.id, 120)
    }));
  }, [data, slug]);

  const likedItems = useMemo(() => {
    if (!data) return [];
    return data.items
      .filter((item) => (data.likeCounts[item.id] || 0) > 0)
      .sort((a, b) => (data.likeCounts[b.id] || 0) - (data.likeCounts[a.id] || 0));
  }, [data]);

  const previewLikedSet = useMemo(() => {
    if (!data) return new Set<string>();
    return new Set(
      Object.entries(data.likeCounts)
        .filter(([, cnt]) => cnt > 0)
        .map(([id]) => id)
    );
  }, [data]);

  const filteredItems = useMemo(() => {
    if (!data) return [];
    const q = searchQuery.trim().toLowerCase();
    return data.items.filter((item) => {
      if (previewFolderPath !== '__ALL__' && item.folderPath !== previewFolderPath) {
        return false;
      }
      if (previewFilter === 'image' && item.kind !== 'image') return false;
      if (previewFilter === 'video' && item.kind !== 'video') return false;
      if (previewFilter === 'favorites' && !previewLikedSet.has(item.id)) return false;
      if (q && !item.name.toLowerCase().includes(q) && !item.folderPath.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [data, previewFolderPath, previewFilter, previewLikedSet, searchQuery]);

  const lightboxPhotos = useMemo(
    () => filteredItems.filter((item) => item.kind === 'image'),
    [filteredItems]
  );

  const liveGallery: PublicGalleryConfig | null = useMemo(() => {
    if (!data) return null;
    return {
      ...data.gallery,
      title: title.trim() || data.gallery.title,
      description: description.trim(),
      brandName: brandName.trim(),
      brandUrl: brandUrl.trim(),
      layout,
      theme,
      fontPreset,
      accentColor: sanitizeHexColor(accentColor),
      backgroundColor: sanitizeHexColor(backgroundColor),
      surfaceColor: sanitizeHexColor(surfaceColor),
      textColor: sanitizeHexColor(textColor),
      heroStyle,
      cardStyle,
      captionMode,
      gridGap,
      cardRadius,
      coverFileId: coverFileId || data.gallery.coverFileId,
      allowDownload,
      allowLikes,
      autoSync
    };
  }, [
    data,
    title,
    description,
    brandName,
    brandUrl,
    layout,
    theme,
    fontPreset,
    accentColor,
    backgroundColor,
    surfaceColor,
    textColor,
    heroStyle,
    cardStyle,
    captionMode,
    gridGap,
    cardRadius,
    coverFileId,
    allowDownload,
    allowLikes,
    autoSync
  ]);

  const hasUnsavedChanges = useMemo(() => {
    if (!data) return false;
    const g = data.gallery;
    return (
      title !== g.title ||
      description !== g.description ||
      brandName !== g.brandName ||
      brandUrl !== g.brandUrl ||
      layout !== g.layout ||
      theme !== g.theme ||
      fontPreset !== (g.fontPreset || 'sans') ||
      sanitizeHexColor(accentColor) !== (g.accentColor || '') ||
      sanitizeHexColor(backgroundColor) !== (g.backgroundColor || '') ||
      sanitizeHexColor(surfaceColor) !== (g.surfaceColor || '') ||
      sanitizeHexColor(textColor) !== (g.textColor || '') ||
      heroStyle !== (g.heroStyle || 'banner') ||
      cardStyle !== (g.cardStyle || 'clean') ||
      captionMode !== (g.captionMode || 'hover') ||
      gridGap !== (g.gridGap || 'normal') ||
      cardRadius !== (g.cardRadius || 'rounded') ||
      (coverFileId || '') !== (g.coverFileId || '') ||
      allowDownload !== g.allowDownload ||
      allowLikes !== g.allowLikes ||
      autoSync !== (g.autoSync !== false) ||
      driveSources.map((s) => s.trim()).filter(Boolean).join('|') !== savedDriveSources.join('|') ||
      Boolean(newPassword.trim()) ||
      clearPassword ||
      expiryAction !== ''
    );
  }, [
    data,
    title,
    description,
    brandName,
    brandUrl,
    layout,
    theme,
    fontPreset,
    accentColor,
    backgroundColor,
    surfaceColor,
    textColor,
    heroStyle,
    cardStyle,
    captionMode,
    gridGap,
    cardRadius,
    coverFileId,
    allowDownload,
    allowLikes,
    autoSync,
    driveSources,
    savedDriveSources,
    newPassword,
    clearPassword,
    expiryAction
  ]);

  useEffect(() => {
    if (!hasUnsavedChanges) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [hasUnsavedChanges]);

  const resetDraft = useCallback(() => {
    if (!data) return;
    applyGalleryToForm(data.gallery);
    setDriveSources(savedDriveSources);
    showToast('Unsaved changes discarded.');
  }, [data, applyGalleryToForm, savedDriveSources, showToast]);

  const handleSave = useCallback(
    async (e?: FormEvent) => {
      e?.preventDefault();
      if (!title.trim()) {
        setActivePanel('details');
        setError('Gallery title cannot be empty.');
        return;
      }
      setSaving(true);
      setError('');
      const cleanedSources = driveSources.map((s) => s.trim()).filter(Boolean);
      const sourcesChanged = cleanedSources.join('|') !== savedDriveSources.join('|');
      try {
        const res = await updateManageGallery(slug, {
          title,
          description,
          brandName,
          brandUrl,
          layout,
          theme,
          fontPreset,
          accentColor: sanitizeHexColor(accentColor),
          backgroundColor: sanitizeHexColor(backgroundColor),
          surfaceColor: sanitizeHexColor(surfaceColor),
          textColor: sanitizeHexColor(textColor),
          heroStyle,
          cardStyle,
          captionMode,
          gridGap,
          cardRadius,
          coverFileId: coverFileId || undefined,
          allowDownload,
          allowLikes,
          autoSync,
          ...(sourcesChanged && cleanedSources.length > 0 ? { driveUrls: cleanedSources } : {}),
          ...(expiryAction === 'never'
            ? { expiresInDays: null }
            : expiryAction
              ? { expiresInDays: Number(expiryAction) }
              : {}),
          ...(clearPassword
            ? { clearPassword: true }
            : newPassword.trim()
              ? { password: newPassword.trim() }
              : {})
        });
        setData((prev) =>
          prev
            ? {
                ...prev,
                gallery: res.gallery,
                ...(res.items ? { items: res.items } : {}),
                ...(res.folders ? { folders: res.folders } : {})
              }
            : prev
        );
        if (res.driveSources) {
          setDriveSources(res.driveSources);
          setSavedDriveSources(res.driveSources);
        }
        applyGalleryToForm(res.gallery);
        showToast(
          sourcesChanged ? 'Saved & synced updated Drive folders.' : 'Gallery settings saved.'
        );
      } catch (err) {
        setError(err instanceof ApiError ? err.message : 'Failed to save changes.');
      } finally {
        setSaving(false);
      }
    },
    [
      title,
      driveSources,
      savedDriveSources,
      slug,
      description,
      brandName,
      brandUrl,
      layout,
      theme,
      fontPreset,
      accentColor,
      backgroundColor,
      surfaceColor,
      textColor,
      heroStyle,
      cardStyle,
      captionMode,
      gridGap,
      cardRadius,
      coverFileId,
      allowDownload,
      allowLikes,
      autoSync,
      expiryAction,
      clearPassword,
      newPassword,
      applyGalleryToForm,
      showToast
    ]
  );

  const triggerSave = useCallback(() => {
    if (formRef.current) {
      formRef.current.requestSubmit();
    } else {
      void handleSave();
    }
  }, [handleSave]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
        if (data && hasUnsavedChanges && !saving) {
          e.preventDefault();
          triggerSave();
        }
        return;
      }
      if (e.key === 'Escape' && activePanel && !lightboxPhotoId && !qrOpen && !confirmDeleteOpen) {
        setActivePanel(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [data, hasUnsavedChanges, saving, triggerSave, activePanel, lightboxPhotoId, qrOpen, confirmDeleteOpen]);

  const handleSync = async () => {
    setSyncing(true);
    setError('');
    try {
      const res = await syncGalleryDrive(slug);
      setData((prev) =>
        prev
          ? {
              ...prev,
              items: res.items,
              folders: res.folders,
              gallery: { ...prev.gallery, itemCount: res.itemCount, syncedAt: res.syncedAt }
            }
          : prev
      );
      showToast(`Synced ${res.itemCount} items from Google Drive.`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Sync failed.');
    } finally {
      setSyncing(false);
    }
  };

  const handleDelete = async () => {
    setDeleting(true);
    try {
      await deleteGallery(slug);
      removeRecentGallery(slug);
      onNavigate('/');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not delete gallery.');
      setDeleting(false);
      setConfirmDeleteOpen(false);
    }
  };

  const handleRotateManageLink = async () => {
    setRotatingToken(true);
    setError('');
    try {
      const res = await rotateManageToken(slug);
      const newToken = res.managePath.split('#')[1] || '';
      if (newToken) {
        setSessionManageToken(newToken);
      }
      setJustCreated(true);
      showToast('Generated a new Secret Manage Link. Previous links are now revoked.');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not rotate manage link.');
    } finally {
      setRotatingToken(false);
    }
  };

  const handleCopyShare = async () => {
    await navigator.clipboard.writeText(`${window.location.origin}/g/${slug}`);
    setCopiedShare(true);
    showToast('Client Share Link copied.');
    setTimeout(() => setCopiedShare(false), 2000);
  };

  const handleCopyManage = async () => {
    if (!sessionManageToken) return;
    await navigator.clipboard.writeText(
      `${window.location.origin}/g/${slug}/manage#${sessionManageToken}`
    );
    setCopiedManage(true);
    showToast('Secret Manage Link copied.');
    setTimeout(() => setCopiedManage(false), 2000);
  };

  const handleCopyLightroom = async () => {
    await navigator.clipboard.writeText(likedItems.map((item) => item.name).join(', '));
    setCopiedLightroom(true);
    showToast('Favorite filenames copied for Lightroom.');
    setTimeout(() => setCopiedLightroom(false), 2000);
  };

  const escapeCsvCell = (raw: string): string => {
    const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
    return `"${safe.replace(/"/g, '""')}"`;
  };

  const exportFavorites = (format: 'txt' | 'csv') => {
    if (likedItems.length === 0) return;
    const content =
      format === 'txt'
        ? likedItems
            .map((item) => (item.folderPath ? `${item.folderPath}/${item.name}` : item.name))
            .join('\n')
        : [
            'filename,folder,likes,kind',
            ...likedItems.map(
              (item) =>
                `${escapeCsvCell(item.name)},${escapeCsvCell(item.folderPath)},${
                  data?.likeCounts[item.id] || 0
                },${escapeCsvCell(item.kind)}`
            )
          ].join('\n');

    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${slug}-favorites.${format}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleOpenItem = (item: MediaItem) => {
    if (item.kind === 'image') {
      // Ensure photo is visible in lightboxPhotos; if opened from Favorites while filtered, reset filter
      if (!lightboxPhotos.some((p) => p.id === item.id)) {
        setPreviewFolderPath('__ALL__');
        setPreviewFilter('all');
        setSearchQuery('');
      }
      setLightboxPhotoId(item.id);
      return;
    }
    const suffix =
      previewFolderPath !== '__ALL__'
        ? `?folder=${encodeURIComponent(previewFolderPath)}`
        : '';
    onNavigate(`/g/${slug}/view/${item.id}${suffix}`);
  };

  if (authRequired) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-stone-50 px-4">
        <div className="w-full max-w-md rounded-2xl border border-stone-200 bg-white p-6 shadow-sm">
          <div className="flex items-center gap-2.5">
            <KeyRound className="h-5 w-5 text-slate-700" />
            <h1 className="text-lg font-bold text-slate-900">Manage Token Required</h1>
          </div>
          <p className="mt-2 text-sm text-slate-600">
            Paste the secret manage token from your original Manage Link to edit{' '}
            <code>/g/{slug}</code>.
          </p>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const clean = tokenInput.includes('#')
                ? tokenInput.split('#')[1].trim()
                : tokenInput.trim();
              if (!clean) return;
              setAuthenticating(true);
              setAuthError('');
              try {
                await exchangeManageSession(slug, clean);
                setSessionManageToken(clean);
                setTokenInput('');
                setAuthRequired(false);
                await loadManage();
              } catch (err) {
                setAuthError(
                  err instanceof ApiError ? err.message : 'Invalid manage token.'
                );
              } finally {
                setAuthenticating(false);
              }
            }}
            className="mt-4 space-y-3"
          >
            <input
              type="password"
              required
              value={tokenInput}
              onChange={(e) => setTokenInput(e.target.value)}
              placeholder="Paste token or full manage URL"
              className="uc-input min-h-[44px]"
            />
            {authError && (
              <p role="alert" className="text-xs font-medium text-red-600">
                {authError}
              </p>
            )}
            <button
              type="submit"
              disabled={authenticating}
              className="min-h-[44px] w-full rounded-xl bg-slate-900 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:opacity-50"
            >
              {authenticating ? 'Verifying...' : 'Open Manager'}
            </button>
          </form>
        </div>
      </main>
    );
  }

  if (loading) {
    return (
      <div className="relative min-h-screen w-full bg-stone-50 pb-28">
        {/* Full-Bleed Hero Skeleton */}
        <header className="border-b border-stone-200 bg-stone-100/80">
          <div className="mx-auto flex min-h-[56svh] max-w-6xl flex-col justify-between px-4 py-8 sm:px-6">
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-2.5">
                <div className="h-7 w-7 animate-pulse rounded-md bg-stone-200" />
                <div className="h-4 w-36 animate-pulse rounded bg-stone-200" />
              </div>
              <div className="h-9 w-24 animate-pulse rounded-full bg-stone-200" />
            </div>
            <div className="mx-auto flex w-full max-w-xl flex-col items-center gap-3 py-12">
              <div className="h-3 w-28 animate-pulse rounded bg-stone-200" />
              <div className="h-12 w-3/4 animate-pulse rounded-xl bg-stone-200" />
              <div className="h-4 w-2/3 animate-pulse rounded bg-stone-200/80" />
            </div>
            <div className="mx-auto h-10 w-32 animate-pulse rounded-full bg-stone-200" />
          </div>
        </header>

        {/* Grid Skeleton */}
        <main className="w-full px-4 py-6">
          <div className="masonry-columns">
            {['aspect-[3/4]', 'aspect-[4/3]', 'aspect-[4/5]', 'aspect-square', 'aspect-[3/4]', 'aspect-[4/3]', 'aspect-[4/5]', 'aspect-[4/3]'].map(
              (aspect, i) => (
                <div
                  key={i}
                  className={`masonry-item w-full animate-pulse rounded-xl bg-stone-200/80 ${aspect}`}
                />
              )
            )}
          </div>
        </main>

        {/* Floating Glass Dock Skeleton */}
        <div
          aria-hidden="true"
          className="uc-liquid-glass-dock fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-40 h-[58px] animate-pulse rounded-[1.85rem] sm:inset-x-auto sm:bottom-5 sm:left-1/2 sm:h-[54px] sm:w-[620px] sm:-translate-x-1/2 sm:rounded-full"
        />
      </div>
    );
  }

  if (!data || !liveGallery) {
    return (
      <StatusErrorPage
        code="404"
        variant="error"
        title="Unable to Open Manage Page"
        message={error || 'Unauthorized or gallery not found.'}
        appName={appName}
        supportContext={`Manage /g/${slug}`}
        onNavigateHome={() => onNavigate('/')}
        primaryAction={{
          label: 'Back Home',
          onClick: () => onNavigate('/'),
          icon: 'home'
        }}
      />
    );
  }

  const styleValues: GalleryStyleValues = {
    theme,
    fontPreset,
    accentColor,
    backgroundColor,
    surfaceColor,
    textColor,
    heroStyle,
    cardStyle,
    captionMode,
    gridGap,
    cardRadius
  };

  const handleStyleChange = <K extends keyof GalleryStyleValues>(
    key: K,
    val: GalleryStyleValues[K]
  ) => {
    if (key === 'theme') setTheme(val as GalleryTheme);
    else if (key === 'fontPreset') setFontPreset(val as GalleryFontPreset);
    else if (key === 'accentColor') setAccentColor(val as string);
    else if (key === 'backgroundColor') setBackgroundColor(val as string);
    else if (key === 'surfaceColor') setSurfaceColor(val as string);
    else if (key === 'textColor') setTextColor(val as string);
    else if (key === 'heroStyle') setHeroStyle(val as GalleryHeroStyle);
    else if (key === 'cardStyle') setCardStyle(val as GalleryCardStyle);
    else if (key === 'captionMode') setCaptionMode(val as GalleryCaptionMode);
    else if (key === 'gridGap') setGridGap(val as GalleryGridGap);
    else if (key === 'cardRadius') setCardRadius(val as GalleryCardRadius);
  };

  const handleApplyPalette = (palette: GalleryPalettePreset) => {
    setTheme(palette.theme);
    setBackgroundColor(palette.backgroundColor);
    setSurfaceColor(palette.surfaceColor);
    setTextColor(palette.textColor);
    setAccentColor(palette.accentColor);
  };

  const isMobileFrame = previewViewport === 'mobile';
  const activePanelMeta = activePanel ? PANEL_META[activePanel] : null;
  const ActivePanelIcon = activePanelMeta?.Icon;

  const galleryCanvas = (
    <GallerySurface
      slug={slug}
      appName={appName}
      gallery={liveGallery}
      items={data.items}
      folders={data.folders}
      likeCounts={data.likeCounts}
      visitorLikes={previewLikedSet}
      layout={layout}
      onLayoutChange={setLayout}
      mediaFilter={previewFilter}
      onMediaFilterChange={setPreviewFilter}
      selectedFolderPath={previewFolderPath}
      onSelectedFolderPathChange={setPreviewFolderPath}
      searchQuery={searchQuery}
      onSearchQueryChange={setSearchQuery}
      filteredItems={filteredItems}
      manageMode
      previewMode={isMobileFrame}
      previewViewport={previewViewport}
      onOpenItem={handleOpenItem}
      onOpenDonate={onOpenDonate}
      onNavigateHome={() => onNavigate('/')}
      feedbackFormUrl={feedbackFormUrl}
      reportFormUrl={reportFormUrl}
    />
  );

  return (
    <div className={isMobileFrame ? 'min-h-screen bg-[#11100e] px-4 py-8 pb-32' : 'min-h-screen'}>
      {/* Floating Top-Center Notification Stack */}
      {(justCreated || toast || error) && (
        <div
          className={`fixed top-[max(0.75rem,env(safe-area-inset-top))] left-1/2 z-50 flex w-[min(94vw,34rem)] -translate-x-1/2 flex-col gap-2.5 transition-[left] duration-200 ${
            activePanel
              ? drawerSide === 'left'
                ? 'lg:left-[calc(50%+208px)]'
                : 'lg:left-[calc(50%-208px)]'
              : ''
          }`}
        >
          {justCreated && (
            <div className="uc-home-dark uc-liquid-glass-panel uc-glass-panel-in overflow-hidden rounded-3xl border border-emerald-400/35 p-4 text-[#f4f1ea]">
              <div className="relative z-10 flex items-start justify-between gap-3">
                <div className="flex items-start gap-2.5">
                  <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-emerald-500/20 text-emerald-300">
                    <ShieldCheck className="h-4 w-4" />
                  </span>
                  <div>
                    <h2 className="text-xs font-bold text-[#f4f1ea]">
                      Gallery Ready ({data.gallery.itemCount} items synced)
                    </h2>
                    <p className="mt-0.5 text-[11px] leading-relaxed text-[#f4f1ea]/70">
                      Use the floating bar below to customize. Save your{' '}
                      <strong className="text-[#f4f1ea]">Secret Manage Link</strong> to return later.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  aria-label="Dismiss new gallery banner"
                  onClick={() => setJustCreated(false)}
                  className="uc-liquid-glass-btn flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[#f4f1ea]/70"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
              <div className="relative z-10 mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void handleCopyShare()}
                  className="uc-liquid-glass-active inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-full px-3 text-xs font-semibold transition hover:brightness-105"
                >
                  {copiedShare ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  <span>{copiedShare ? 'Copied Share' : 'Copy Share Link'}</span>
                </button>
                {sessionManageToken && (
                  <button
                    type="button"
                    onClick={() => void handleCopyManage()}
                    className="uc-liquid-glass-btn inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-full border border-white/18 bg-white/[0.07] px-3 text-xs font-semibold text-[#f4f1ea]"
                  >
                    {copiedManage ? (
                      <Check className="h-3.5 w-3.5 text-emerald-400" />
                    ) : (
                      <KeyRound className="h-3.5 w-3.5" />
                    )}
                    <span>{copiedManage ? 'Copied Manage' : 'Copy Manage Link'}</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {toast && (
            <div
              role="status"
              className="uc-liquid-glass-pill uc-glass-panel-in mx-auto inline-flex items-center gap-2 rounded-full border border-emerald-400/35 px-4 py-2 text-xs font-semibold text-emerald-200"
            >
              <span className="relative z-10 inline-flex items-center gap-2">
                <Check className="h-3.5 w-3.5 text-emerald-400" />
                <span>{toast}</span>
              </span>
            </div>
          )}

          {error && (
            <div className="relative rounded-2xl shadow-2xl">
              <SupportErrorAlert message={error} context={`Manage /g/${slug}`} />
              <button
                type="button"
                aria-label="Dismiss error"
                onClick={() => setError('')}
                className="absolute top-2.5 right-2.5 flex h-7 w-7 items-center justify-center rounded-full bg-black/5 text-current hover:bg-black/10"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>
      )}

      {/* Exact Live Gallery Canvas */}
      {isMobileFrame ? (
        <div className="mx-auto flex max-w-[406px] flex-col items-center gap-3">
          <div className="inline-flex items-center gap-2 rounded-full border border-white/12 bg-white/[0.06] px-3 py-1 text-[11px] font-medium text-[#f4f1ea]/75">
            <span>Mobile Frame · 390px</span>
            <button
              type="button"
              onClick={() => setPreviewViewport('desktop')}
              className="underline underline-offset-2 hover:text-[#f4f1ea]"
            >
              Exit
            </button>
          </div>
          <div className="w-full max-w-[390px] overflow-hidden rounded-[2rem] border border-white/15 bg-white shadow-[0_32px_90px_rgba(0,0,0,0.65)]">
            {galleryCanvas}
          </div>
        </div>
      ) : (
        galleryCanvas
      )}

      {/* Floating Glass Inspector Drawer */}
      {!dockCollapsed && activePanel && activePanelMeta && ActivePanelIcon && (
        <ManageGlassDrawer
          title={
            activePanel === 'favorites'
              ? `Client Favorites (${likedItems.length})`
              : activePanelMeta.title
          }
          subtitle={activePanelMeta.subtitle}
          icon={<ActivePanelIcon className="h-4 w-4" />}
          side={drawerSide}
          onChangeSide={handleChangeDrawerSide}
          hasUnsavedChanges={hasUnsavedChanges}
          saving={saving}
          showFormFooter={activePanelMeta.showFormFooter}
          onClose={() => setActivePanel(null)}
          onSave={triggerSave}
          onReset={resetDraft}
        >
          {activePanel === 'design' || activePanel === 'details' || activePanel === 'access' ? (
            <form ref={formRef} onSubmit={(e) => void handleSave(e)}>
              {activePanel === 'design' && (
                <DesignPanel
                  designSection={designSection}
                  onChangeDesignSection={setDesignSection}
                  layout={layout}
                  onChangeLayout={setLayout}
                  styleValues={styleValues}
                  onApplyPalette={handleApplyPalette}
                  onChangeStyle={handleStyleChange}
                  title={title}
                  brandName={brandName}
                />
              )}

              {activePanel === 'details' && (
                <DetailsPanel
                  title={title}
                  onChangeTitle={setTitle}
                  description={description}
                  onChangeDescription={setDescription}
                  coverFileId={coverFileId}
                  coverSelectOptions={coverSelectOptions}
                  onChangeCoverFileId={setCoverFileId}
                  brandName={brandName}
                  onChangeBrandName={setBrandName}
                  brandUrl={brandUrl}
                  onChangeBrandUrl={setBrandUrl}
                  driveSources={driveSources}
                  onChangeDriveSources={setDriveSources}
                />
              )}

              {activePanel === 'access' && (
                <AccessPanel
                  hasPassword={data.gallery.hasPassword}
                  allowDownload={allowDownload}
                  onChangeAllowDownload={setAllowDownload}
                  allowLikes={allowLikes}
                  onChangeAllowLikes={setAllowLikes}
                  autoSync={autoSync}
                  onChangeAutoSync={setAutoSync}
                  newPassword={newPassword}
                  onChangeNewPassword={setNewPassword}
                  clearPassword={clearPassword}
                  onChangeClearPassword={setClearPassword}
                  expiryAction={expiryAction}
                  manageExpiryOptions={manageExpiryOptions}
                  onChangeExpiryAction={setExpiryAction}
                  rotatingToken={rotatingToken}
                  onRotateManageLink={() => void handleRotateManageLink()}
                  onOpenDeleteConfirm={() => setConfirmDeleteOpen(true)}
                />
              )}
            </form>
          ) : activePanel === 'favorites' ? (
            <FavoritesPanel
              slug={slug}
              likedItems={likedItems}
              likeCounts={data.likeCounts}
              copiedLightroom={copiedLightroom}
              onCopyLightroom={() => void handleCopyLightroom()}
              onExportFavorites={exportFavorites}
              onInspectItem={handleOpenItem}
            />
          ) : (
            <SharePanel
              slug={slug}
              gallery={data.gallery}
              sessionManageToken={sessionManageToken}
              copiedShare={copiedShare}
              copiedManage={copiedManage}
              syncing={syncing}
              onCopyShare={() => void handleCopyShare()}
              onCopyManage={() => void handleCopyManage()}
              onOpenQr={() => setQrOpen(true)}
              onSync={() => void handleSync()}
              onOpenLiveGallery={() => onNavigate(`/g/${slug}`)}
            />
          )}
        </ManageGlassDrawer>
      )}

      {/* Floating Glass Studio Dock */}
      <ManageGlassDock
        activePanel={activePanel}
        onTogglePanel={(panel) =>
          setActivePanel((prev) => (prev === panel ? null : panel))
        }
        likedCount={likedItems.length}
        hasUnsavedChanges={hasUnsavedChanges}
        saving={saving}
        syncing={syncing}
        previewViewport={previewViewport}
        onToggleViewport={() =>
          setPreviewViewport((prev) => (prev === 'desktop' ? 'mobile' : 'desktop'))
        }
        collapsed={dockCollapsed}
        onToggleCollapsed={() => setDockCollapsed((prev) => !prev)}
        onSync={() => void handleSync()}
        onSave={triggerSave}
        onReset={resetDraft}
        onNavigateHome={() => onNavigate('/')}
        onOpenLiveGallery={() => onNavigate(`/g/${slug}`)}
      />

      {/* Full-Resolution Photo Lightbox */}
      <PhotoLightboxModal
        slug={slug}
        photos={lightboxPhotos}
        activePhotoId={lightboxPhotoId}
        allowLikes={false}
        allowDownload={data.gallery.allowDownload}
        likeCounts={data.likeCounts}
        visitorLikes={previewLikedSet}
        onSelectPhoto={setLightboxPhotoId}
        onToggleLike={() => undefined}
        onClose={() => setLightboxPhotoId(null)}
      />

      <ConfirmDeleteModal
        open={confirmDeleteOpen}
        itemName={title.trim() || data.gallery.title || slug}
        description={`This permanently removes the gallery link and all likes from /g/${slug}. Your original files inside Google Drive are never touched.`}
        warningText="Warning: This action cannot be undone."
        confirmLabel="Delete Permanently"
        busyLabel="Deleting..."
        busy={deleting}
        onCancel={() => setConfirmDeleteOpen(false)}
        onConfirm={handleDelete}
      />

      <QrShareModal
        open={qrOpen}
        onClose={() => setQrOpen(false)}
        shareUrl={`${window.location.origin}/g/${slug}`}
        slug={slug}
        title={title || data.gallery.title}
        brandName={brandName}
        hasPassword={data.gallery.hasPassword}
      />
    </div>
  );
}
