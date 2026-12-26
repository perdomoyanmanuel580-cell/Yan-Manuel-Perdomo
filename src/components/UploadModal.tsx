import { useRef, useState } from 'react';
import { Film, Link2, Loader2, Upload, X } from 'lucide-react';
import { computeContentCid, sha256HexFromText, signPublicationPayload } from '../lib/crypto';
import { saveVideoBlob } from '../lib/db';
import { CATEGORIES } from '../lib/seedData';
import { extractYouTubeId, formatBytes, formatDuration } from '../lib/social';
import type { CreatorProfile, NodeKeyBundle, VideoLicense, VideoPost } from '../types/nodo';

interface UploadModalProps {
  profile: CreatorProfile;
  keys: NodeKeyBundle;
  onPublish: (post: VideoPost) => void;
  onClose: () => void;
  onToast: (message: string) => void;
}

type UploadMode = 'local' | 'youtube';

interface VideoInspection {
  durationSec: number;
  width: number;
  height: number;
  posterDataUrl: string;
}

function inspectVideoFile(file: File): Promise<VideoInspection> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const video = document.createElement('video');
    video.preload = 'metadata';
    video.muted = true;
    video.playsInline = true;
    video.src = url;

    const cleanup = () => {
      video.removeAttribute('src');
      video.load();
      URL.revokeObjectURL(url);
    };

    const fallback = () => {
      cleanup();
      resolve({
        durationSec: 0,
        width: 1080,
        height: 1920,
        posterDataUrl: '/src/assets/images/reel_tokyo_rain_1798296328196.jpg',
      });
    };

    const timeout = window.setTimeout(fallback, 8000);

    video.onloadedmetadata = () => {
      const durationSec = Number.isFinite(video.duration) ? video.duration : 0;
      const targetTime = Math.min(1, Math.max(0, durationSec * 0.1));
      try {
        video.currentTime = targetTime;
      } catch {
        window.clearTimeout(timeout);
        const w = video.videoWidth || 1080;
        const h = video.videoHeight || 1920;
        cleanup();
        resolve({
          durationSec,
          width: w,
          height: h,
          posterDataUrl: '/src/assets/images/reel_tokyo_rain_1798296328196.jpg',
        });
      }
    };

    video.onseeked = () => {
      window.clearTimeout(timeout);
      const w = video.videoWidth || 1080;
      const h = video.videoHeight || 1920;
      let posterDataUrl = '/src/assets/images/reel_tokyo_rain_1798296328196.jpg';
      try {
        const canvas = document.createElement('canvas');
        const maxDim = 640;
        const scale = Math.min(1, maxDim / Math.max(w, h));
        canvas.width = Math.max(1, Math.round(w * scale));
        canvas.height = Math.max(1, Math.round(h * scale));
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
          posterDataUrl = canvas.toDataURL('image/jpeg', 0.8);
        }
      } catch {
        // Use fallback poster if codec disallows canvas capture
      }
      const durationSec = Number.isFinite(video.duration) ? video.duration : 0;
      cleanup();
      resolve({ durationSec, width: w, height: h, posterDataUrl });
    };

    video.onerror = () => {
      window.clearTimeout(timeout);
      fallback();
    };
  });
}

export function UploadModal({
  profile,
  keys,
  onPublish,
  onClose,
  onToast,
}: UploadModalProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [mode, setMode] = useState<UploadMode>('local');
  const [dragActive, setDragActive] = useState(false);

  // Local file state
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [inspection, setInspection] = useState<VideoInspection | null>(null);
  const [fileCid, setFileCid] = useState<string | null>(null);
  const [isInspecting, setIsInspecting] = useState(false);

  // YouTube state
  const [youtubeUrl, setYoutubeUrl] = useState('');
  const youtubeId = extractYouTubeId(youtubeUrl);

  // Common metadata
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('Cine y Calle');
  const [tagsRaw, setTagsRaw] = useState('');
  const [license, setLicense] = useState<VideoLicense>('open-attribution');
  const [isPublishing, setIsPublishing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleFilePicked = async (file: File) => {
    setErrorMsg(null);
    if (!file.type.startsWith('video/') && !/\.(mp4|webm|mov|mkv|ogg|m4v)$/i.test(file.name)) {
      setErrorMsg('Selecciona un archivo de video válido (MP4, WebM, MOV, MKV).');
      return;
    }

    setSelectedFile(file);
    if (!title.trim()) {
      setTitle(file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' '));
    }

    setIsInspecting(true);
    try {
      const [meta, cid] = await Promise.all([inspectVideoFile(file), computeContentCid(file)]);
      setInspection(meta);
      setFileCid(cid);
    } catch {
      setErrorMsg('No se pudieron leer los metadatos del video, pero puedes intentarlo de nuevo.');
    } finally {
      setIsInspecting(false);
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragActive(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      void handleFilePicked(file);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!title.trim()) {
      setErrorMsg('Añade un título para publicar.');
      return;
    }

    const tags = tagsRaw
      .split(/[,\s]+/)
      .map((t) => t.replace(/^#/, '').trim().toLowerCase())
      .filter(Boolean)
      .slice(0, 8);

    setIsPublishing(true);
    try {
      const postId = `post-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const createdAt = new Date().toISOString();

      if (mode === 'local') {
        if (!selectedFile) {
          setErrorMsg('Selecciona un video desde tu dispositivo.');
          setIsPublishing(false);
          return;
        }

        const cid = fileCid || (await computeContentCid(selectedFile));
        const blobKey = `blob-${postId}`;
        await saveVideoBlob(blobKey, selectedFile);

        const signature = await signPublicationPayload(
          keys.privateKeyJwk,
          `${cid}:${title.trim()}:${createdAt}:${profile.publicKeyFingerprint}`
        );

        const post: VideoPost = {
          id: postId,
          cid,
          signature,
          sourceType: 'local-blob',
          blobKey,
          posterUrl:
            inspection?.posterDataUrl || '/src/assets/images/reel_tokyo_rain_1798296328196.jpg',
          title: title.trim(),
          description:
            description.trim() ||
            'Publicado localmente en mi nodo sin límite de duración ni compresión externa.',
          category,
          tags,
          durationSec: inspection?.durationSec || 0,
          width: inspection?.width || 1080,
          height: inspection?.height || 1920,
          fileSizeBytes: selectedFile.size,
          mimeType: selectedFile.type || 'video/mp4',
          audioLabel: `Audio original · ${profile.handle}`,
          creatorId: profile.id,
          creatorHandle: profile.handle,
          creatorName: profile.displayName,
          creatorFingerprint: profile.publicKeyFingerprint,
          creatorSocials: profile.socials,
          avatarInitials: profile.avatarInitials,
          avatarColor: profile.avatarColor,
          license,
          likes: 0,
          views: 1,
          createdAt,
        };

        onPublish(post);
        onToast('Video firmado y publicado localmente');
        onClose();
      } else {
        if (!youtubeId) {
          setErrorMsg('Pega una URL válida de YouTube o Shorts.');
          setIsPublishing(false);
          return;
        }

        const digest = await sha256HexFromText(`youtube:${youtubeId}:${createdAt}`);
        const cid = `cid:${digest.slice(0, 40)}`;
        const signature = await signPublicationPayload(
          keys.privateKeyJwk,
          `${cid}:${title.trim()}:${createdAt}:${profile.publicKeyFingerprint}`
        );

        const post: VideoPost = {
          id: postId,
          cid,
          signature,
          sourceType: 'youtube',
          youtubeId,
          posterUrl: `https://i.ytimg.com/vi/${youtubeId}/hqdefault.jpg`,
          title: title.trim(),
          description: description.trim() || 'Video vinculado desde YouTube en este nodo.',
          category,
          tags,
          durationSec: 0,
          audioLabel: 'Fuente externa · YouTube',
          creatorId: profile.id,
          creatorHandle: profile.handle,
          creatorName: profile.displayName,
          creatorFingerprint: profile.publicKeyFingerprint,
          creatorSocials: profile.socials,
          avatarInitials: profile.avatarInitials,
          avatarColor: profile.avatarColor,
          license,
          likes: 0,
          views: 1,
          createdAt,
        };

        onPublish(post);
        onToast('Video de YouTube añadido a tu nodo');
        onClose();
      }
    } catch {
      setErrorMsg(
        'No se pudo guardar el video. Verifica que tengas espacio disponible en el navegador.'
      );
    } finally {
      setIsPublishing(false);
    }
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-0 sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[92dvh] w-full sm:max-w-xl flex-col rounded-t-3xl sm:rounded-2xl bg-[#111113] text-[#FAFAFA] ring-1 ring-white/[0.08] animate-sheet-up sm:animate-fade-in overflow-hidden"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/[0.08] px-5 py-4">
          <div>
            <h2 className="text-base font-semibold text-white">Publicar video</h2>
            <p className="mt-0.5 text-xs text-zinc-400">
              Sin límite de duración · Guardado y firmado en tu dispositivo
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="flex h-9 w-9 items-center justify-center rounded-lg text-zinc-400 hover:bg-white/5 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {/* Source Selector Tabs */}
          <div className="grid grid-cols-2 gap-1 rounded-xl bg-[#18181B] p-1">
            <button
              type="button"
              onClick={() => {
                setMode('local');
                setErrorMsg(null);
              }}
              className={`flex items-center justify-center gap-2 rounded-lg py-2 text-xs font-medium transition-colors ${
                mode === 'local' ? 'bg-[#27272A] text-white' : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <Film className="h-3.5 w-3.5" />
              <span>Archivo local</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('youtube');
                setErrorMsg(null);
              }}
              className={`flex items-center justify-center gap-2 rounded-lg py-2 text-xs font-medium transition-colors ${
                mode === 'youtube' ? 'bg-[#27272A] text-white' : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <Link2 className="h-3.5 w-3.5" />
              <span>Enlace YouTube</span>
            </button>
          </div>

          {mode === 'local' ? (
            <div>
              <input
                ref={fileInputRef}
                type="file"
                accept="video/*"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void handleFilePicked(file);
                }}
                className="hidden"
              />

              <div
                onClick={() => fileInputRef.current?.click()}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragActive(true);
                }}
                onDragLeave={() => setDragActive(false)}
                onDrop={handleDrop}
                className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed px-4 py-6 text-center transition-colors ${
                  dragActive
                    ? 'border-[#E11D48] bg-[#E11D48]/10'
                    : 'border-white/15 bg-[#18181B]/70 hover:border-white/30'
                }`}
              >
                {isInspecting ? (
                  <div className="flex flex-col items-center gap-2 py-2">
                    <Loader2 className="h-6 w-6 animate-spin text-zinc-300" />
                    <p className="text-xs text-zinc-300">
                      Leyendo duración y calculando huella SHA-256...
                    </p>
                  </div>
                ) : selectedFile ? (
                  <div className="flex w-full items-center gap-3 text-left">
                    {inspection?.posterDataUrl && (
                      <img
                        src={inspection.posterDataUrl}
                        alt="Vista previa"
                        referrerPolicy="no-referrer"
                        className="h-20 w-14 shrink-0 rounded-lg object-cover bg-black"
                      />
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-white">
                        {selectedFile.name}
                      </p>
                      <p className="mt-1 font-mono text-[11px] text-zinc-400 tabular-nums">
                        {formatBytes(selectedFile.size)}
                        {inspection && inspection.durationSec > 0
                          ? ` · ${formatDuration(inspection.durationSec)}`
                          : ''}
                        {inspection?.width && inspection?.height
                          ? ` · ${inspection.width}×${inspection.height}`
                          : ''}
                      </p>
                      {fileCid && (
                        <p className="mt-1 truncate font-mono text-[10px] text-zinc-500">
                          {fileCid}
                        </p>
                      )}
                      <span className="mt-1.5 inline-block text-[11px] font-medium text-[#FB7185]">
                        Cambiar archivo
                      </span>
                    </div>
                  </div>
                ) : (
                  <>
                    <Upload className="mb-2 h-7 w-7 text-zinc-400" />
                    <p className="text-sm font-medium text-zinc-100">
                      Arrastra tu video o pulsa para elegir
                    </p>
                    <p className="mt-1 text-xs text-zinc-500">
                      MP4, WebM, MOV o MKV · Clips cortos o grabaciones de varias horas
                    </p>
                  </>
                )}
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                  URL de YouTube o Shorts
                </label>
                <input
                  type="url"
                  value={youtubeUrl}
                  onChange={(e) => setYoutubeUrl(e.target.value)}
                  placeholder="https://www.youtube.com/watch?v=... o https://youtube.com/shorts/..."
                  className="w-full rounded-lg bg-[#18181B] px-3 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:ring-1 focus:ring-white/25"
                />
              </div>

              {youtubeId && (
                <div className="overflow-hidden rounded-xl bg-black aspect-video ring-1 ring-white/[0.08]">
                  <iframe
                    title="Vista previa de YouTube"
                    src={`https://www.youtube-nocookie.com/embed/${youtubeId}?rel=0&modestbranding=1`}
                    className="h-full w-full border-0"
                    allowFullScreen
                  />
                </div>
              )}
            </div>
          )}

          {/* Metadata fields */}
          <div>
            <label className="mb-1.5 block text-xs font-medium text-zinc-300">Título</label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ej. Documental nocturno completo"
              maxLength={140}
              className="w-full rounded-lg bg-[#18181B] px-3 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:ring-1 focus:ring-white/25"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-zinc-300">Descripción</label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={3}
              placeholder="Cuenta qué grabaste o añade enlaces de referencia..."
              className="w-full resize-none rounded-lg bg-[#18181B] px-3 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:ring-1 focus:ring-white/25"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-300">Categoría</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full rounded-lg bg-[#18181B] px-3 py-2.5 text-sm text-white focus:outline-none focus:ring-1 focus:ring-white/25"
              >
                {CATEGORIES.filter((c) => c !== 'Todos').map((c) => (
                  <option key={c} value={c} className="bg-[#18181B]">
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                Licencia de publicación
              </label>
              <select
                value={license}
                onChange={(e) => setLicense(e.target.value as VideoLicense)}
                className="w-full rounded-lg bg-[#18181B] px-3 py-2.5 text-sm text-white focus:outline-none focus:ring-1 focus:ring-white/25"
              >
                <option value="open-attribution" className="bg-[#18181B]">
                  Uso abierto con atribución
                </option>
                <option value="open-cc0" className="bg-[#18181B]">
                  Dominio libre (CC0)
                </option>
                <option value="creator-owned" className="bg-[#18181B]">
                  Autoría firmada por el creador
                </option>
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-zinc-300">
              Etiquetas (separadas por coma o espacio)
            </label>
            <input
              type="text"
              value={tagsRaw}
              onChange={(e) => setTagsRaw(e.target.value)}
              placeholder="documental, musica, viaje"
              className="w-full rounded-lg bg-[#18181B] px-3 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:ring-1 focus:ring-white/25"
            />
          </div>

          {errorMsg && (
            <p className="rounded-lg bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
              {errorMsg}
            </p>
          )}

          {/* Footer Submit */}
          <div className="flex items-center justify-end gap-2 border-t border-white/[0.08] pt-4 pb-safe">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg px-4 py-2.5 text-xs font-medium text-zinc-300 transition-colors hover:bg-white/5 hover:text-white"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={isPublishing || isInspecting}
              className="flex items-center gap-2 rounded-lg bg-[#E11D48] px-5 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#BE123C] disabled:opacity-50"
            >
              {isPublishing && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>{isPublishing ? 'Firmando...' : 'Publicar ahora'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
