import {
  Check,
  Copy,
  Download,
  ExternalLink,
  Heart,
  KeyRound,
  Plus,
  QrCode,
  RefreshCw,
  Trash2,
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
} from '../../../shared/types';
import type { GalleryPalettePreset } from '../../../shared/customization';
import { LAYOUT_SELECT_OPTIONS } from '../../config/galleryOptions';
import { mediaThumbUrl } from '../../lib/api';
import { CustomSelect, type CustomSelectOption } from '../CustomSelect';
import {
  GalleryStyleControls,
  type GalleryStyleValues
} from '../GalleryStyleControls';
import { ToggleField } from '../ToggleField';

interface DesignPanelProps {
  designSection: 'layout' | 'colors' | 'framing';
  onChangeDesignSection: (sec: 'layout' | 'colors' | 'framing') => void;
  layout: GalleryLayout;
  onChangeLayout: (layout: GalleryLayout) => void;
  styleValues: GalleryStyleValues;
  onApplyPalette: (palette: GalleryPalettePreset) => void;
  onChangeStyle: <K extends keyof GalleryStyleValues>(
    key: K,
    val: GalleryStyleValues[K]
  ) => void;
  title: string;
  brandName: string;
}

export function DesignPanel({
  designSection,
  onChangeDesignSection,
  layout,
  onChangeLayout,
  styleValues,
  onApplyPalette,
  onChangeStyle,
  title,
  brandName
}: DesignPanelProps) {
  return (
    <div className="space-y-4">
      <div
        role="group"
        aria-label="Design categories"
        className="grid grid-cols-3 gap-1 rounded-2xl border border-white/16 bg-white/[0.06] p-1 shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]"
      >
        {(
          [
            ['layout', 'Layout & Hero'],
            ['colors', 'Colors'],
            ['framing', 'Frames & Type']
          ] as const
        ).map(([secId, label]) => {
          const active = designSection === secId;
          return (
            <button
              key={secId}
              type="button"
              aria-pressed={active}
              onClick={() => onChangeDesignSection(secId)}
              className={`min-h-[38px] rounded-xl px-2 text-[11px] font-semibold transition ${
                active
                  ? 'uc-liquid-glass-active'
                  : 'uc-liquid-glass-btn text-[#f4f1ea]/72 hover:text-[#f4f1ea]'
              }`}
            >
              {label}
            </button>
          );
        })}
      </div>

      {designSection === 'layout' && (
        <CustomSelect
          id="m-layout"
          label="Photo Layout"
          value={layout}
          options={LAYOUT_SELECT_OPTIONS}
          onChange={onChangeLayout}
          dark
        />
      )}

      <GalleryStyleControls
        section={designSection === 'layout' ? 'hero' : designSection}
        values={styleValues}
        onApplyPalette={onApplyPalette}
        onChange={onChangeStyle as (key: keyof GalleryStyleValues, val: GalleryTheme | GalleryFontPreset | string | GalleryHeroStyle | GalleryCardStyle | GalleryCaptionMode | GalleryGridGap | GalleryCardRadius) => void}
        previewTitle={title}
        previewBrand={brandName}
        showMiniPreview={false}
        compact
        dark
        bare
        hideMobileSwatch
      />
    </div>
  );
}

interface DetailsPanelProps {
  title: string;
  onChangeTitle: (v: string) => void;
  description: string;
  onChangeDescription: (v: string) => void;
  coverFileId: string;
  coverSelectOptions: CustomSelectOption<string>[];
  onChangeCoverFileId: (v: string) => void;
  brandName: string;
  onChangeBrandName: (v: string) => void;
  brandUrl: string;
  onChangeBrandUrl: (v: string) => void;
  driveSources: string[];
  onChangeDriveSources: (next: string[]) => void;
}

export function DetailsPanel({
  title,
  onChangeTitle,
  description,
  onChangeDescription,
  coverFileId,
  coverSelectOptions,
  onChangeCoverFileId,
  brandName,
  onChangeBrandName,
  brandUrl,
  onChangeBrandUrl,
  driveSources,
  onChangeDriveSources
}: DetailsPanelProps) {
  return (
    <div className="space-y-4">
      <div>
        <label htmlFor="m-title" className="block text-xs font-medium text-[#f4f1ea]/80">
          Gallery Title
        </label>
        <input
          id="m-title"
          type="text"
          required
          value={title}
          onChange={(e) => onChangeTitle(e.target.value)}
          className="uc-input mt-1"
        />
      </div>

      <div>
        <label htmlFor="m-desc" className="block text-xs font-medium text-[#f4f1ea]/80">
          Welcome Note / Description
        </label>
        <textarea
          id="m-desc"
          rows={3}
          value={description}
          onChange={(e) => onChangeDescription(e.target.value)}
          placeholder="Add a welcome note for your clients..."
          className="uc-input mt-1 min-h-[76px] py-2"
        />
      </div>

      <CustomSelect
        id="m-cover"
        label="Cover Image"
        value={coverFileId}
        options={coverSelectOptions}
        onChange={onChangeCoverFileId}
        placeholder="Select cover photo"
        dark
      />

      <div className="space-y-3.5 border-t border-white/10 pt-4">
        <p className="text-[11px] font-semibold tracking-wider text-[#f4f1ea]/55 uppercase">
          Studio Branding
        </p>
        <div>
          <label htmlFor="m-brand" className="block text-xs font-medium text-[#f4f1ea]/80">
            Brand / Studio Name
          </label>
          <input
            id="m-brand"
            type="text"
            value={brandName}
            onChange={(e) => onChangeBrandName(e.target.value)}
            placeholder="e.g. Studio Lumiere"
            className="uc-input mt-1"
          />
        </div>

        <div>
          <label htmlFor="m-url" className="block text-xs font-medium text-[#f4f1ea]/80">
            Website URL
          </label>
          <input
            id="m-url"
            type="url"
            value={brandUrl}
            onChange={(e) => onChangeBrandUrl(e.target.value)}
            placeholder="https://yourportfolio.com"
            className="uc-input mt-1"
          />
        </div>
      </div>

      <div className="space-y-2.5 border-t border-white/10 pt-4">
        <div className="flex items-center justify-between gap-2">
          <p className="text-[11px] font-semibold tracking-wider text-[#f4f1ea]/55 uppercase">
            Linked Drive Folders ({driveSources.length}/3)
          </p>
          {driveSources.length < 3 && (
            <button
              type="button"
              onClick={() => onChangeDriveSources([...driveSources, ''])}
              className="inline-flex items-center gap-1 rounded-full px-2 py-1 text-xs font-semibold text-[#f4f1ea]/80 transition hover:bg-white/10 hover:text-[#f4f1ea]"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add Link</span>
            </button>
          )}
        </div>
        {driveSources.map((src, idx) => (
          <div key={idx} className="flex items-center gap-2">
            <input
              type="text"
              required={idx === 0}
              aria-label={`Google Drive folder link ${idx + 1}`}
              value={src}
              onChange={(e) => {
                const next = [...driveSources];
                next[idx] = e.target.value;
                onChangeDriveSources(next);
              }}
              placeholder="https://drive.google.com/drive/folders/..."
              className="uc-input flex-1 text-xs"
            />
            {driveSources.length > 1 && (
              <button
                type="button"
                aria-label={`Remove Drive link ${idx + 1}`}
                onClick={() => onChangeDriveSources(driveSources.filter((_, i) => i !== idx))}
                className="flex min-h-[40px] min-w-[40px] shrink-0 items-center justify-center rounded-xl border border-white/15 bg-white/[0.04] text-[#f4f1ea]/75 transition hover:bg-white/12 hover:text-[#f4f1ea]"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

interface AccessPanelProps {
  hasPassword: boolean;
  allowDownload: boolean;
  onChangeAllowDownload: (v: boolean) => void;
  allowLikes: boolean;
  onChangeAllowLikes: (v: boolean) => void;
  autoSync: boolean;
  onChangeAutoSync: (v: boolean) => void;
  newPassword: string;
  onChangeNewPassword: (v: string) => void;
  clearPassword: boolean;
  onChangeClearPassword: (v: boolean) => void;
  expiryAction: string;
  manageExpiryOptions: CustomSelectOption<string>[];
  onChangeExpiryAction: (v: string) => void;
  rotatingToken: boolean;
  onRotateManageLink: () => void;
  onOpenDeleteConfirm: () => void;
}

export function AccessPanel({
  hasPassword,
  allowDownload,
  onChangeAllowDownload,
  allowLikes,
  onChangeAllowLikes,
  autoSync,
  onChangeAutoSync,
  newPassword,
  onChangeNewPassword,
  clearPassword,
  onChangeClearPassword,
  expiryAction,
  manageExpiryOptions,
  onChangeExpiryAction,
  rotatingToken,
  onRotateManageLink,
  onOpenDeleteConfirm
}: AccessPanelProps) {
  return (
    <div className="space-y-4">
      <div className="space-y-2.5">
        <p className="text-[11px] font-semibold tracking-wider text-[#f4f1ea]/55 uppercase">
          Client Permissions
        </p>
        <ToggleField
          label="Allow downloads"
          description="Enable single downloads & batch ZIP export"
          checked={allowDownload}
          onChange={onChangeAllowDownload}
          dark
        />
        <ToggleField
          label="Allow client favorites"
          description="Let visitors heart photos for Lightroom selection"
          checked={allowLikes}
          onChange={onChangeAllowLikes}
          dark
        />
        <ToggleField
          label="Auto-sync Drive changes"
          description="Refresh newly added or removed Drive files every 6 hours"
          checked={autoSync}
          onChange={onChangeAutoSync}
          dark
        />
      </div>

      <div className="space-y-3 border-t border-white/10 pt-4">
        <label htmlFor="m-pass" className="block text-xs font-medium text-[#f4f1ea]/80">
          {hasPassword
            ? 'Replace Password (currently protected)'
            : 'Set Password (currently public)'}
        </label>
        <input
          id="m-pass"
          type="password"
          minLength={6}
          maxLength={128}
          value={newPassword}
          disabled={clearPassword}
          onChange={(e) => onChangeNewPassword(e.target.value)}
          placeholder="6–128 chars (leave blank to keep)"
          className="uc-input"
        />
        {hasPassword && (
          <ToggleField
            label="Remove password protection"
            description="Anyone with the share link can open without a password"
            checked={clearPassword}
            onChange={onChangeClearPassword}
            dark
          />
        )}
      </div>

      <div className="border-t border-white/10 pt-4">
        <CustomSelect
          id="m-expiry"
          label="Auto-Expire Link"
          value={expiryAction}
          options={manageExpiryOptions}
          onChange={onChangeExpiryAction}
          dark
        />
      </div>

      <div className="rounded-2xl border border-white/16 bg-white/[0.06] p-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]">
        <p className="text-xs font-semibold text-[#f4f1ea]">Secret Manage Link</p>
        <p className="mt-1 text-xs leading-relaxed text-[#f4f1ea]/65">
          Generate a new Secret Manage Link if you shared or lost the previous one. Older links and
          sessions stop working immediately.
        </p>
        <button
          type="button"
          disabled={rotatingToken}
          onClick={onRotateManageLink}
          className="uc-liquid-glass-btn mt-3 inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-white/18 bg-white/[0.07] px-4 text-xs font-semibold text-[#f4f1ea] disabled:opacity-50"
        >
          <KeyRound className="h-3.5 w-3.5" />
          <span>{rotatingToken ? 'Rotating...' : 'Rotate Manage Link'}</span>
        </button>
      </div>

      <div className="rounded-2xl border border-red-400/30 bg-red-500/12 p-4 shadow-[inset_0_1px_0_rgba(255,180,180,0.14)]">
        <p className="text-xs font-semibold text-red-200">Danger Zone</p>
        <p className="mt-1 text-xs leading-relaxed text-red-200/75">
          Removes this gallery link &amp; likes. Your Google Drive files stay untouched.
        </p>
        <button
          type="button"
          onClick={onOpenDeleteConfirm}
          className="mt-3 inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-red-400/35 bg-red-500/18 px-4 text-xs font-semibold text-red-100 transition hover:bg-red-500/28"
        >
          <Trash2 className="h-3.5 w-3.5" />
          <span>Delete Gallery</span>
        </button>
      </div>
    </div>
  );
}

interface FavoritesPanelProps {
  slug: string;
  likedItems: MediaItem[];
  likeCounts: Record<string, number>;
  copiedLightroom: boolean;
  onCopyLightroom: () => void;
  onExportFavorites: (format: 'txt' | 'csv') => void;
  onInspectItem: (item: MediaItem) => void;
}

export function FavoritesPanel({
  slug,
  likedItems,
  likeCounts,
  copiedLightroom,
  onCopyLightroom,
  onExportFavorites,
  onInspectItem
}: FavoritesPanelProps) {
  return (
    <div className="space-y-4">
      <div className="space-y-3">
        <p className="text-xs leading-relaxed text-[#f4f1ea]/65">
          Export filenames selected by your clients for Lightroom or Capture One filtering.
        </p>

        {likedItems.length > 0 && (
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={onCopyLightroom}
              className="uc-liquid-glass-active inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-full px-3.5 text-xs font-semibold transition hover:brightness-105"
            >
              {copiedLightroom ? (
                <Check className="h-3.5 w-3.5 text-emerald-700" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
              <span>{copiedLightroom ? 'Copied Filenames' : 'Copy for Lightroom'}</span>
            </button>
            <button
              type="button"
              onClick={() => onExportFavorites('txt')}
              className="uc-liquid-glass-btn inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-white/18 bg-white/[0.07] px-3.5 text-xs font-medium text-[#f4f1ea]"
            >
              <Download className="h-3.5 w-3.5" />
              <span>.txt</span>
            </button>
            <button
              type="button"
              onClick={() => onExportFavorites('csv')}
              className="uc-liquid-glass-btn inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-white/18 bg-white/[0.07] px-3.5 text-xs font-medium text-[#f4f1ea]"
            >
              <Download className="h-3.5 w-3.5" />
              <span>.csv</span>
            </button>
          </div>
        )}
      </div>

      {likedItems.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-white/15 bg-white/[0.03] px-4 py-10 text-center">
          <Heart className="mx-auto h-8 w-8 text-[#f4f1ea]/30" />
          <p className="mt-3 text-sm font-medium text-[#f4f1ea]/85">No favorites yet</p>
          <p className="mt-1 text-xs text-[#f4f1ea]/55">
            Once clients click the heart icon on photos, their picks will appear here.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-2.5">
          {likedItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => onInspectItem(item)}
              className="group relative overflow-hidden rounded-xl border border-white/12 bg-black/30 text-left transition hover:border-white/35"
            >
              <div className="relative overflow-hidden">
                <img
                  src={mediaThumbUrl(slug, item.id, 400)}
                  alt={item.name}
                  className="aspect-square w-full object-cover transition duration-300 group-hover:scale-105"
                />
                <span className="absolute top-2 right-2 inline-flex items-center gap-1 rounded-full bg-rose-600/95 px-2 py-0.5 text-[10px] font-semibold text-white shadow-sm">
                  <Heart className="h-2.5 w-2.5 fill-current" />
                  <span>{likeCounts[item.id]}</span>
                </span>
                <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent px-2.5 pt-6 pb-2 text-white opacity-0 transition-opacity duration-200 group-hover:opacity-100">
                  <p className="truncate text-[11px] font-medium">{item.name}</p>
                  {item.folderPath && (
                    <p className="truncate text-[10px] text-white/75">{item.folderPath}</p>
                  )}
                </div>
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

interface SharePanelProps {
  slug: string;
  gallery: PublicGalleryConfig;
  sessionManageToken: string;
  copiedShare: boolean;
  copiedManage: boolean;
  syncing: boolean;
  onCopyShare: () => void;
  onCopyManage: () => void;
  onOpenQr: () => void;
  onSync: () => void;
  onOpenLiveGallery: () => void;
}

export function SharePanel({
  slug,
  gallery,
  sessionManageToken,
  copiedShare,
  copiedManage,
  syncing,
  onCopyShare,
  onCopyManage,
  onOpenQr,
  onSync,
  onOpenLiveGallery
}: SharePanelProps) {
  const shareUrl = `${window.location.origin}/g/${slug}`;
  const manageUrl = sessionManageToken
    ? `${window.location.origin}/g/${slug}/manage#${sessionManageToken}`
    : '';

  return (
    <div className="space-y-4">
      {/* Gallery Summary Card */}
      <div className="rounded-2xl border border-white/16 bg-white/[0.06] p-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]">
        <p className="truncate text-sm font-semibold text-[#f4f1ea]">{gallery.title}</p>
        <p className="mt-0.5 truncate font-mono text-[11px] text-[#f4f1ea]/55">/g/{slug}</p>

        <div className="mt-3 grid grid-cols-3 gap-2 border-t border-white/10 pt-3">
          <div>
            <p className="text-[10px] tracking-wide text-[#f4f1ea]/50 uppercase">Items</p>
            <p className="mt-0.5 text-sm font-semibold text-[#f4f1ea]">{gallery.itemCount}</p>
          </div>
          <div>
            <p className="text-[10px] tracking-wide text-[#f4f1ea]/50 uppercase">Views</p>
            <p className="mt-0.5 text-sm font-semibold text-[#f4f1ea]">{gallery.viewCount}</p>
          </div>
          <div>
            <p className="text-[10px] tracking-wide text-[#f4f1ea]/50 uppercase">Synced</p>
            <p className="mt-0.5 text-xs font-medium text-[#f4f1ea]/85">
              {new Date(gallery.syncedAt).toLocaleDateString()}
            </p>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap gap-1.5">
          <span
            className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${
              gallery.hasPassword
                ? 'bg-amber-500/20 text-amber-200'
                : 'bg-emerald-500/20 text-emerald-200'
            }`}
          >
            {gallery.hasPassword ? 'Password Locked' : 'Public Link'}
          </span>
          <span
            className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${
              gallery.allowDownload
                ? 'bg-white/12 text-[#f4f1ea]/85'
                : 'bg-rose-500/20 text-rose-200'
            }`}
          >
            {gallery.allowDownload ? 'Downloads On' : 'View-Only'}
          </span>
        </div>
      </div>

      {/* Client Share Link */}
      <div className="space-y-2">
        <label htmlFor="share-link-input" className="block text-xs font-medium text-[#f4f1ea]/80">
          Client Share Link
        </label>
        <div className="flex items-center gap-2">
          <input
            id="share-link-input"
            readOnly
            value={shareUrl}
            className="uc-input flex-1 font-mono text-xs"
          />
          <button
            type="button"
            onClick={onCopyShare}
            className="uc-liquid-glass-active inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-full px-4 text-xs font-semibold transition hover:brightness-105"
          >
            {copiedShare ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            <span>{copiedShare ? 'Copied' : 'Copy'}</span>
          </button>
        </div>
      </div>

      {/* QR Code & 4x6 Print Card */}
      <button
        type="button"
        onClick={onOpenQr}
        className="uc-liquid-glass-btn flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full border border-white/18 bg-white/[0.07] px-4 text-xs font-semibold text-[#f4f1ea]"
      >
        <QrCode className="h-4 w-4" />
        <span>QR Code &amp; 4×6 Print Card</span>
      </button>

      {/* Secret Manage Link */}
      {manageUrl && (
        <div className="space-y-2 border-t border-white/10 pt-4">
          <label htmlFor="manage-link-input" className="block text-xs font-medium text-[#f4f1ea]/80">
            Secret Manage Link
          </label>
          <div className="flex items-center gap-2">
            <input
              id="manage-link-input"
              readOnly
              value={manageUrl}
              className="uc-input flex-1 font-mono text-xs"
            />
            <button
              type="button"
              onClick={onCopyManage}
              className="uc-liquid-glass-btn inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-full border border-white/18 bg-white/[0.07] px-4 text-xs font-semibold text-[#f4f1ea]"
            >
              {copiedManage ? (
                <Check className="h-3.5 w-3.5 text-emerald-400" />
              ) : (
                <KeyRound className="h-3.5 w-3.5" />
              )}
              <span>{copiedManage ? 'Copied' : 'Copy'}</span>
            </button>
          </div>
          <p className="text-[11px] leading-relaxed text-[#f4f1ea]/50">
            Keep this link private and bookmark it to return and edit your gallery later.
          </p>
        </div>
      )}

      {/* Quick Actions */}
      <div className="grid grid-cols-2 gap-2 border-t border-white/10 pt-4">
        <button
          type="button"
          disabled={syncing}
          onClick={onSync}
          className="uc-liquid-glass-btn inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-full border border-white/18 bg-white/[0.07] px-3 text-xs font-semibold text-[#f4f1ea] disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} />
          <span>{syncing ? 'Syncing...' : 'Sync Drive'}</span>
        </button>
        <button
          type="button"
          onClick={onOpenLiveGallery}
          className="uc-liquid-glass-active inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-full px-3 text-xs font-semibold transition hover:brightness-105"
        >
          <span>Live Gallery</span>
          <ExternalLink className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
