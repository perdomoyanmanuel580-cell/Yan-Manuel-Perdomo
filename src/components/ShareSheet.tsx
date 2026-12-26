import { Check, Copy, Download, ExternalLink, Share2, X } from 'lucide-react';
import { useState } from 'react';
import { formatShortCid } from '../lib/crypto';
import { getVideoBlob } from '../lib/db';
import type { VideoPost } from '../types/nodo';

interface ShareSheetProps {
  post: VideoPost;
  onClose: () => void;
  onToast: (message: string) => void;
}

export function ShareSheet({ post, onClose, onToast }: ShareSheetProps) {
  const [copiedKey, setCopiedKey] = useState<'cid' | 'link' | null>(null);

  const shareUrl = `${window.location.origin}/?v=${encodeURIComponent(post.cid)}`;
  const shareText = `${post.title} — en NODO (${post.creatorHandle})`;

  const copyValue = async (val: string, key: 'cid' | 'link', label: string) => {
    try {
      await navigator.clipboard.writeText(val);
      setCopiedKey(key);
      onToast(label);
      window.setTimeout(() => setCopiedKey(null), 1600);
    } catch {
      onToast('No se pudo copiar al portapapeles');
    }
  };

  const handleNativeShare = async () => {
    if (!navigator.share) return;
    try {
      await navigator.share({
        title: post.title,
        text: shareText,
        url: shareUrl,
      });
    } catch {
      // User dismissed share dialog
    }
  };

  const handleDownload = async () => {
    if (post.sourceType !== 'local-blob' || !post.blobKey) return;
    try {
      const blob = await getVideoBlob(post.blobKey);
      if (!blob) {
        onToast('Archivo local no encontrado');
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
      onToast('Copia original descargada');
    } catch {
      onToast('No se pudo descargar el archivo');
    }
  };

  const crossPostTargets = [
    {
      label: 'WhatsApp',
      href: `https://wa.me/?text=${encodeURIComponent(`${shareText}\n${shareUrl}`)}`,
    },
    {
      label: 'Facebook',
      href: `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(shareUrl)}`,
    },
    {
      label: 'X / Twitter',
      href: `https://twitter.com/intent/tweet?text=${encodeURIComponent(shareText)}&url=${encodeURIComponent(shareUrl)}`,
    },
    {
      label: 'Telegram',
      href: `https://t.me/share/url?url=${encodeURIComponent(shareUrl)}&text=${encodeURIComponent(shareText)}`,
    },
  ];

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm p-0 sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl bg-[#111113] p-5 text-[#FAFAFA] ring-1 ring-white/[0.08] animate-sheet-up sm:animate-fade-in pb-safe"
      >
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-base font-semibold text-white">Compartir publicación</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="flex h-9 w-9 items-center justify-center rounded-lg text-zinc-400 hover:bg-white/5 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mb-4 text-xs text-zinc-400 line-clamp-2">{post.title}</p>

        <div className="grid grid-cols-2 gap-2">
          {crossPostTargets.map((item) => (
            <a
              key={item.label}
              href={item.href}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-between rounded-xl bg-[#18181B] px-3.5 py-3 text-sm font-medium text-zinc-100 transition-colors hover:bg-[#27272A]"
            >
              <span>{item.label}</span>
              <ExternalLink className="h-3.5 w-3.5 text-zinc-400" />
            </a>
          ))}
        </div>

        <div className="mt-4 space-y-2 border-t border-white/[0.08] pt-4">
          <button
            type="button"
            onClick={() => copyValue(post.cid, 'cid', 'Identificador CID copiado')}
            className="flex w-full items-center justify-between rounded-xl bg-[#18181B] px-3.5 py-2.5 text-xs transition-colors hover:bg-[#27272A]"
          >
            <span className="text-zinc-400">Copiar CID</span>
            <span className="flex items-center gap-1.5 font-mono text-zinc-200 tabular-nums">
              {formatShortCid(post.cid)}
              {copiedKey === 'cid' ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
            </span>
          </button>

          <button
            type="button"
            onClick={() => copyValue(shareUrl, 'link', 'Enlace copiado')}
            className="flex w-full items-center justify-between rounded-xl bg-[#18181B] px-3.5 py-2.5 text-xs transition-colors hover:bg-[#27272A]"
          >
            <span className="text-zinc-400">Copiar enlace directo</span>
            <span className="flex items-center gap-1.5 text-zinc-200">
              {copiedKey === 'link' ? 'Copiado' : 'Copiar'}
              {copiedKey === 'link' ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
            </span>
          </button>

          {typeof navigator !== 'undefined' && typeof navigator.share === 'function' && (
            <button
              type="button"
              onClick={handleNativeShare}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-white px-4 py-2.5 text-xs font-semibold text-zinc-950 transition-colors hover:bg-zinc-200"
            >
              <Share2 className="h-4 w-4" />
              <span>Abrir menú del dispositivo</span>
            </button>
          )}

          {post.sourceType === 'local-blob' && (
            <button
              type="button"
              onClick={handleDownload}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#18181B] px-4 py-2.5 text-xs font-medium text-white transition-colors hover:bg-[#27272A]"
            >
              <Download className="h-4 w-4" />
              <span>Descargar video original</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
