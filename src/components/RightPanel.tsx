import { useState } from 'react';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  Send,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import { formatShortCid } from '../lib/crypto';
import { getVideoBlob } from '../lib/db';
import { LICENSE_LABELS } from '../lib/seedData';
import {
  displaySocialHandle,
  formatBytes,
  formatDuration,
  formatRelativeDate,
  isSafeExternalUrl,
} from '../lib/social';
import type { CommentItem, RightPanelTab, VideoPost } from '../types/nodo';

interface RightPanelProps {
  post: VideoPost;
  comments: CommentItem[];
  activeTab: RightPanelTab;
  onChangeTab: (tab: RightPanelTab) => void;
  onAddComment: (videoId: string, text: string) => void;
  isFollowing: boolean;
  onToggleFollow: (creatorId: string) => void;
  canDelete?: boolean;
  onDeletePost?: (post: VideoPost) => void;
  onCloseMobile?: () => void;
  onToast: (message: string) => void;
}

export function RightPanel({
  post,
  comments,
  activeTab,
  onChangeTab,
  onAddComment,
  isFollowing,
  onToggleFollow,
  canDelete,
  onDeletePost,
  onCloseMobile,
  onToast,
}: RightPanelProps) {
  const [commentText, setCommentText] = useState('');
  const [copiedCid, setCopiedCid] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = commentText.trim();
    if (!trimmed) return;
    onAddComment(post.id, trimmed);
    setCommentText('');
  };

  const handleCopyCid = async () => {
    try {
      await navigator.clipboard.writeText(post.cid);
      setCopiedCid(true);
      onToast('Identificador CID copiado');
      window.setTimeout(() => setCopiedCid(false), 1600);
    } catch {
      onToast('No se pudo copiar el CID');
    }
  };

  const handleDownloadOriginal = async () => {
    if (post.sourceType !== 'local-blob' || !post.blobKey) return;
    try {
      const blob = await getVideoBlob(post.blobKey);
      if (!blob) {
        onToast('El archivo local ya no está disponible');
        return;
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      const ext = blob.type.includes('webm') ? 'webm' : 'mp4';
      a.download = `${post.title.slice(0, 40).replace(/[^\w\-]+/g, '_') || 'nodo-video'}.${ext}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      onToast('Descargando copia original');
    } catch {
      onToast('Error al descargar el archivo');
    }
  };

  const linkedPlatforms = [
    { key: 'youtube' as const, label: 'YouTube', url: post.creatorSocials.youtube },
    { key: 'instagram' as const, label: 'Instagram', url: post.creatorSocials.instagram },
    { key: 'facebook' as const, label: 'Facebook', url: post.creatorSocials.facebook },
    { key: 'google' as const, label: 'Google', url: post.creatorSocials.google },
  ].filter((item) => isSafeExternalUrl(item.url));

  return (
    <div className="flex h-full flex-col bg-[#111113] text-[#FAFAFA]">
      {/* Mobile Sheet Grabber */}
      {onCloseMobile && (
        <div className="flex items-center justify-center pt-2.5 pb-1">
          <div className="h-1 w-10 rounded-full bg-zinc-700" />
        </div>
      )}

      {/* Header + Segmented Tabs */}
      <div className="flex items-center justify-between gap-2 border-b border-white/[0.08] px-4 py-3">
        <div className="flex items-center gap-1 rounded-lg bg-[#18181B] p-1">
          {(
            [
              { id: 'comments', label: `Comentarios (${comments.length})` },
              { id: 'details', label: 'Detalles' },
              { id: 'creator', label: 'Creador' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => onChangeTab(tab.id)}
              className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                activeTab === tab.id
                  ? 'bg-[#27272A] text-white'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {onCloseMobile && (
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Cerrar panel"
            className="flex h-9 w-9 items-center justify-center rounded-lg text-zinc-400 hover:bg-white/5 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto px-4 py-4">
        {activeTab === 'comments' && (
          <div className="space-y-4">
            {comments.length === 0 ? (
              <div className="py-12 text-center">
                <p className="text-sm font-medium text-zinc-300">Sin comentarios todavía</p>
                <p className="mt-1 text-xs text-zinc-500">
                  Los comentarios se guardan localmente y se sincronizan entre tus pestañas.
                </p>
              </div>
            ) : (
              comments.map((comment) => (
                <div key={comment.id} className="flex items-start gap-3">
                  <div
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold text-white"
                    style={{ backgroundColor: comment.avatarColor }}
                  >
                    {comment.avatarInitials}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline gap-2">
                      <span className="text-xs font-semibold text-zinc-100 truncate">
                        {comment.authorName}
                      </span>
                      <span className="text-[11px] text-zinc-500 whitespace-nowrap shrink-0">
                        {formatRelativeDate(comment.createdAt)}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[13px] leading-relaxed text-zinc-300 break-words">
                      {comment.text}
                    </p>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {activeTab === 'details' && (
          <div className="space-y-6">
            <div>
              <h3 className="text-sm font-semibold text-white">{post.title}</h3>
              <p className="mt-2 text-[13px] leading-relaxed text-zinc-300">{post.description}</p>
              <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-zinc-400">
                <span>{post.category}</span>
                <span aria-hidden="true">·</span>
                <span>{formatRelativeDate(post.createdAt)}</span>
                {post.tags.slice(0, 4).map((tag) => (
                  <span key={tag} className="text-zinc-500">
                    #{tag}
                  </span>
                ))}
              </div>
            </div>

            <div className="border-t border-white/[0.08] pt-4">
              <div className="mb-3 flex items-center gap-2 text-xs font-semibold text-zinc-200">
                <ShieldCheck className="h-4 w-4 text-zinc-300" />
                <span>Verificación del nodo local</span>
              </div>

              <dl className="space-y-2.5 text-xs">
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-zinc-500">Identificador (CID)</dt>
                  <dd className="flex items-center gap-1.5 font-mono text-zinc-200 tabular-nums">
                    <span>{formatShortCid(post.cid)}</span>
                    <button
                      type="button"
                      onClick={handleCopyCid}
                      aria-label="Copiar CID"
                      className="text-zinc-400 hover:text-white"
                    >
                      {copiedCid ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                    </button>
                  </dd>
                </div>

                <div className="flex items-center justify-between gap-3">
                  <dt className="text-zinc-500">Origen</dt>
                  <dd className="text-zinc-200">
                    {post.sourceType === 'local-blob'
                      ? 'IndexedDB local (sin servidor)'
                      : post.sourceType === 'youtube'
                        ? 'Enlace directo YouTube'
                        : 'Archivo de demostración'}
                  </dd>
                </div>

                <div className="flex items-center justify-between gap-3">
                  <dt className="text-zinc-500">Duración</dt>
                  <dd className="font-mono text-zinc-200 tabular-nums">
                    {formatDuration(post.durationSec)} (sin límite)
                  </dd>
                </div>

                <div className="flex items-center justify-between gap-3">
                  <dt className="text-zinc-500">Resolución</dt>
                  <dd className="font-mono text-zinc-200 tabular-nums">
                    {post.width && post.height ? `${post.width} × ${post.height}` : 'Adaptativa'}
                  </dd>
                </div>

                <div className="flex items-center justify-between gap-3">
                  <dt className="text-zinc-500">Peso de archivo</dt>
                  <dd className="font-mono text-zinc-200 tabular-nums">
                    {formatBytes(post.fileSizeBytes)}
                  </dd>
                </div>

                <div className="flex items-center justify-between gap-3">
                  <dt className="text-zinc-500">Licencia elegida</dt>
                  <dd className="text-right text-zinc-200">{LICENSE_LABELS[post.license]}</dd>
                </div>

                <div className="flex items-center justify-between gap-3">
                  <dt className="text-zinc-500">Huella del creador</dt>
                  <dd className="font-mono text-zinc-300 tabular-nums">
                    {post.creatorFingerprint}
                  </dd>
                </div>
              </dl>

              {post.signature && (
                <div className="mt-3 rounded-lg bg-[#18181B] px-3 py-2">
                  <p className="text-[11px] text-zinc-500">Firma ECDSA P-256</p>
                  <p className="mt-0.5 break-all font-mono text-[11px] text-zinc-300">
                    {post.signature}
                  </p>
                </div>
              )}
            </div>

            <div className="flex flex-col gap-2 border-t border-white/[0.08] pt-4">
              {post.sourceType === 'local-blob' && (
                <button
                  type="button"
                  onClick={handleDownloadOriginal}
                  className="flex w-full items-center justify-center gap-2 rounded-lg bg-white px-4 py-2.5 text-xs font-semibold text-zinc-950 transition-colors hover:bg-zinc-200"
                >
                  <Download className="h-4 w-4" />
                  <span>Descargar copia original</span>
                </button>
              )}

              {canDelete && onDeletePost && (
                <button
                  type="button"
                  onClick={() => onDeletePost(post)}
                  className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#18181B] px-4 py-2.5 text-xs font-medium text-rose-400 transition-colors hover:bg-rose-500/10"
                >
                  <Trash2 className="h-4 w-4" />
                  <span>Eliminar de mi nodo local</span>
                </button>
              )}
            </div>
          </div>
        )}

        {activeTab === 'creator' && (
          <div className="space-y-5">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div
                  className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-sm font-semibold text-white"
                  style={{ backgroundColor: post.avatarColor }}
                >
                  {post.avatarInitials}
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-white truncate">{post.creatorName}</p>
                  <p className="text-xs text-zinc-400 truncate">{post.creatorHandle}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onToggleFollow(post.creatorId)}
                className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  isFollowing
                    ? 'bg-[#18181B] text-zinc-200 hover:bg-[#27272A]'
                    : 'bg-[#E11D48] text-white hover:bg-[#BE123C]'
                }`}
              >
                {isFollowing ? 'Siguiendo' : 'Seguir'}
              </button>
            </div>

            <div className="border-t border-white/[0.08] pt-4">
              <p className="text-xs text-zinc-500">Huella criptográfica del nodo</p>
              <p className="mt-1 font-mono text-xs text-zinc-200 tabular-nums">
                {post.creatorFingerprint}
              </p>
            </div>

            <div className="border-t border-white/[0.08] pt-4">
              <p className="mb-3 text-xs font-semibold text-zinc-200">Cuentas vinculadas</p>
              {linkedPlatforms.length === 0 ? (
                <p className="text-xs text-zinc-500">
                  Este creador aún no vinculó perfiles externos.
                </p>
              ) : (
                <div className="space-y-1.5">
                  {linkedPlatforms.map((item) => (
                    <a
                      key={item.key}
                      href={item.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center justify-between rounded-lg bg-[#18181B] px-3 py-2.5 text-xs transition-colors hover:bg-[#27272A]"
                    >
                      <span className="font-medium text-white">{item.label}</span>
                      <span className="flex items-center gap-1.5 text-zinc-400">
                        <span className="truncate max-w-[140px]">
                          {displaySocialHandle(item.key, item.url)}
                        </span>
                        <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                      </span>
                    </a>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Fixed Comment Input */}
      {activeTab === 'comments' && (
        <form
          onSubmit={handleSubmit}
          className="flex items-center gap-2 border-t border-white/[0.08] px-4 py-3 pb-safe"
        >
          <input
            type="text"
            value={commentText}
            onChange={(e) => setCommentText(e.target.value)}
            placeholder="Añadir un comentario..."
            className="flex-1 rounded-lg bg-[#18181B] px-3 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:ring-1 focus:ring-white/25"
          />
          <button
            type="submit"
            disabled={!commentText.trim()}
            aria-label="Enviar comentario"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#E11D48] text-white transition-colors hover:bg-[#BE123C] disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <Send className="h-4 w-4" />
          </button>
        </form>
      )}
    </div>
  );
}
