import { useState, type ReactNode } from 'react';
import {
  ChevronDown,
  ChevronUp,
  PanelLeft,
  PanelRight,
  RotateCcw,
  Save,
  X
} from 'lucide-react';

export type ManageDrawerSide = 'left' | 'right';

interface ManageGlassDrawerProps {
  id?: string;
  title: string;
  subtitle: string;
  icon: ReactNode;
  side?: ManageDrawerSide;
  onChangeSide?: (side: ManageDrawerSide) => void;
  hasUnsavedChanges: boolean;
  saving: boolean;
  showFormFooter: boolean;
  onClose: () => void;
  onSave: () => void;
  onReset: () => void;
  children: ReactNode;
}

export function ManageGlassDrawer({
  id = 'manage-glass-drawer',
  title,
  subtitle,
  icon,
  side = 'right',
  onChangeSide,
  hasUnsavedChanges,
  saving,
  showFormFooter,
  onClose,
  onSave,
  onReset,
  children
}: ManageGlassDrawerProps) {
  const [mobileExpanded, setMobileExpanded] = useState(false);

  return (
    <aside
      id={id}
      aria-label={`${title} panel`}
      className={`uc-home-dark uc-liquid-glass-panel uc-glass-panel-in fixed inset-x-2.5 bottom-[calc(5.15rem+env(safe-area-inset-bottom))] z-40 flex flex-col overflow-hidden rounded-[2rem] text-[#f4f1ea] transition-[max-height] duration-300 ease-out lg:inset-x-auto lg:top-4 lg:bottom-24 lg:max-h-none lg:w-[416px] lg:rounded-3xl ${
        side === 'left' ? 'lg:left-4 lg:right-auto' : 'lg:right-4 lg:left-auto'
      } ${
        mobileExpanded
          ? 'max-h-[calc(82svh-env(safe-area-inset-bottom))]'
          : 'max-h-[58svh]'
      }`}
    >
      {/* Mobile Sheet Handle */}
      <button
        type="button"
        onClick={() => setMobileExpanded((prev) => !prev)}
        aria-label={mobileExpanded ? 'Shrink panel height' : 'Expand panel height'}
        className="relative z-10 flex w-full shrink-0 items-center justify-center pt-2.5 pb-1 lg:hidden"
      >
        <span className="h-1 w-10 rounded-full bg-white/30 transition hover:bg-white/50" />
      </button>

      {/* Sticky Header */}
      <header className="relative z-10 flex shrink-0 items-center justify-between gap-2.5 border-b border-white/12 bg-white/[0.03] px-4 py-2.5 sm:px-5 sm:py-3.5">
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/18 bg-white/[0.08] text-[#f4f1ea] shadow-[inset_0_1px_0_rgba(255,255,255,0.22)]">
            {icon}
          </span>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="truncate text-sm font-semibold tracking-tight text-[#f4f1ea]">
                {title}
              </h2>
              {hasUnsavedChanges && (
                <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-amber-300/30 bg-amber-500/20 px-2 py-0.5 text-[10px] font-semibold text-amber-200">
                  <span className="h-1.5 w-1.5 rounded-full bg-amber-400" aria-hidden="true" />
                  Unsaved
                </span>
              )}
            </div>
            <p className="truncate text-[11px] text-[#f4f1ea]/62">{subtitle}</p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {onChangeSide && (
            <div
              role="group"
              aria-label="Panel position"
              className="hidden items-center gap-0.5 rounded-full border border-white/14 bg-white/[0.06] p-0.5 lg:inline-flex"
            >
              <button
                type="button"
                aria-pressed={side === 'left'}
                aria-label="Dock panel on left"
                title="Dock panel on left"
                onClick={() => onChangeSide('left')}
                className={`flex h-8 w-8 items-center justify-center rounded-full transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f4f1ea] ${
                  side === 'left'
                    ? 'uc-liquid-glass-active'
                    : 'uc-liquid-glass-btn text-[#f4f1ea]/75'
                }`}
              >
                <PanelLeft className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                aria-pressed={side === 'right'}
                aria-label="Dock panel on right"
                title="Dock panel on right"
                onClick={() => onChangeSide('right')}
                className={`flex h-8 w-8 items-center justify-center rounded-full transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f4f1ea] ${
                  side === 'right'
                    ? 'uc-liquid-glass-active'
                    : 'uc-liquid-glass-btn text-[#f4f1ea]/75'
                }`}
              >
                <PanelRight className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => setMobileExpanded((prev) => !prev)}
            aria-label={mobileExpanded ? 'Collapse sheet' : 'Expand sheet'}
            className="uc-liquid-glass-btn flex h-9 w-9 items-center justify-center rounded-full border border-white/14 bg-white/[0.06] text-[#f4f1ea]/80 lg:hidden"
          >
            {mobileExpanded ? (
              <ChevronDown className="h-4 w-4" />
            ) : (
              <ChevronUp className="h-4 w-4" />
            )}
          </button>

          <button
            type="button"
            onClick={onClose}
            aria-label={`Close ${title} panel`}
            title="Close panel (Esc)"
            className="uc-liquid-glass-btn flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/14 bg-white/[0.06] text-[#f4f1ea]/80 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f4f1ea]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </header>

      {/* Scrollable Content */}
      <div className="uc-glass-scroll relative z-10 flex-1 overflow-y-auto overscroll-contain px-4 py-3.5 pb-8 sm:px-5 sm:py-4 sm:pb-8">
        {children}
      </div>

      {/* Sticky Footer for Editable Form Panels */}
      {showFormFooter && hasUnsavedChanges && (
        <footer className="relative z-10 flex shrink-0 items-center justify-between gap-2 border-t border-white/14 bg-black/25 px-4 py-3 backdrop-blur-xl sm:px-5">
          <button
            type="button"
            onClick={onReset}
            className="uc-liquid-glass-btn inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-white/18 bg-white/[0.07] px-4 text-xs font-semibold text-[#f4f1ea]/90"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Reset</span>
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={onSave}
            className="uc-liquid-glass-active inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-full px-5 text-xs font-semibold transition hover:brightness-105 active:scale-[0.98] disabled:opacity-55 sm:flex-initial"
          >
            <Save className="h-3.5 w-3.5" />
            <span>{saving ? 'Saving...' : 'Save Changes'}</span>
          </button>
        </footer>
      )}
    </aside>
  );
}
