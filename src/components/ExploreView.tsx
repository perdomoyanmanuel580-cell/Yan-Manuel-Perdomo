import { useMemo, useState } from 'react';
import { Filter, Play, Plus, Search, X } from 'lucide-react';
import { CATEGORIES } from '../lib/seedData';
import { formatCompactCount, formatDuration } from '../lib/social';
import type { VideoPost } from '../types/nodo';

interface ExploreViewProps {
  posts: VideoPost[];
  mutedKeywords: string[];
  onAddMutedKeyword: (word: string) => void;
  onRemoveMutedKeyword: (word: string) => void;
  onOpenPost: (postId: string) => void;
  title?: string;
  subtitle?: string;
}

type DurationFilter = 'all' | 'short' | 'long' | 'local';

export function ExploreView({
  posts,
  mutedKeywords,
  onAddMutedKeyword,
  onRemoveMutedKeyword,
  onOpenPost,
  title = 'Explorar',
  subtitle = 'Orden cronológico abierto, sin anuncios ni filtros centrales.',
}: ExploreViewProps) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('Todos');
  const [durationFilter, setDurationFilter] = useState<DurationFilter>('all');
  const [showFiltersPanel, setShowFiltersPanel] = useState(false);
  const [newMuteWord, setNewMuteWord] = useState('');

  const filteredPosts = useMemo(() => {
    const q = query.trim().toLowerCase();
    return posts.filter((post) => {
      if (category !== 'Todos' && post.category !== category) return false;
      if (durationFilter === 'short' && post.durationSec >= 180) return false;
      if (durationFilter === 'long' && post.durationSec < 600) return false;
      if (durationFilter === 'local' && post.sourceType !== 'local-blob') return false;

      if (!q) return true;
      return (
        post.title.toLowerCase().includes(q) ||
        post.description.toLowerCase().includes(q) ||
        post.creatorHandle.toLowerCase().includes(q) ||
        post.creatorName.toLowerCase().includes(q) ||
        post.tags.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [posts, query, category, durationFilter]);

  const handleAddMute = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newMuteWord.trim().toLowerCase();
    if (!cleaned) return;
    onAddMutedKeyword(cleaned);
    setNewMuteWord('');
  };

  return (
    <div className="mx-auto flex h-full w-full max-w-6xl flex-col overflow-y-auto px-4 sm:px-6 lg:px-8 pt-6 pb-24 lg:pb-10">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">{title}</h1>
          <p className="mt-1 text-sm text-zinc-400">{subtitle}</p>
        </div>

        <div className="flex items-center gap-2">
          <div className="relative flex-1 sm:w-72">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar videos, creadores..."
              className="w-full rounded-lg bg-[#18181B] py-2 pl-9 pr-3 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:ring-1 focus:ring-white/25"
            />
          </div>
          <button
            type="button"
            onClick={() => setShowFiltersPanel((v) => !v)}
            className={`flex h-9 items-center gap-1.5 rounded-lg px-3 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              showFiltersPanel || mutedKeywords.length > 0
                ? 'bg-[#27272A] text-white'
                : 'bg-[#18181B] text-zinc-300 hover:bg-[#27272A]'
            }`}
          >
            <Filter className="h-3.5 w-3.5" />
            <span>Filtros propios</span>
          </button>
        </div>
      </div>

      {/* Personal client-side filter manager (user-controlled, zero central moderation) */}
      {showFiltersPanel && (
        <div className="mt-4 rounded-xl bg-[#111113] p-4 ring-1 ring-white/[0.08]">
          <p className="text-xs font-semibold text-white">
            Palabras silenciadas solo en tu dispositivo
          </p>
          <p className="mt-1 text-xs text-zinc-400">
            Tú decides qué ocultar en tu pantalla sin depender de moderadores centrales.
          </p>
          <form onSubmit={handleAddMute} className="mt-3 flex items-center gap-2 max-w-sm">
            <input
              type="text"
              value={newMuteWord}
              onChange={(e) => setNewMuteWord(e.target.value)}
              placeholder="Ej. spoiler"
              className="flex-1 rounded-lg bg-[#18181B] px-3 py-2 text-xs text-white placeholder:text-zinc-500 focus:outline-none focus:ring-1 focus:ring-white/25"
            />
            <button
              type="submit"
              className="flex items-center gap-1 rounded-lg bg-white px-3 py-2 text-xs font-semibold text-zinc-950 hover:bg-zinc-200 whitespace-nowrap shrink-0"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Añadir</span>
            </button>
          </form>

          {mutedKeywords.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-2">
              {mutedKeywords.map((word) => (
                <button
                  key={word}
                  type="button"
                  onClick={() => onRemoveMutedKeyword(word)}
                  className="inline-flex items-center gap-1 rounded-md bg-[#18181B] px-2.5 py-1 text-xs text-zinc-300 hover:bg-[#27272A] hover:text-white"
                >
                  <span>{word}</span>
                  <X className="h-3 w-3" />
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Duration Segmented Controls + Category Bar */}
      <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-white/[0.08] pb-4">
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                category === cat
                  ? 'bg-white text-zinc-950'
                  : 'text-zinc-400 hover:bg-white/5 hover:text-zinc-200'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1 rounded-lg bg-[#18181B] p-1 shrink-0 self-start sm:self-auto">
          {(
            [
              { id: 'all', label: 'Todos' },
              { id: 'short', label: 'Cortos' },
              { id: 'long', label: 'Largos +10m' },
              { id: 'local', label: 'Locales' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setDurationFilter(item.id)}
              className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                durationFilter === item.id
                  ? 'bg-[#27272A] text-white'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {/* Responsive Grid */}
      {filteredPosts.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center py-20 text-center">
          <p className="text-sm font-medium text-zinc-300">No hay videos que coincidan</p>
          <p className="mt-1 text-xs text-zinc-500">
            Prueba otra búsqueda, limpia los filtros o publica un video desde tu dispositivo.
          </p>
        </div>
      ) : (
        <div className="mt-6 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
          {filteredPosts.map((post) => (
            <button
              key={post.id}
              type="button"
              onClick={() => onOpenPost(post.id)}
              className="group flex flex-col text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E11D48] rounded-xl"
            >
              <div className="relative aspect-[9/16] w-full overflow-hidden rounded-xl bg-[#18181B]">
                <img
                  src={post.posterUrl}
                  alt={post.title}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                />
                <div className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-black/85 via-black/30 to-transparent" />
                <div className="absolute bottom-2.5 left-2.5 right-2.5 flex items-center justify-between text-[11px] font-medium text-white">
                  <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                    <Play className="h-3 w-3 fill-white" />
                    {post.durationSec > 0 ? formatDuration(post.durationSec) : 'YouTube'}
                  </span>
                  <span className="font-mono text-zinc-200 tabular-nums">
                    {formatCompactCount(post.likes)}
                  </span>
                </div>
              </div>

              <h3 className="mt-2.5 text-[13px] font-semibold leading-snug text-zinc-100 line-clamp-2 group-hover:text-white">
                {post.title}
              </h3>

              {/* Clean unboxed metadata */}
              <p className="mt-1 text-xs text-zinc-400 truncate">
                {post.creatorHandle}
                <span aria-hidden="true" className="mx-1.5 text-zinc-600">·</span>
                {post.sourceType === 'local-blob' ? 'Local' : post.category}
              </p>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
