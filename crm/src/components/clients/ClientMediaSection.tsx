import React, { useState, useRef, useMemo, useEffect } from 'react';
import {
  Image as ImageIcon, Video, UploadCloud, Plus, Play, Trash2,
  Download, X, Maximize2, Loader2, AlertTriangle, LayoutGrid,
} from 'lucide-react';
import { ClientMediaItem } from '@/types/client360Types';
import { ClientMediaModals } from './ClientMediaModals';

const MAX_PHOTOS_AT_A_GLANCE = 8;

interface ClientMediaSectionProps {
  clientId: string;
  clientName: string;
  media: ClientMediaItem[];
  onUploadMedia: (files: File[]) => Promise<void>;
  onDeleteMedia: (mediaId: string) => Promise<void>;
  isFullTab?: boolean;
  onOpenFullGallery?: () => void;
}

export function ClientMediaSection({
  clientId: _clientId,
  clientName,
  media,
  onUploadMedia,
  onDeleteMedia,
  isFullTab = false,
  onOpenFullGallery,
}: ClientMediaSectionProps) {
  const [filter, setFilter] = useState<'all' | 'photo' | 'video'>('all');
  const [isFullGalleryOpen, setIsFullGalleryOpen] = useState<boolean>(false);
  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [selectedPhotoIndex, setSelectedPhotoIndex] = useState<number | null>(null);
  const [selectedVideo, setSelectedVideo] = useState<ClientMediaItem | null>(null);
  const [deletingMediaId, setDeletingMediaId] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const dropZoneRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setIsFullGalleryOpen(false);
  }, [_clientId]);

  const photos = useMemo(() => media.filter((m) => m.mediaType === 'photo'), [media]);
  const videos = useMemo(() => media.filter((m) => m.mediaType === 'video'), [media]);

  const filteredMedia = useMemo(() => {
    if (filter === 'photo') return photos;
    if (filter === 'video') return videos;
    return media;
  }, [filter, photos, videos, media]);

  const remainingCount = Math.max(0, filteredMedia.length - MAX_PHOTOS_AT_A_GLANCE);
  const visibleMedia = useMemo(
    () => (isFullTab ? filteredMedia : filteredMedia.slice(0, MAX_PHOTOS_AT_A_GLANCE)),
    [filteredMedia, isFullTab]
  );

  const handleOpenFullGallery = () => {
    setIsFullGalleryOpen(true);
    onOpenFullGallery?.();
  };

  const handleFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setUploadError(null);
    setIsUploading(true);
    try {
      await onUploadMedia(Array.from(fileList));
    } catch (err: unknown) {
      setUploadError(err instanceof Error ? err.message : 'Failed to upload media files.');
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (dropZoneRef.current && !dropZoneRef.current.contains(e.relatedTarget as Node)) {
      setIsDragging(false);
    }
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      await handleFiles(e.dataTransfer.files);
    }
  };

  const confirmDelete = async () => {
    if (!deletingMediaId) return;
    setIsDeleting(true);
    try {
      await onDeleteMedia(deletingMediaId);
      setDeletingMediaId(null);
    } catch {
      // Handled silently or toast
    } finally {
      setIsDeleting(false);
    }
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (selectedPhotoIndex !== null) {
        if (e.key === 'Escape') setSelectedPhotoIndex(null);
        if (e.key === 'ArrowLeft') {
          setSelectedPhotoIndex((prev) => (prev !== null && prev > 0 ? prev - 1 : photos.length - 1));
        }
        if (e.key === 'ArrowRight') {
          setSelectedPhotoIndex((prev) => (prev !== null && prev < photos.length - 1 ? prev + 1 : 0));
        }
      }
      if (selectedVideo !== null && e.key === 'Escape') setSelectedVideo(null);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedPhotoIndex, photos.length, selectedVideo]);

  const formatDate = (dateStr: string) => {
    if (!dateStr) return 'Recently';
    try {
      return new Date(dateStr).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
    } catch {
      return 'Recently';
    }
  };

  return (
    <div
      ref={dropZoneRef}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className={`light-glass-card rounded-2xl p-4 space-y-3 relative transition-all ${
        isDragging ? 'ring-4 ring-sky-400/80 border-sky-400 bg-sky-50/60 dark:bg-sky-950/30' : ''
      }`}
    >
      <input
        type="file"
        ref={fileInputRef}
        onChange={(e) => handleFiles(e.target.files)}
        multiple
        accept="image/*,video/*"
        className="hidden"
      />

      {isDragging && (
        <div className="absolute inset-0 z-30 rounded-2xl bg-sky-500/10 backdrop-blur-xs flex flex-col items-center justify-center border-2 border-dashed border-sky-500 pointer-events-none">
          <UploadCloud size={40} className="text-sky-600 dark:text-sky-400 animate-bounce mb-1.5" />
          <p className="font-extrabold text-xs text-sky-800 dark:text-sky-200">Drop photos or videos to upload</p>
        </div>
      )}

      {/* Consolidated Single Header & Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-sky-50 dark:bg-sky-500/10 border border-sky-100 dark:border-sky-500/20 flex items-center justify-center text-sky-500">
              <ImageIcon size={15} />
            </div>
            <h3 className="font-bold text-sm text-slate-900 dark:text-white tracking-tight">Photos & Videos</h3>
          </div>

          {media.length > 0 && (
            <div className="flex items-center gap-1 bg-slate-100/90 dark:bg-slate-800/80 p-0.5 rounded-lg text-[11px]">
              {(['all', 'photo', 'video'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setFilter(tab)}
                  className={`px-2.5 py-1 rounded-md font-bold transition-all cursor-pointer flex items-center gap-1 ${
                    filter === tab
                      ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-2xs'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <span>{tab === 'all' ? `All (${media.length})` : tab === 'photo' ? `Photos (${photos.length})` : `Videos (${videos.length})`}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="flex items-center gap-2">
          {remainingCount > 0 && !isFullTab && !isFullGalleryOpen && (
            <button
              type="button"
              onClick={handleOpenFullGallery}
              data-testid="media-remaining-chip"
              title={`Open full gallery (${remainingCount} more)`}
              aria-label={`Open full gallery (+${remainingCount} more photos)`}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-sky-50 dark:bg-sky-500/15 hover:bg-sky-100 dark:hover:bg-sky-500/25 border border-sky-200 dark:border-sky-500/30 text-sky-700 dark:text-sky-300 text-xs font-extrabold transition-all cursor-pointer"
            >
              <span>+{remainingCount}</span>
            </button>
          )}

          {media.length > 0 && !isFullTab && (
            <button
              type="button"
              onClick={handleOpenFullGallery}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200/80 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 text-xs font-semibold transition-colors cursor-pointer"
              title="Open full media gallery"
            >
              <LayoutGrid size={12} />
              <span className="hidden sm:inline">Gallery</span>
            </button>
          )}

          <button
            type="button"
            disabled={isUploading}
            onClick={() => fileInputRef.current?.click()}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-700 dark:hover:bg-sky-500 text-white text-xs font-bold shadow-xs transition-all cursor-pointer disabled:opacity-50"
          >
            {isUploading ? <Loader2 size={13} className="animate-spin" /> : <Plus size={13} className="stroke-[2.5]" />}
            <span>{isUploading ? 'Uploading...' : 'Add Media'}</span>
          </button>
        </div>
      </div>

      {uploadError && (
        <div className="flex items-center justify-between p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60 text-xs text-rose-800 dark:text-rose-300 font-semibold">
          <div className="flex items-center gap-2"><AlertTriangle size={14} className="shrink-0 text-rose-600" /><span>{uploadError}</span></div>
          <button onClick={() => setUploadError(null)} className="text-rose-500 hover:text-rose-700"><X size={14} /></button>
        </div>
      )}

      {media.length === 0 ? (
        <div
          onClick={() => fileInputRef.current?.click()}
          className="border border-dashed border-sky-200 dark:border-sky-500/30 rounded-xl bg-sky-50/25 dark:bg-sky-950/20 py-6 px-4 flex items-center justify-center gap-3 cursor-pointer hover:border-sky-400 hover:bg-sky-50/50 transition-all group select-none"
        >
          <div className="w-9 h-9 rounded-xl bg-white dark:bg-slate-800 shadow-2xs border border-sky-100 dark:border-white/10 flex items-center justify-center text-sky-600 dark:text-sky-400 group-hover:scale-105 transition-transform">
            <UploadCloud size={18} />
          </div>
          <div className="text-left">
            <h4 className="font-bold text-xs text-slate-900 dark:text-white">No photos or videos added yet</h4>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">Drop files here or click <strong className="text-sky-600 dark:text-sky-400">Add Media</strong> to upload</p>
          </div>
        </div>
      ) : filteredMedia.length === 0 ? (
        <div className="py-5 text-center text-xs text-slate-400 dark:text-slate-500 italic">No {filter === 'photo' ? 'photos' : 'videos'} found for this client.</div>
      ) : (
        /* Sleek 8-Column Single-Row At-a-Glance Thumbnail Strip */
        <div
          data-testid="client-media-grid"
          className={`grid ${isFullTab ? 'grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-3' : 'grid-cols-2 sm:grid-cols-4 md:grid-cols-8 gap-2.5'}`}
        >
          {visibleMedia.map((item) => {
            const isVid = item.mediaType === 'video';
            const photoIdx = !isVid ? photos.findIndex((p) => p.id === item.id) : -1;
            return (
              <div
                key={item.id}
                data-testid={isFullGalleryOpen ? 'client-media-preview-card' : 'client-media-card'}
                onClick={() => (isVid ? setSelectedVideo(item) : photoIdx !== -1 && setSelectedPhotoIndex(photoIdx))}
                className="group relative aspect-square rounded-xl overflow-hidden bg-slate-100 dark:bg-slate-900 border border-slate-200/80 dark:border-white/10 shadow-2xs hover:shadow-md hover:border-sky-400 dark:hover:border-sky-400 transition-all cursor-pointer"
              >
                {isVid ? (
                  <>
                    <video src={item.url} preload="metadata" className="w-full h-full object-cover opacity-85 group-hover:scale-105 transition-transform duration-300" />
                    <div className="absolute inset-0 flex items-center justify-center bg-black/25">
                      <div className="w-8 h-8 rounded-full bg-white/90 text-sky-600 flex items-center justify-center shadow-md"><Play size={14} className="fill-current ml-0.5" /></div>
                    </div>
                  </>
                ) : (
                  <img src={item.url} alt={item.name} loading="lazy" className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300" />
                )}

                {/* Hover Quick Actions */}
                <div className="absolute top-1.5 right-1.5 flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity z-10">
                  <button
                    type="button"
                    onClick={(e) => { e.stopPropagation(); if (isVid) setSelectedVideo(item); else if (photoIdx !== -1) setSelectedPhotoIndex(photoIdx); }}
                    title="Expand View"
                    className="p-1 rounded-md bg-black/75 hover:bg-black text-white cursor-pointer"
                  >
                    <Maximize2 size={11} />
                  </button>
                  <a
                    href={item.url}
                    download={item.name}
                    onClick={(e) => e.stopPropagation()}
                    title="Download file"
                    className="p-1 rounded-md bg-black/75 hover:bg-black text-white cursor-pointer"
                  >
                    <Download size={11} />
                  </a>
                  <button
                    type="button"
                    onClick={(e) => { e.stopPropagation(); setDeletingMediaId(item.id); }}
                    title="Delete"
                    className="p-1 rounded-md bg-rose-600/90 hover:bg-rose-600 text-white cursor-pointer"
                  >
                    <Trash2 size={11} />
                  </button>
                </div>

                {/* Subtle Bottom Caption on Hover */}
                <div className="absolute inset-x-0 bottom-0 p-2 bg-gradient-to-t from-black/85 via-black/40 to-transparent opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none">
                  <div className="text-[10.5px] font-semibold text-white truncate">{item.name}</div>
                  <div className="text-[9.5px] text-slate-300 truncate">{formatDate(item.createdAt)}</div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <ClientMediaModals
        clientName={clientName}
        media={media}
        photos={photos}
        videos={videos}
        filteredMedia={filteredMedia}
        filter={filter}
        setFilter={setFilter}
        isFullGalleryOpen={isFullGalleryOpen}
        setIsFullGalleryOpen={setIsFullGalleryOpen}
        isUploading={isUploading}
        onTriggerUpload={() => fileInputRef.current?.click()}
        selectedPhotoIndex={selectedPhotoIndex}
        setSelectedPhotoIndex={setSelectedPhotoIndex}
        selectedVideo={selectedVideo}
        setSelectedVideo={setSelectedVideo}
        deletingMediaId={deletingMediaId}
        setDeletingMediaId={setDeletingMediaId}
        isDeleting={isDeleting}
        confirmDelete={confirmDelete}
        formatDate={formatDate}
      />
    </div>
  );
}


