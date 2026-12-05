import { useMemo, useState } from 'react';
import { Copy, Download, Edit3, LayoutGrid, List, Lock, Search, Trash2 } from 'lucide-react';
import { DEFAULT_POSTER_CONFIG } from '../data/palettes';
import { downloadBlob, exportPosterCompositionRaster, slugifyWords } from '../engine/export';
import { renderPortraitArtwork } from '../engine/portraitEngine';
import {
  filterAndSortCreations,
  getCreationFullBlob,
  type LibraryFilterKind,
  type LibrarySortOrder,
  type StorageStatus,
} from '../storage/gardenDb';
import type { SavedCreation } from '../types/garden';
import { ConfirmDialog } from './ui/ConfirmDialog';
import { EmptyState, ErrorBanner, LoadingSpinner } from './ui/Controls';

interface MyGardenViewProps {
  creations: SavedCreation[];
  loading: boolean;
  storageStatus: StorageStatus;
  storageError: string | null;
  onOpen: (creation: SavedCreation) => void;
  onRename: (id: string, title: string) => Promise<void>;
  onDuplicate: (id: string) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onClearAll: () => Promise<void>;
  onGoType: () => void;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function MyGardenView({
  creations,
  loading,
  storageStatus,
  storageError,
  onOpen,
  onRename,
  onDuplicate,
  onDelete,
  onClearAll,
  onGoType,
}: MyGardenViewProps) {
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [query, setQuery] = useState('');
  const [filterKind, setFilterKind] = useState<LibraryFilterKind>('all');
  const [sortOrder, setSortOrder] = useState<LibrarySortOrder>('newest');

  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftTitle, setDraftTitle] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const visibleCreations = useMemo(
    () => filterAndSortCreations(creations, query, filterKind, sortOrder),
    [creations, query, filterKind, sortOrder]
  );

  const startRename = (c: SavedCreation) => {
    setActionError(null);
    setEditingId(c.id);
    setDraftTitle(c.title);
  };

  const commitRename = async (id: string) => {
    const trimmed = draftTitle.trim();
    if (!trimmed) {
      setEditingId(null);
      return;
    }
    setActionError(null);
    try {
      await onRename(id, trimmed);
      setEditingId(null);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to rename creation.');
    }
  };

  const handleDuplicate = async (id: string) => {
    setActionError(null);
    setBusyId(id);
    try {
      await onDuplicate(id);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to duplicate creation.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (id: string) => {
    setActionError(null);
    setBusyId(id);
    try {
      await onDelete(id);
      setConfirmDeleteId(null);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to delete creation.');
    } finally {
      setBusyId(null);
    }
  };

  const handleClearAll = async () => {
    setActionError(null);
    try {
      await onClearAll();
      setConfirmClearAll(false);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to clear local library.');
    }
  };

  const downloadFullRes = async (c: SavedCreation) => {
    setActionError(null);
    setBusyId(c.id);
    const slug = slugifyWords(c.title || c.text || 'garden');
    try {
      // 1. Prefer stored full-resolution Blob when available
      const storedFull = await getCreationFullBlob(c.id).catch(() => null);
      if (storedFull && storedFull.size > 0) {
        downloadBlob(storedFull, `${slug}-${c.kind}-fullres.png`);
        return;
      }

      // 2. Otherwise regenerate directly at full target resolution
      if (c.kind === 'portrait' && c.portraitState?.imageDataUrl) {
        const img = await new Promise<HTMLImageElement>((resolve, reject) => {
          const el = new Image();
          el.onload = () => resolve(el);
          el.onerror = () => reject(new Error('Could not load saved portrait source image.'));
          el.src = c.portraitState!.imageDataUrl;
        });
        const off = document.createElement('canvas');
        try {
          renderPortraitArtwork(off, img, c.portraitState.config, 1);
          const blob = await new Promise<Blob | null>((r) => off.toBlob(r, 'image/png'));
          if (!blob) throw new Error('Failed to encode full-resolution PNG.');
          downloadBlob(blob, `${slug}-${off.width}x${off.height}.png`);
        } finally {
          off.width = 0;
          off.height = 0;
        }
      } else if (c.kind === 'poster' && c.posterConfig) {
        await exportPosterCompositionRaster(c.posterConfig, c.config, 10000, {
          format: 'png',
          scale: 1,
        });
      } else {
        await exportPosterCompositionRaster(
          {
            ...DEFAULT_POSTER_CONFIG,
            words: c.text || c.title,
            seed: c.seed,
            format: 'desktop',
          },
          c.config,
          10000,
          { format: 'png', scale: 1 }
        );
      }
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to download full-resolution artwork.');
    } finally {
      setBusyId(null);
    }
  };

  const combinedError = actionError || storageError;

  return (
    <div className="h-full overflow-y-auto bg-[#111110] text-[#EDEDED] px-6 md:px-10 pt-24 pb-16">
      <div className="max-w-6xl mx-auto">
        <header className="flex flex-wrap items-end justify-between gap-4 mb-6">
          <div>
            <p className="text-[11px] font-mono-ui uppercase tracking-[0.12em] text-[#8C8C88] mb-2">
              My Garden · Local Library
            </p>
            <h1 className="font-playfair text-3xl md:text-5xl text-white">
              Saved creations
            </h1>
          </div>

          <div className="flex items-center gap-3">
            {storageStatus.usedBytes !== null && (
              <span className="text-[11px] font-mono-ui text-[#8C8C88]">
                {formatBytes(storageStatus.usedBytes)} used locally
              </span>
            )}
            {creations.length > 0 && (
              <button
                type="button"
                onClick={() => setConfirmClearAll(true)}
                className="px-4 py-2 rounded-full border border-[#3A2828] text-xs font-mono-ui text-[#E5989B] hover:border-[#E5989B] transition-colors"
              >
                Clear local library
              </button>
            )}
          </div>
        </header>

        {/* Privacy notice */}
        <div className="mb-6 flex items-center gap-2 text-[11px] font-mono-ui text-[#8C8C88]">
          <Lock className="w-3.5 h-3.5 text-[#A8A08A] shrink-0" />
          <span>
            All creations remain privately on your device in IndexedDB. Clearing browser site data will remove saved work.
          </span>
        </div>

        {/* Search, Filter, Sort & View Toolbar */}
        {creations.length > 0 && (
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[240px]">
              <div className="relative flex-1 max-w-xs">
                <Search className="w-3.5 h-3.5 text-[#8C8C88] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search creations…"
                  aria-label="Search saved creations"
                  className="w-full bg-[#161615] border border-[#2E2E2C] focus:border-white rounded-full pl-9 pr-3.5 py-2 text-xs font-mono-ui text-white outline-none"
                />
              </div>

              <div className="inline-flex items-center p-1 gap-1 rounded-full bg-[#161615] border border-[#262624]">
                {(['all', 'garden', 'portrait', 'poster'] as LibraryFilterKind[]).map((fk) => (
                  <button
                    key={fk}
                    type="button"
                    onClick={() => setFilterKind(fk)}
                    aria-pressed={filterKind === fk}
                    className={`px-3 py-1 rounded-full text-[11px] font-mono-ui capitalize transition-colors ${
                      filterKind === fk ? 'bg-white text-black font-medium' : 'text-[#8C8C88] hover:text-white'
                    }`}
                  >
                    {fk}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-2">
              <select
                value={sortOrder}
                onChange={(e) => setSortOrder(e.target.value as LibrarySortOrder)}
                aria-label="Sort creations"
                className="bg-[#161615] border border-[#2E2E2C] rounded-full px-3 py-2 text-xs font-mono-ui text-white outline-none"
              >
                <option value="newest">Newest first</option>
                <option value="oldest">Oldest first</option>
                <option value="title">Name (A–Z)</option>
              </select>

              <div className="inline-flex items-center p-1 gap-1 rounded-full bg-[#161615] border border-[#262624]">
                <button
                  type="button"
                  onClick={() => setViewMode('grid')}
                  aria-label="Grid view"
                  aria-pressed={viewMode === 'grid'}
                  className={`p-1.5 rounded-full ${viewMode === 'grid' ? 'bg-white text-black' : 'text-[#8C8C88] hover:text-white'}`}
                >
                  <LayoutGrid className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('list')}
                  aria-label="List view"
                  aria-pressed={viewMode === 'list'}
                  className={`p-1.5 rounded-full ${viewMode === 'list' ? 'bg-white text-black' : 'text-[#8C8C88] hover:text-white'}`}
                >
                  <List className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        )}

        <div className="mb-6">
          <ErrorBanner message={combinedError} onDismiss={() => setActionError(null)} />
        </div>

        {loading ? (
          <div className="py-16">
            <LoadingSpinner label="Loading local garden library…" />
          </div>
        ) : creations.length === 0 ? (
          <EmptyState
            title="Your garden library is empty"
            description="Type a word in Letterbloom, design a poster, or create a Bloom Portrait, then click Save to store it locally in your browser (IndexedDB). No account required."
            action={
              <button
                type="button"
                onClick={onGoType}
                className="px-6 py-2.5 rounded-full bg-white text-black text-xs font-mono-ui font-medium hover:bg-white/90 transition-colors"
              >
                Create your first garden
              </button>
            }
          />
        ) : visibleCreations.length === 0 ? (
          <EmptyState
            title="No matching creations"
            description="Try clearing your search filter or switching artwork type."
            action={
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  setFilterKind('all');
                }}
                className="px-5 py-2 rounded-full border border-[#2E2E2C] text-xs font-mono-ui text-white hover:border-white"
              >
                Reset filters
              </button>
            }
          />
        ) : viewMode === 'grid' ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {visibleCreations.map((c) => {
              const isBusy = busyId === c.id;
              const isConfirmingDel = confirmDeleteId === c.id;
              return (
                <article
                  key={c.id}
                  className="rounded-2xl bg-[#161615] border border-[#262624] overflow-hidden flex flex-col"
                >
                  <div className="aspect-square w-full bg-[#111110] overflow-hidden relative">
                    <img
                      src={c.thumbnailDataUrl}
                      alt={c.title}
                      className="w-full h-full object-contain"
                    />
                    <span className="absolute top-3 left-3 px-2.5 py-1 rounded-full bg-black/70 text-[10px] font-mono-ui uppercase tracking-wider text-white border border-white/15">
                      {c.kind}
                    </span>
                  </div>

                  <div className="p-4 flex flex-col gap-3">
                    <div>
                      {editingId === c.id ? (
                        <input
                          type="text"
                          value={draftTitle}
                          autoFocus
                          onChange={(e) => setDraftTitle(e.target.value)}
                          onBlur={() => void commitRename(c.id)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') void commitRename(c.id);
                            if (e.key === 'Escape') setEditingId(null);
                          }}
                          className="w-full bg-[#0E0E0D] border border-white rounded-lg px-2 py-1 text-sm text-white font-playfair outline-none"
                        />
                      ) : (
                        <h3 className="font-playfair text-lg text-white truncate">{c.title}</h3>
                      )}
                      <p className="text-[11px] font-mono-ui text-[#8C8C88]">
                        {new Date(c.updatedAt).toLocaleDateString(undefined, {
                          month: 'short',
                          day: 'numeric',
                          year: 'numeric',
                        })}
                      </p>
                    </div>

                    {isConfirmingDel ? (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleDelete(c.id)}
                          className="flex-1 py-2 rounded-full bg-[#C83A30] text-white text-xs font-mono-ui font-medium hover:opacity-90 disabled:opacity-50"
                        >
                          {isBusy ? 'Deleting…' : 'Confirm delete'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-4 py-2 rounded-full border border-[#2E2E2C] text-xs font-mono-ui text-[#BDBDBD] hover:text-white"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onOpen(c)}
                          className="flex-1 py-2 rounded-full bg-white text-black text-xs font-mono-ui font-medium hover:bg-white/90 transition-colors"
                        >
                          Open &amp; Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => startRename(c)}
                          aria-label={`Rename ${c.title}`}
                          className="p-2 rounded-full border border-[#2E2E2C] text-[#BDBDBD] hover:text-white hover:border-white transition-colors"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleDuplicate(c.id)}
                          aria-label={`Duplicate ${c.title}`}
                          className="p-2 rounded-full border border-[#2E2E2C] text-[#BDBDBD] hover:text-white hover:border-white disabled:opacity-50 transition-colors"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void downloadFullRes(c)}
                          aria-label={`Download full resolution ${c.title}`}
                          className="p-2 rounded-full border border-[#2E2E2C] text-[#BDBDBD] hover:text-white hover:border-white disabled:opacity-50 transition-colors"
                        >
                          <Download className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(c.id)}
                          aria-label={`Delete ${c.title}`}
                          className="p-2 rounded-full border border-[#2E2E2C] text-[#BDBDBD] hover:text-[#E5989B] hover:border-[#E5989B] transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <div className="space-y-3">
            {visibleCreations.map((c) => {
              const isBusy = busyId === c.id;
              const isConfirmingDel = confirmDeleteId === c.id;
              return (
                <article
                  key={c.id}
                  className="rounded-2xl bg-[#161615] border border-[#262624] p-3 flex flex-wrap items-center justify-between gap-4"
                >
                  <div className="flex items-center gap-4 min-w-0 flex-1">
                    <img
                      src={c.thumbnailDataUrl}
                      alt={c.title}
                      className="w-16 h-16 rounded-xl object-contain bg-[#111110] shrink-0"
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <h3 className="font-playfair text-lg text-white truncate">{c.title}</h3>
                        <span className="px-2 py-0.5 rounded-full bg-black/70 text-[10px] font-mono-ui uppercase text-[#BDBDBD] border border-white/10">
                          {c.kind}
                        </span>
                      </div>
                      <p className="text-[11px] font-mono-ui text-[#8C8C88]">
                        {new Date(c.updatedAt).toLocaleDateString(undefined, {
                          month: 'short',
                          day: 'numeric',
                          year: 'numeric',
                        })}
                      </p>
                    </div>
                  </div>

                  {isConfirmingDel ? (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleDelete(c.id)}
                        className="px-4 py-2 rounded-full bg-[#C83A30] text-white text-xs font-mono-ui"
                      >
                        Confirm delete
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="px-3 py-2 rounded-full border border-[#2E2E2C] text-xs font-mono-ui text-[#BDBDBD]"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onOpen(c)}
                        className="px-4 py-2 rounded-full bg-white text-black text-xs font-mono-ui font-medium"
                      >
                        Open &amp; Edit
                      </button>
                      <button type="button" onClick={() => startRename(c)} aria-label={`Rename ${c.title}`} className="p-2 rounded-full border border-[#2E2E2C] text-[#BDBDBD] hover:text-white">
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button type="button" disabled={isBusy} onClick={() => void handleDuplicate(c.id)} aria-label={`Duplicate ${c.title}`} className="p-2 rounded-full border border-[#2E2E2C] text-[#BDBDBD] hover:text-white">
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                      <button type="button" disabled={isBusy} onClick={() => void downloadFullRes(c)} aria-label={`Download full resolution ${c.title}`} className="p-2 rounded-full border border-[#2E2E2C] text-[#BDBDBD] hover:text-white">
                        <Download className="w-3.5 h-3.5" />
                      </button>
                      <button type="button" onClick={() => setConfirmDeleteId(c.id)} aria-label={`Delete ${c.title}`} className="p-2 rounded-full border border-[#2E2E2C] text-[#BDBDBD] hover:text-[#E5989B]">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </div>

      <ConfirmDialog
        open={confirmClearAll}
        title="Clear local library?"
        message={`This will permanently delete all ${creations.length} saved creations from your browser's IndexedDB storage.`}
        confirmLabel="Clear all"
        destructive
        onCancel={() => setConfirmClearAll(false)}
        onConfirm={() => void handleClearAll()}
      />
    </div>
  );
}
