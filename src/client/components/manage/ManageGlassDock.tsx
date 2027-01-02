import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ExternalLink,
  EyeOff,
  Heart,
  Lock,
  Monitor,
  MoreHorizontal,
  Palette,
  RefreshCw,
  RotateCcw,
  Save,
  Share2,
  SlidersHorizontal,
  Smartphone,
  X
} from 'lucide-react';

export type ManagePanelId = 'design' | 'details' | 'access' | 'favorites' | 'share';

interface ManageGlassDockProps {
  activePanel: ManagePanelId | null;
  onTogglePanel: (panel: ManagePanelId) => void;
  likedCount: number;
  hasUnsavedChanges: boolean;
  saving: boolean;
  syncing: boolean;
  previewViewport: 'desktop' | 'mobile';
  onToggleViewport: () => void;
  collapsed: boolean;
  onToggleCollapsed: () => void;
  onSync: () => void;
  onSave: () => void;
  onReset: () => void;
  onNavigateHome: () => void;
  onOpenLiveGallery: () => void;
}

const PANEL_ITEMS: ReadonlyArray<{
  id: ManagePanelId;
  label: string;
  mobileLabel: string;
  Icon: typeof Palette;
}> = [
  { id: 'design', label: 'Design', mobileLabel: 'Design', Icon: Palette },
  { id: 'details', label: 'Details', mobileLabel: 'Details', Icon: SlidersHorizontal },
  { id: 'access', label: 'Access', mobileLabel: 'Access', Icon: Lock },
  { id: 'favorites', label: 'Favorites', mobileLabel: 'Favs', Icon: Heart },
  { id: 'share', label: 'Share', mobileLabel: 'Share', Icon: Share2 }
];

export function ManageGlassDock({
  activePanel,
  onTogglePanel,
  likedCount,
  hasUnsavedChanges,
  saving,
  syncing,
  previewViewport,
  onToggleViewport,
  collapsed,
  onToggleCollapsed,
  onSync,
  onSave,
  onReset,
  onNavigateHome,
  onOpenLiveGallery
}: ManageGlassDockProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const mobileMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (mobileMenuRef.current && !mobileMenuRef.current.contains(e.target as Node)) {
        setMobileMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileMenuOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [mobileMenuOpen]);

  const handleTogglePanel = (panel: ManagePanelId) => {
    setMobileMenuOpen(false);
    onTogglePanel(panel);
  };

  if (collapsed) {
    return (
      <div className="uc-dock-in fixed right-3 bottom-[max(1rem,env(safe-area-inset-bottom))] z-40 flex items-center gap-2 sm:right-6 sm:bottom-5">
        {hasUnsavedChanges && (
          <button
            type="button"
            disabled={saving}
            onClick={onSave}
            className="uc-liquid-glass-active inline-flex min-h-[44px] items-center gap-2 rounded-full border border-white/40 px-4 text-xs font-semibold transition hover:brightness-105 active:scale-[0.97] disabled:opacity-60"
          >
            <span className="h-1.5 w-1.5 rounded-full bg-amber-500" aria-hidden="true" />
            <Save className="h-3.5 w-3.5" />
            <span>{saving ? 'Saving...' : 'Save'}</span>
          </button>
        )}
        <button
          type="button"
          onClick={onToggleCollapsed}
          aria-label="Show gallery studio bar"
          className="uc-liquid-glass-pill uc-liquid-glass-btn inline-flex min-h-[44px] items-center gap-2 rounded-full px-4 text-xs font-semibold text-white"
        >
          <span className="relative z-10 inline-flex items-center gap-2">
            <SlidersHorizontal className="h-4 w-4 stroke-[2.2] drop-shadow-[0_1px_2px_rgba(0,0,0,0.55)]" />
            <span>Customize</span>
          </span>
        </button>
      </div>
    );
  }

  return (
    <>
      {/* Mobile Liquid Glass Dock (Zero-Scroll 5-Tab Thumb Bar + Detached Actions Bubble) */}
      <div className="uc-dock-in fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-40 flex flex-col gap-2 sm:hidden">
        {hasUnsavedChanges && activePanel === null && (
          <div className="uc-liquid-glass-pill flex items-center justify-between gap-2 rounded-full py-1.5 pr-1.5 pl-3.5 text-[#f4f1ea]">
            <span className="relative z-10 inline-flex items-center gap-2 text-xs font-medium">
              <span className="h-2 w-2 rounded-full bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.7)]" aria-hidden="true" />
              <span>Unsaved changes</span>
            </span>
            <div className="relative z-10 flex items-center gap-1">
              <button
                type="button"
                onClick={onReset}
                className="uc-liquid-glass-btn inline-flex min-h-[36px] items-center gap-1 rounded-full px-3 text-xs font-semibold text-[#f4f1ea]/85"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Reset</span>
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={onSave}
                className="uc-liquid-glass-active inline-flex min-h-[36px] items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold transition active:scale-[0.97] disabled:opacity-60"
              >
                <Save className="h-3.5 w-3.5" />
                <span>{saving ? 'Saving' : 'Save'}</span>
              </button>
            </div>
          </div>
        )}

        <div className="flex items-center gap-2">
          <nav
            aria-label="Gallery studio controls"
            className="uc-liquid-glass-dock grid flex-1 grid-cols-5 gap-0.5 rounded-[1.85rem] p-1 text-white"
          >
            {PANEL_ITEMS.map(({ id, label, mobileLabel, Icon }) => {
              const active = activePanel === id;
              const showFavCount = id === 'favorites' && likedCount > 0;
              return (
                <button
                  key={id}
                  type="button"
                  aria-expanded={active}
                  aria-controls="manage-glass-drawer"
                  aria-label={showFavCount ? `${label} (${likedCount})` : label}
                  onClick={() => handleTogglePanel(id)}
                  className={`relative z-10 flex min-h-[50px] flex-col items-center justify-center gap-0.5 rounded-[1.45rem] px-1 text-[10px] font-semibold tracking-tight transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${
                    active
                      ? 'uc-liquid-glass-active'
                      : 'uc-liquid-glass-btn text-white/95 hover:text-white'
                  }`}
                >
                  <span className="relative inline-flex">
                    <Icon
                      className={`h-[19px] w-[19px] ${
                        active
                          ? 'stroke-[2.25]'
                          : 'stroke-[2.15] drop-shadow-[0_1px_2px_rgba(0,0,0,0.55)]'
                      } ${
                        id === 'favorites' && likedCount > 0 && !active ? 'text-rose-400' : ''
                      }`}
                    />
                    {showFavCount && (
                      <span
                        className={`absolute -top-1.5 -right-2.5 inline-flex h-[15px] min-w-[15px] items-center justify-center rounded-full px-1 text-[9px] font-bold leading-none ${
                          active ? 'bg-rose-600 text-white' : 'bg-rose-500 text-white shadow-sm'
                        }`}
                      >
                        {likedCount}
                      </span>
                    )}
                  </span>
                  <span className="leading-none">{mobileLabel}</span>
                </button>
              );
            })}
          </nav>

          {/* Detached Mobile Quick-Actions Liquid Glass Bubble */}
          <div ref={mobileMenuRef} className="relative shrink-0">
            {mobileMenuOpen && (
              <div
                role="menu"
                aria-label="More gallery actions"
                className="uc-liquid-glass-panel uc-glass-panel-in absolute right-0 bottom-[64px] w-52 overflow-hidden rounded-3xl p-1.5 text-[#f4f1ea]"
              >
                <div className="relative z-10 flex flex-col gap-0.5">
                  <button
                    type="button"
                    role="menuitem"
                    disabled={syncing}
                    onClick={() => {
                      setMobileMenuOpen(false);
                      onSync();
                    }}
                    className="uc-liquid-glass-btn flex min-h-[44px] w-full items-center gap-3 rounded-2xl px-3.5 text-left text-xs font-semibold text-[#f4f1ea] disabled:opacity-50"
                  >
                    <RefreshCw className={`h-4 w-4 ${syncing ? 'animate-spin' : ''}`} />
                    <span>{syncing ? 'Syncing Drive...' : 'Sync Drive'}</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      onOpenLiveGallery();
                    }}
                    className="uc-liquid-glass-btn flex min-h-[44px] w-full items-center gap-3 rounded-2xl px-3.5 text-left text-xs font-semibold text-[#f4f1ea]"
                  >
                    <ExternalLink className="h-4 w-4" />
                    <span>View Live Gallery</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      onToggleCollapsed();
                    }}
                    className="uc-liquid-glass-btn flex min-h-[44px] w-full items-center gap-3 rounded-2xl px-3.5 text-left text-xs font-semibold text-[#f4f1ea]"
                  >
                    <EyeOff className="h-4 w-4" />
                    <span>Hide Studio Bar</span>
                  </button>
                  <span aria-hidden="true" className="my-1 h-px bg-white/12" />
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      onNavigateHome();
                    }}
                    className="uc-liquid-glass-btn flex min-h-[44px] w-full items-center gap-3 rounded-2xl px-3.5 text-left text-xs font-semibold text-[#f4f1ea]/80"
                  >
                    <ArrowLeft className="h-4 w-4" />
                    <span>Back to Home</span>
                  </button>
                </div>
              </div>
            )}

            <button
              type="button"
              aria-expanded={mobileMenuOpen}
              aria-haspopup="menu"
              aria-label={mobileMenuOpen ? 'Close gallery actions' : 'More gallery actions'}
              onClick={() => setMobileMenuOpen((v) => !v)}
              className={`inline-flex h-[58px] w-[58px] items-center justify-center rounded-full transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${
                mobileMenuOpen
                  ? 'uc-liquid-glass-active'
                  : 'uc-liquid-glass-pill uc-liquid-glass-btn text-white'
              }`}
            >
              <span className="relative z-10 inline-flex items-center justify-center">
                {mobileMenuOpen ? (
                  <X className="h-5 w-5 stroke-[2.25]" />
                ) : (
                  <MoreHorizontal className="h-5 w-5 stroke-[2.25] drop-shadow-[0_1px_2px_rgba(0,0,0,0.55)]" />
                )}
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* Desktop / Tablet Liquid Glass Dock */}
      <nav
        aria-label="Gallery studio controls"
        className="uc-dock-in fixed bottom-5 left-1/2 z-40 hidden max-w-[calc(100vw-2rem)] -translate-x-1/2 sm:block"
      >
        <div className="uc-liquid-glass-dock flex items-center gap-1 rounded-full p-1.5 text-white">
          {/* Back to Home */}
          <button
            type="button"
            onClick={onNavigateHome}
            aria-label="Back to home"
            title="Back to home"
            className="uc-liquid-glass-btn relative z-10 inline-flex min-h-[40px] min-w-[40px] shrink-0 items-center justify-center rounded-full text-white/95 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            <ArrowLeft className="h-[18px] w-[18px] stroke-[2.2] drop-shadow-[0_1px_2px_rgba(0,0,0,0.55)]" />
          </button>

          <span aria-hidden="true" className="relative z-10 mx-0.5 h-5 w-px shrink-0 bg-white/25" />

          {/* Studio Inspector Triggers */}
          <div className="relative z-10 flex shrink-0 items-center gap-1">
            {PANEL_ITEMS.map(({ id, label, Icon }) => {
              const active = activePanel === id;
              const showFavCount = id === 'favorites' && likedCount > 0;
              return (
                <button
                  key={id}
                  type="button"
                  aria-expanded={active}
                  aria-controls="manage-glass-drawer"
                  aria-label={showFavCount ? `${label} (${likedCount})` : label}
                  title={label}
                  onClick={() => handleTogglePanel(id)}
                  className={`inline-flex min-h-[40px] shrink-0 items-center justify-center gap-1.5 rounded-full px-3.5 text-xs font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${
                    active
                      ? 'uc-liquid-glass-active'
                      : 'uc-liquid-glass-btn text-white/95 hover:text-white'
                  }`}
                >
                  <Icon
                    className={`h-[18px] w-[18px] shrink-0 ${
                      active
                        ? 'stroke-[2.25]'
                        : 'stroke-[2.2] drop-shadow-[0_1px_2px_rgba(0,0,0,0.55)]'
                    } ${
                      id === 'favorites' && likedCount > 0 && !active ? 'text-rose-400' : ''
                    }`}
                  />
                  <span>{label}</span>
                  {showFavCount && (
                    <span
                      className={`inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full px-1 text-[10px] font-bold leading-none ${
                        active ? 'bg-rose-600 text-white' : 'bg-rose-500/95 text-white shadow-xs'
                      }`}
                    >
                      {likedCount}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <span aria-hidden="true" className="relative z-10 mx-0.5 h-5 w-px shrink-0 bg-white/25" />

          {/* Quick Utilities */}
          <div className="relative z-10 flex shrink-0 items-center gap-0.5">
            <button
              type="button"
              disabled={syncing}
              onClick={onSync}
              aria-label={syncing ? 'Syncing Google Drive' : 'Sync Drive'}
              title={syncing ? 'Syncing Drive...' : 'Sync Drive'}
              className="uc-liquid-glass-btn inline-flex min-h-[40px] min-w-[40px] shrink-0 items-center justify-center rounded-full text-white/95 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white disabled:opacity-50"
            >
              <RefreshCw
                className={`h-[18px] w-[18px] stroke-[2.2] drop-shadow-[0_1px_2px_rgba(0,0,0,0.55)] ${
                  syncing ? 'animate-spin' : ''
                }`}
              />
            </button>

            <button
              type="button"
              onClick={onToggleViewport}
              aria-pressed={previewViewport === 'mobile'}
              aria-label={
                previewViewport === 'mobile' ? 'Switch to desktop view' : 'Preview mobile frame'
              }
              title={previewViewport === 'mobile' ? 'Desktop full width' : 'Preview mobile frame'}
              className={`hidden min-h-[40px] min-w-[40px] shrink-0 items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white md:inline-flex ${
                previewViewport === 'mobile'
                  ? 'bg-white/25 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.35)]'
                  : 'uc-liquid-glass-btn text-white/95 hover:text-white'
              }`}
            >
              {previewViewport === 'mobile' ? (
                <Monitor className="h-[18px] w-[18px] stroke-[2.2] drop-shadow-[0_1px_2px_rgba(0,0,0,0.55)]" />
              ) : (
                <Smartphone className="h-[18px] w-[18px] stroke-[2.2] drop-shadow-[0_1px_2px_rgba(0,0,0,0.55)]" />
              )}
            </button>

            <button
              type="button"
              onClick={onOpenLiveGallery}
              aria-label="Open live gallery"
              title="View live client gallery"
              className="uc-liquid-glass-btn inline-flex min-h-[40px] min-w-[40px] shrink-0 items-center justify-center rounded-full text-white/95 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            >
              <ExternalLink className="h-[18px] w-[18px] stroke-[2.2] drop-shadow-[0_1px_2px_rgba(0,0,0,0.55)]" />
            </button>

            <button
              type="button"
              onClick={onToggleCollapsed}
              aria-label="Hide studio bar"
              title="Hide bar to preview full gallery"
              className="uc-liquid-glass-btn inline-flex min-h-[40px] min-w-[40px] shrink-0 items-center justify-center rounded-full text-white/95 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            >
              <EyeOff className="h-[18px] w-[18px] stroke-[2.2] drop-shadow-[0_1px_2px_rgba(0,0,0,0.55)]" />
            </button>
          </div>

          {/* Contextual Dirty State Cluster */}
          {hasUnsavedChanges && (
            <>
              <span aria-hidden="true" className="relative z-10 mx-0.5 h-5 w-px shrink-0 bg-white/25" />
              <div className="relative z-10 flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  onClick={onReset}
                  aria-label="Reset unsaved changes"
                  title="Reset unsaved changes"
                  className="uc-liquid-glass-btn inline-flex min-h-[40px] min-w-[40px] shrink-0 items-center justify-center rounded-full text-white/95 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                >
                  <RotateCcw className="h-[18px] w-[18px] stroke-[2.2] drop-shadow-[0_1px_2px_rgba(0,0,0,0.55)]" />
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={onSave}
                  className="uc-liquid-glass-active inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-full px-4 text-xs font-semibold transition hover:brightness-105 active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white disabled:opacity-60"
                >
                  <span className="h-1.5 w-1.5 rounded-full bg-amber-500" aria-hidden="true" />
                  <Save className="h-4 w-4 stroke-[2.25]" />
                  <span>{saving ? 'Saving...' : 'Save'}</span>
                </button>
              </div>
            </>
          )}
        </div>
      </nav>
    </>
  );
}
