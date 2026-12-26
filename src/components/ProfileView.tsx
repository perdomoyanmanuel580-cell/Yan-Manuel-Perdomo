import { useEffect, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  HardDrive,
  KeyRound,
  Link2,
  Play,
  Upload,
} from 'lucide-react';
import { estimateStorageUsage } from '../lib/db';
import {
  displaySocialHandle,
  formatBytes,
  formatDuration,
  isSafeExternalUrl,
  normalizeSocialUrl,
} from '../lib/social';
import type { CreatorProfile, LinkedSocials, VideoPost } from '../types/nodo';

interface ProfileViewProps {
  profile: CreatorProfile;
  publishedPosts: VideoPost[];
  savedPosts: VideoPost[];
  followingCount: number;
  onUpdateProfile: (next: CreatorProfile) => void;
  onOpenPost: (postId: string) => void;
  onOpenUpload: () => void;
  onExportBackup: () => void;
  onImportBackup: (file: File) => void;
  onToast: (message: string) => void;
}

type ProfileTab = 'published' | 'saved' | 'socials' | 'backup';

const SOCIAL_FIELDS: Array<{
  key: keyof LinkedSocials;
  label: string;
  placeholder: string;
  hint: string;
}> = [
  {
    key: 'google',
    label: 'Google',
    placeholder: 'tu.correo@gmail.com o URL de perfil',
    hint: 'Correo o enlace público de tu cuenta de Google',
  },
  {
    key: 'youtube',
    label: 'YouTube',
    placeholder: '@tucanal o https://youtube.com/@tucanal',
    hint: 'Tu canal se mostrará en cada video que publiques',
  },
  {
    key: 'facebook',
    label: 'Facebook',
    placeholder: 'tupagina o https://facebook.com/tupagina',
    hint: 'Página o perfil público para conectar tu audiencia',
  },
  {
    key: 'instagram',
    label: 'Instagram',
    placeholder: '@tuusuario o https://instagram.com/tuusuario',
    hint: 'Enlace directo a tus publicaciones y reels',
  },
];

export function ProfileView({
  profile,
  publishedPosts,
  savedPosts,
  followingCount,
  onUpdateProfile,
  onOpenPost,
  onOpenUpload,
  onExportBackup,
  onImportBackup,
  onToast,
}: ProfileViewProps) {
  const importInputRef = useRef<HTMLInputElement | null>(null);
  const [activeTab, setActiveTab] = useState<ProfileTab>('published');
  const [isEditing, setIsEditing] = useState(false);

  const [displayName, setDisplayName] = useState(profile.displayName);
  const [handle, setHandle] = useState(profile.handle);
  const [bio, setBio] = useState(profile.bio);
  const [socialsDraft, setSocialsDraft] = useState<LinkedSocials>({ ...profile.socials });
  const [copiedKey, setCopiedKey] = useState(false);
  const [storage, setStorage] = useState<{ usedBytes: number; quotaBytes: number } | null>(null);

  useEffect(() => {
    setDisplayName(profile.displayName);
    setHandle(profile.handle);
    setBio(profile.bio);
    setSocialsDraft({ ...profile.socials });
  }, [profile]);

  useEffect(() => {
    estimateStorageUsage().then(setStorage).catch(() => {});
  }, [publishedPosts.length]);

  const handleSaveIdentity = (e: React.FormEvent) => {
    e.preventDefault();
    const nextHandle = handle.trim().startsWith('@')
      ? handle.trim()
      : `@${handle.trim().replace(/^@+/, '') || 'nodo'}`;
    const nextName = displayName.trim() || 'Creador';
    const initials = nextName
      .split(/\s+/)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() || '')
      .join('');

    onUpdateProfile({
      ...profile,
      displayName: nextName,
      handle: nextHandle,
      bio: bio.trim(),
      avatarInitials: initials || 'ND',
    });
    setIsEditing(false);
    onToast('Perfil del nodo actualizado');
  };

  const handleSaveSocials = (e: React.FormEvent) => {
    e.preventDefault();
    const normalized: LinkedSocials = {
      google: socialsDraft.google ? normalizeSocialUrl('google', socialsDraft.google) : '',
      youtube: socialsDraft.youtube ? normalizeSocialUrl('youtube', socialsDraft.youtube) : '',
      facebook: socialsDraft.facebook ? normalizeSocialUrl('facebook', socialsDraft.facebook) : '',
      instagram: socialsDraft.instagram
        ? normalizeSocialUrl('instagram', socialsDraft.instagram)
        : '',
    };
    onUpdateProfile({
      ...profile,
      socials: normalized,
    });
    onToast('Cuentas vinculadas guardadas y firmadas');
  };

  const handleCopyFingerprint = async () => {
    try {
      await navigator.clipboard.writeText(profile.publicKeyFingerprint);
      setCopiedKey(true);
      onToast('Huella del nodo copiada');
      window.setTimeout(() => setCopiedKey(false), 1600);
    } catch {
      onToast('No se pudo copiar la huella');
    }
  };

  const activeLinkedCount = Object.values(profile.socials).filter((v) =>
    isSafeExternalUrl(v)
  ).length;

  const listToRender = activeTab === 'saved' ? savedPosts : publishedPosts;

  return (
    <div className="mx-auto h-full w-full max-w-4xl overflow-y-auto px-4 sm:px-6 lg:px-8 pt-6 pb-24 lg:pb-12">
      {/* Profile Header */}
      <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between border-b border-white/[0.08] pb-6">
        <div className="flex items-start gap-4">
          <div
            className="flex h-16 w-16 sm:h-20 sm:w-20 shrink-0 items-center justify-center rounded-full text-xl font-bold text-white ring-2 ring-white/10"
            style={{ backgroundColor: profile.avatarColor }}
          >
            {profile.avatarInitials}
          </div>

          <div className="min-w-0">
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-white">
              {profile.displayName}
            </h1>
            <p className="text-sm text-zinc-400">{profile.handle}</p>
            <p className="mt-2 max-w-xl text-sm leading-relaxed text-zinc-300">
              {profile.bio || 'Sin biografía todavía.'}
            </p>

            {/* Unboxed profile metrics */}
            <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-zinc-400">
              <span>
                <strong className="font-mono font-semibold text-white tabular-nums">
                  {publishedPosts.length}
                </strong>{' '}
                publicaciones
              </span>
              <span aria-hidden="true">·</span>
              <span>
                <strong className="font-mono font-semibold text-white tabular-nums">
                  {followingCount}
                </strong>{' '}
                siguiendo
              </span>
              <span aria-hidden="true">·</span>
              <span>
                <strong className="font-mono font-semibold text-white tabular-nums">
                  {activeLinkedCount}
                </strong>{' '}
                cuentas vinculadas
              </span>
            </div>

            {/* Key Fingerprint */}
            <button
              type="button"
              onClick={handleCopyFingerprint}
              className="mt-3 inline-flex items-center gap-2 font-mono text-xs text-zinc-400 transition-colors hover:text-white tabular-nums"
            >
              <KeyRound className="h-3.5 w-3.5 text-zinc-500" />
              <span>Llave del nodo: {profile.publicKeyFingerprint}</span>
              {copiedKey ? (
                <Check className="h-3.5 w-3.5 text-emerald-400" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setIsEditing((v) => !v)}
            className="rounded-lg bg-[#18181B] px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-[#27272A] whitespace-nowrap"
          >
            {isEditing ? 'Cancelar' : 'Editar perfil'}
          </button>
          <button
            type="button"
            onClick={onOpenUpload}
            className="rounded-lg bg-[#E11D48] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#BE123C] whitespace-nowrap"
          >
            Publicar
          </button>
        </div>
      </div>

      {/* Inline Identity Editor */}
      {isEditing && (
        <form
          onSubmit={handleSaveIdentity}
          className="mt-5 rounded-xl bg-[#111113] p-4 ring-1 ring-white/[0.08] space-y-3"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs text-zinc-400">Nombre visible</label>
              <input
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="w-full rounded-lg bg-[#18181B] px-3 py-2 text-sm text-white focus:outline-none focus:ring-1 focus:ring-white/25"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-zinc-400">Usuario</label>
              <input
                type="text"
                value={handle}
                onChange={(e) => setHandle(e.target.value)}
                className="w-full rounded-lg bg-[#18181B] px-3 py-2 text-sm text-white focus:outline-none focus:ring-1 focus:ring-white/25"
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs text-zinc-400">Biografía</label>
            <textarea
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              rows={2}
              className="w-full resize-none rounded-lg bg-[#18181B] px-3 py-2 text-sm text-white focus:outline-none focus:ring-1 focus:ring-white/25"
            />
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              className="rounded-lg bg-white px-4 py-2 text-xs font-semibold text-zinc-950 hover:bg-zinc-200"
            >
              Guardar cambios
            </button>
          </div>
        </form>
      )}

      {/* Navigation Tabs */}
      <div className="mt-5 flex items-center gap-1 overflow-x-auto no-scrollbar border-b border-white/[0.08]">
        {(
          [
            { id: 'published', label: `Publicados (${publishedPosts.length})` },
            { id: 'saved', label: `Guardados (${savedPosts.length})` },
            { id: 'socials', label: 'Cuentas vinculadas' },
            { id: 'backup', label: 'Red y respaldo' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`relative px-4 py-3 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              activeTab === tab.id ? 'text-white' : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            {tab.label}
            {activeTab === tab.id && (
              <span className="absolute inset-x-3 bottom-0 h-0.5 bg-[#E11D48]" />
            )}
          </button>
        ))}
      </div>

      {/* Tab Content */}
      {(activeTab === 'published' || activeTab === 'saved') && (
        <div className="mt-6">
          {listToRender.length === 0 ? (
            <div className="rounded-xl bg-[#111113] px-6 py-16 text-center ring-1 ring-white/[0.06]">
              <p className="text-sm font-medium text-zinc-200">
                {activeTab === 'saved'
                  ? 'Aún no guardaste ningún video'
                  : 'Aún no publicaste videos desde este nodo'}
              </p>
              <p className="mt-1 text-xs text-zinc-500">
                {activeTab === 'saved'
                  ? 'Usa el icono de marcador en el reproductor para guardar tus favoritos localmente.'
                  : 'Sube archivos de cualquier duración directamente a tu almacenamiento local o vincula un enlace de YouTube.'}
              </p>
              {activeTab === 'published' && (
                <button
                  type="button"
                  onClick={onOpenUpload}
                  className="mt-4 rounded-lg bg-[#E11D48] px-4 py-2 text-xs font-semibold text-white hover:bg-[#BE123C]"
                >
                  Subir primer video
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
              {listToRender.map((post) => (
                <button
                  key={post.id}
                  type="button"
                  onClick={() => onOpenPost(post.id)}
                  className="group flex flex-col text-left focus:outline-none"
                >
                  <div className="relative aspect-[9/16] w-full overflow-hidden rounded-xl bg-[#18181B]">
                    <img
                      src={post.posterUrl}
                      alt={post.title}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                    />
                    <div className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/85 to-transparent" />
                    <span className="absolute bottom-2.5 left-2.5 inline-flex items-center gap-1 font-mono text-[11px] font-medium text-white tabular-nums">
                      <Play className="h-3 w-3 fill-white" />
                      {post.durationSec > 0 ? formatDuration(post.durationSec) : 'YouTube'}
                    </span>
                  </div>
                  <p className="mt-2 text-xs font-semibold text-zinc-200 line-clamp-2 group-hover:text-white">
                    {post.title}
                  </p>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {activeTab === 'socials' && (
        <form onSubmit={handleSaveSocials} className="mt-6 space-y-5">
          <div>
            <h2 className="text-base font-semibold text-white">
              Vincula Google, YouTube, Facebook e Instagram
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-zinc-400">
              Tus enlaces se guardan firmados con la llave de tu nodo y aparecen junto a cada
              video que publicas. Ninguna contraseña ni token privado sale de tu dispositivo.
            </p>
          </div>

          <div className="space-y-3">
            {SOCIAL_FIELDS.map((field) => {
              const savedVal = profile.socials[field.key];
              const isLinked = isSafeExternalUrl(savedVal);

              return (
                <div
                  key={field.key}
                  className="rounded-xl bg-[#111113] p-4 ring-1 ring-white/[0.08]"
                >
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <label className="flex items-center gap-2 text-sm font-semibold text-white">
                      <Link2 className="h-4 w-4 text-zinc-400" />
                      <span>{field.label}</span>
                    </label>
                    {isLinked && savedVal && (
                      <a
                        href={savedVal}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs text-zinc-300 hover:text-white underline underline-offset-2 decoration-white/25"
                      >
                        <span>{displaySocialHandle(field.key, savedVal)}</span>
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                  </div>
                  <input
                    type="text"
                    value={socialsDraft[field.key] || ''}
                    onChange={(e) =>
                      setSocialsDraft((prev) => ({
                        ...prev,
                        [field.key]: e.target.value,
                      }))
                    }
                    placeholder={field.placeholder}
                    className="w-full rounded-lg bg-[#18181B] px-3 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:ring-1 focus:ring-white/25"
                  />
                  <p className="mt-1.5 text-[11px] text-zinc-500">{field.hint}</p>
                </div>
              );
            })}
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              className="rounded-lg bg-[#E11D48] px-5 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#BE123C]"
            >
              Guardar y firmar enlaces
            </button>
          </div>
        </form>
      )}

      {activeTab === 'backup' && (
        <div className="mt-6 space-y-5">
          <div className="rounded-xl bg-[#111113] p-5 ring-1 ring-white/[0.08]">
            <div className="flex items-center gap-2.5">
              <HardDrive className="h-5 w-5 text-zinc-300" />
              <h2 className="text-sm font-semibold text-white">Almacenamiento en tu dispositivo</h2>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-zinc-400">
              Todos tus videos, comentarios, guardados y llave criptográfica residen en IndexedDB
              dentro de tu propio navegador, sin servidores centrales ni anuncios. Además, si
              abres NODO en dos pestañas, las nuevas publicaciones se sincronizan en vivo mediante
              BroadcastChannel.
            </p>
            {storage && (
              <dl className="mt-4 grid grid-cols-2 gap-4 border-t border-white/[0.08] pt-4 text-xs">
                <div>
                  <dt className="text-zinc-500">Espacio usado</dt>
                  <dd className="mt-0.5 font-mono text-sm font-semibold text-white tabular-nums">
                    {formatBytes(storage.usedBytes)}
                  </dd>
                </div>
                <div>
                  <dt className="text-zinc-500">Capacidad disponible</dt>
                  <dd className="mt-0.5 font-mono text-sm font-semibold text-white tabular-nums">
                    {formatBytes(storage.quotaBytes)}
                  </dd>
                </div>
              </dl>
            )}
          </div>

          <div className="rounded-xl bg-[#111113] p-5 ring-1 ring-white/[0.08]">
            <h2 className="text-sm font-semibold text-white">Respaldo portable (JSON)</h2>
            <p className="mt-1.5 text-xs leading-relaxed text-zinc-400">
              Exporta tu perfil, publicaciones, enlaces sociales, comentarios y filtros propios para
              llevarlos a otro navegador o dispositivo sin depender de una cuenta central.
            </p>
            <div className="mt-4 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={onExportBackup}
                className="flex items-center gap-2 rounded-lg bg-white px-4 py-2.5 text-xs font-semibold text-zinc-950 transition-colors hover:bg-zinc-200"
              >
                <Download className="h-4 w-4" />
                <span>Exportar nodo (.json)</span>
              </button>

              <input
                ref={importInputRef}
                type="file"
                accept="application/json,.json"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) {
                    onImportBackup(file);
                    e.target.value = '';
                  }
                }}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => importInputRef.current?.click()}
                className="flex items-center gap-2 rounded-lg bg-[#18181B] px-4 py-2.5 text-xs font-medium text-white transition-colors hover:bg-[#27272A]"
              >
                <Upload className="h-4 w-4" />
                <span>Importar respaldo</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
