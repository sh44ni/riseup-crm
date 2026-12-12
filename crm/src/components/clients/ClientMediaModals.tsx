import React from 'react';
import {
  Image as ImageIcon, Video, Trash2, Download, ChevronLeft,
  ChevronRight, Clock, User, Loader2, Play, Maximize2, Plus,
} from 'lucide-react';
import { ClientMediaItem } from '@/types/client360Types';
import { CrmModal } from '@/components/common/CrmModal';

interface ClientMediaModalsProps {
  clientName: string;
  media: ClientMediaItem[];
  photos: ClientMediaItem[];
  videos: ClientMediaItem[];
  filteredMedia: ClientMediaItem[];
  filter: 'all' | 'photo' | 'video';
  setFilter: (f: 'all' | 'photo' | 'video') => void;
  isFullGalleryOpen: boolean;
  setIsFullGalleryOpen: (open: boolean) => void;
  isUploading: boolean;
  onTriggerUpload: () => void;
  selectedPhotoIndex: number | null;
  setSelectedPhotoIndex: React.Dispatch<React.SetStateAction<number | null>>;
  selectedVideo: ClientMediaItem | null;
  setSelectedVideo: React.Dispatch<React.SetStateAction<ClientMediaItem | null>>;
  deletingMediaId: string | null;
  setDeletingMediaId: React.Dispatch<React.SetStateAction<string | null>>;
  isDeleting: boolean;
  confirmDelete: () => Promise<void>;
  formatDate: (dateStr: string) => string;
}

export function ClientMediaModals({
  clientName,
  media,
  photos,
  videos,
  filteredMedia,
  filter,
  setFilter,
  isFullGalleryOpen,
  setIsFullGalleryOpen,
  isUploading,
  onTriggerUpload,
  selectedPhotoIndex,
  setSelectedPhotoIndex,
  selectedVideo,
  setSelectedVideo,
  deletingMediaId,
  setDeletingMediaId,
  isDeleting,
  confirmDelete,
  formatDate,
}: ClientMediaModalsProps) {
  const activePhoto = selectedPhotoIndex !== null ? photos[selectedPhotoIndex] : null;

  return (
    <>
      {/* FULL GALLERY MODAL */}
      <CrmModal
        isOpen={isFullGalleryOpen}
        onClose={() => setIsFullGalleryOpen(false)}
        title={`${clientName} • Media Gallery`}
        subtitle={`${media.length} total files (${photos.length} photos, ${videos.length} videos)`}
        badge={{ label: 'Full Gallery', variant: 'sky' }}
        icon={<ImageIcon size={18} />}
        maxWidth="4xl"
        footer={
          <div className="flex items-center justify-between gap-3 w-full">
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Showing {filteredMedia.length} {filteredMedia.length === 1 ? 'item' : 'items'}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={isUploading}
                onClick={onTriggerUpload}
                className="btn-alive-sheen flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold transition-all cursor-pointer disabled:opacity-50"
              >
                {isUploading ? <Loader2 size={13} className="animate-spin" /> : <Plus size={13} />}
                <span>{isUploading ? 'Uploading...' : 'Add Photos / Videos'}</span>
              </button>
              <button
                type="button"
                onClick={() => setIsFullGalleryOpen(false)}
                className="px-3.5 py-1.5 rounded-xl border border-slate-200 dark:border-white/10 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        }
      >
        <div className="p-4 sm:p-5 space-y-4">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800/80 p-1 rounded-xl text-xs">
              {(['all', 'photo', 'video'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setFilter(tab)}
                  className={`px-3 py-1 rounded-lg font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                    filter === tab
                      ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-2xs'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {tab === 'photo' && <ImageIcon size={12} />}
                  {tab === 'video' && <Video size={12} />}
                  <span>
                    {tab === 'all' ? `All (${media.length})` : tab === 'photo' ? `Photos (${photos.length})` : `Videos (${videos.length})`}
                  </span>
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 gap-3 max-h-[62vh] overflow-y-auto pr-1">
            {filteredMedia.map((item) => {
              const isVid = item.mediaType === 'video';
              const photoIdx = !isVid ? photos.findIndex((p) => p.id === item.id) : -1;
              return (
                <div
                  key={item.id}
                  data-testid="client-media-card"
                  onClick={() => (isVid ? setSelectedVideo(item) : photoIdx !== -1 && setSelectedPhotoIndex(photoIdx))}
                  className="group relative aspect-square rounded-xl overflow-hidden bg-slate-900 border border-slate-200/80 dark:border-white/10 shadow-2xs hover:shadow-md hover:border-sky-400 transition-all cursor-pointer"
                >
                  {isVid ? (
                    <>
                      <video src={item.url} preload="metadata" className="w-full h-full object-cover opacity-85 group-hover:scale-105 transition-transform duration-300" />
                      <div className="absolute inset-0 flex items-center justify-center bg-black/25">
                        <div className="w-9 h-9 rounded-full bg-white/90 text-sky-600 flex items-center justify-center shadow-md"><Play size={16} className="fill-current ml-0.5" /></div>
                      </div>
                    </>
                  ) : (
                    <img src={item.url} alt={item.name} loading="lazy" className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300" />
                  )}
                  <div className="absolute top-1.5 right-1.5 flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                    <a href={item.url} download={item.name} onClick={(e) => e.stopPropagation()} title="Download" className="p-1.5 rounded-lg bg-black/75 hover:bg-black text-white"><Download size={12} /></a>
                    <button type="button" onClick={(e) => { e.stopPropagation(); setDeletingMediaId(item.id); }} title="Delete" className="p-1.5 rounded-lg bg-rose-600/90 hover:bg-rose-600 text-white cursor-pointer"><Trash2 size={12} /></button>
                  </div>
                  <div className="absolute inset-x-0 bottom-0 p-2 bg-gradient-to-t from-black/85 via-black/45 to-transparent opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none">
                    <div className="text-[11px] font-semibold text-white truncate">{item.name}</div>
                    <div className="text-[10px] text-slate-300 truncate">{formatDate(item.createdAt)}</div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </CrmModal>

      {/* PHOTO VIEWER MODAL */}
      <CrmModal
        isOpen={!!activePhoto}
        onClose={() => setSelectedPhotoIndex(null)}
        title={activePhoto?.name || 'Photo'}
        subtitle={activePhoto ? `${clientName} • Photo ${(selectedPhotoIndex ?? 0) + 1} of ${photos.length}` : undefined}
        badge={{ label: 'Photo', variant: 'sky' }}
        icon={<ImageIcon size={18} />}
        maxWidth="4xl"
        footer={
          activePhoto ? (
            <div className="flex flex-wrap items-center justify-between gap-3 w-full">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                <span className="flex items-center gap-1"><User size={12} /> Uploaded by <strong className="text-slate-700 dark:text-slate-200">{activePhoto.uploadedBy || 'Staff'}</strong></span>
                <span className="flex items-center gap-1"><Clock size={12} /> {formatDate(activePhoto.createdAt)}</span>
                {activePhoto.fileSize && <span>{activePhoto.fileSize}</span>}
              </div>
              <div className="flex items-center gap-2">
                <button type="button" onClick={() => { setDeletingMediaId(activePhoto.id); setSelectedPhotoIndex(null); }} className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl border border-rose-200 dark:border-rose-900/50 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 text-xs font-bold cursor-pointer"><Trash2 size={13} /><span>Delete</span></button>
                <a href={activePhoto.url} download={activePhoto.name} className="btn-alive-sheen flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold shadow-xs cursor-pointer"><Download size={13} /><span>Download</span></a>
                <button type="button" onClick={() => setSelectedPhotoIndex(null)} className="px-3.5 py-1.5 rounded-xl border border-slate-200 dark:border-white/10 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer">Close</button>
              </div>
            </div>
          ) : undefined
        }
      >
        {activePhoto && (
          <div className="relative p-4 sm:p-5 modal-inner-tile flex items-center justify-center min-h-[240px]">
            {photos.length > 1 && (
              <button type="button" onClick={() => setSelectedPhotoIndex((prev) => (prev !== null && prev > 0 ? prev - 1 : photos.length - 1))} className="absolute left-3 z-10 p-2 rounded-full bg-white/90 dark:bg-slate-800/90 hover:bg-white text-slate-700 dark:text-slate-200 shadow-md border border-slate-200/80 cursor-pointer" title="Previous photo"><ChevronLeft size={18} /></button>
            )}
            <img src={activePhoto.url} alt={activePhoto.name} className="max-h-[65vh] max-w-full w-auto object-contain rounded-xl shadow-lg" />
            {photos.length > 1 && (
              <button type="button" onClick={() => setSelectedPhotoIndex((prev) => (prev !== null && prev < photos.length - 1 ? prev + 1 : 0))} className="absolute right-3 z-10 p-2 rounded-full bg-white/90 dark:bg-slate-800/90 hover:bg-white text-slate-700 dark:text-slate-200 shadow-md border border-slate-200/80 cursor-pointer" title="Next photo"><ChevronRight size={18} /></button>
            )}
          </div>
        )}
      </CrmModal>

      {/* VIDEO PLAYBACK MODAL */}
      <CrmModal
        isOpen={!!selectedVideo}
        onClose={() => setSelectedVideo(null)}
        title={selectedVideo?.name || 'Video'}
        subtitle={selectedVideo ? clientName : undefined}
        badge={{ label: 'Video', variant: 'purple' }}
        icon={<Video size={18} />}
        maxWidth="4xl"
        footer={
          selectedVideo ? (
            <div className="flex flex-wrap items-center justify-between gap-3 w-full">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                <span className="flex items-center gap-1"><User size={12} /> Uploaded by <strong className="text-slate-700 dark:text-slate-200">{selectedVideo.uploadedBy || 'Staff'}</strong></span>
                <span className="flex items-center gap-1"><Clock size={12} /> {formatDate(selectedVideo.createdAt)}</span>
              </div>
              <div className="flex items-center gap-2">
                <button type="button" onClick={() => { setDeletingMediaId(selectedVideo.id); setSelectedVideo(null); }} className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl border border-rose-200 dark:border-rose-900/50 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 text-xs font-bold cursor-pointer"><Trash2 size={13} /><span>Delete</span></button>
                <a href={selectedVideo.url} download={selectedVideo.name} className="btn-alive-sheen flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold cursor-pointer"><Download size={13} /><span>Download</span></a>
                <button type="button" onClick={() => setSelectedVideo(null)} className="px-3.5 py-1.5 rounded-xl border border-slate-200 dark:border-white/10 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer">Close</button>
              </div>
            </div>
          ) : undefined
        }
      >
        {selectedVideo && (
          <div className="p-4 sm:p-5 modal-inner-tile">
            <video key={selectedVideo.id} src={selectedVideo.url} controls autoPlay className="w-full max-h-[65vh] rounded-xl bg-black shadow-lg" />
          </div>
        )}
      </CrmModal>

      {/* DELETE CONFIRMATION MODAL */}
      <CrmModal
        isOpen={!!deletingMediaId}
        onClose={() => !isDeleting && setDeletingMediaId(null)}
        title="Delete Media File?"
        subtitle="This permanently removes the file"
        badge={{ label: 'Permanent', variant: 'rose' }}
        icon={<Trash2 size={18} />}
        iconGradient="from-rose-600 to-rose-500"
        maxWidth="sm"
        footer={
          <div className="flex items-center justify-end gap-2 w-full">
            <button type="button" disabled={isDeleting} onClick={() => setDeletingMediaId(null)} className="px-3.5 py-1.5 rounded-xl border border-slate-200 dark:border-white/10 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer">Cancel</button>
            <button type="button" disabled={isDeleting} onClick={confirmDelete} className="btn-alive-sheen px-3.5 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer flex items-center gap-1.5 disabled:opacity-60">
              {isDeleting ? <Loader2 size={13} className="animate-spin" /> : <Trash2 size={13} />}<span>{isDeleting ? 'Deleting...' : 'Delete'}</span>
            </button>
          </div>
        }
      >
        <p className="px-6 py-5 text-xs text-slate-600 dark:text-slate-300">
          Are you sure you want to remove this file from <strong>{clientName}</strong>&apos;s record?
        </p>
      </CrmModal>
    </>
  );
}
