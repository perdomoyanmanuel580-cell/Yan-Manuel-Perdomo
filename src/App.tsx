import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bookmark,
  ChevronDown,
  ChevronUp,
  Compass,
  Home,
  Plus,
  Search,
  User,
  Users,
} from 'lucide-react';
import { ExploreView } from './components/ExploreView';
import { ProfileView } from './components/ProfileView';
import { RightPanel } from './components/RightPanel';
import { ShareSheet } from './components/ShareSheet';
import { Toast } from './components/Toast';
import { UploadModal } from './components/UploadModal';
import { VideoStage } from './components/VideoStage';
import { generateNodeKeyBundle } from './lib/crypto';
import {
  deletePostById,
  deleteVideoBlob,
  hydrateNodeMeta,
  loadAllComments,
  loadAllPosts,
  putComment,
  putPost,
  setMeta,
} from './lib/db';
import { SEED_COMMENTS, SEED_POSTS } from './lib/seedData';
import type {
  AppView,
  CommentItem,
  CreatorProfile,
  FeedFilter,
  LocalBackupPayload,
  NodeKeyBundle,
  RightPanelTab,
  VideoPost,
} from './types/nodo';

const CHANNEL_NAME = 'nodo-mesh-v1';

export default function App() {
  const feedScrollRef = useRef<HTMLDivElement | null>(null);
  const channelRef = useRef<BroadcastChannel | null>(null);

  const [isReady, setIsReady] = useState(false);
  const [profile, setProfile] = useState<CreatorProfile | null>(null);
  const [keys, setKeys] = useState<NodeKeyBundle | null>(null);

  const [posts, setPosts] = useState<VideoPost[]>([]);
  const [comments, setComments] = useState<CommentItem[]>([]);
  const [likedIds, setLikedIds] = useState<string[]>([]);
  const [savedIds, setSavedIds] = useState<string[]>([]);
  const [followingIds, setFollowingIds] = useState<string[]>([]);
  const [mutedKeywords, setMutedKeywords] = useState<string[]>([]);

  const [view, setView] = useState<AppView>('feed');
  const [feedFilter, setFeedFilter] = useState<FeedFilter>('for-you');
  const [activeIndex, setActiveIndex] = useState(0);
  const [isMuted, setIsMuted] = useState(true);

  const [rightTab, setRightTab] = useState<RightPanelTab>('comments');
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [sharePost, setSharePost] = useState<VideoPost | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const showToast = useCallback((message: string) => {
    setToastMsg(message);
    window.setTimeout(() => {
      setToastMsg((prev) => (prev === message ? null : prev));
    }, 2400);
  }, []);

  // Hydrate IndexedDB + generate local ECDSA identity on first boot
  useEffect(() => {
    let mounted = true;
    async function boot() {
      const [meta, storedPosts, storedComments] = await Promise.all([
        hydrateNodeMeta(),
        loadAllPosts(),
        loadAllComments(),
      ]);

      let activeKeys = meta.keys;
      if (!activeKeys) {
        activeKeys = await generateNodeKeyBundle();
        await setMeta('keys', activeKeys);
      }

      let activeProfile = meta.profile;
      if (!activeProfile) {
        activeProfile = {
          id: `node-local-${activeKeys.fingerprint.slice(0, 4).toLowerCase()}`,
          handle: '@mi.nodo',
          displayName: 'Mi Nodo',
          bio: 'Creador independiente. Publico sin anuncios ni límite de duración.',
          publicKeyFingerprint: activeKeys.fingerprint,
          publicKeyJwk: activeKeys.publicKeyJwk,
          socials: {},
          joinedAt: new Date().toISOString(),
          avatarInitials: 'MN',
          avatarColor: '#E11D48',
        };
        await setMeta('profile', activeProfile);
      }

      let finalPosts = storedPosts;
      if (finalPosts.length === 0) {
        finalPosts = SEED_POSTS;
        await Promise.all(SEED_POSTS.map((p) => putPost(p)));
      }

      let finalComments = storedComments;
      if (finalComments.length === 0) {
        finalComments = SEED_COMMENTS;
        await Promise.all(SEED_COMMENTS.map((c) => putComment(c)));
      }

      if (!mounted) return;
      setKeys(activeKeys);
      setProfile(activeProfile);
      setPosts(finalPosts);
      setComments(finalComments);
      setLikedIds(meta.likedIds);
      setSavedIds(meta.savedIds);
      setFollowingIds(meta.followingIds);
      setMutedKeywords(meta.mutedKeywords);
      setIsReady(true);
    }

    void boot();
    return () => {
      mounted = false;
    };
  }, []);

  // Optional serverless live multi-tab peer sync via BroadcastChannel
  useEffect(() => {
    if (typeof BroadcastChannel === 'undefined') return;
    const ch = new BroadcastChannel(CHANNEL_NAME);
    channelRef.current = ch;

    ch.onmessage = (event) => {
      const msg = event.data as
        | { type: 'new-post'; post: VideoPost }
        | { type: 'new-comment'; comment: CommentItem }
        | { type: 'delete-post'; id: string };

      if (!msg || !msg.type) return;
      if (msg.type === 'new-post') {
        setPosts((prev) => (prev.some((p) => p.id === msg.post.id) ? prev : [msg.post, ...prev]));
      } else if (msg.type === 'new-comment') {
        setComments((prev) =>
          prev.some((c) => c.id === msg.comment.id) ? prev : [msg.comment, ...prev]
        );
      } else if (msg.type === 'delete-post') {
        setPosts((prev) => prev.filter((p) => p.id !== msg.id));
      }
    };

    return () => {
      ch.close();
      channelRef.current = null;
    };
  }, []);

  // Apply personal client-side keyword filters
  const visiblePosts = useMemo(() => {
    if (mutedKeywords.length === 0) return posts;
    return posts.filter((post) => {
      const haystack = `${post.title} ${post.description} ${post.creatorHandle} ${post.tags.join(' ')}`.toLowerCase();
      return !mutedKeywords.some((kw) => haystack.includes(kw));
    });
  }, [posts, mutedKeywords]);

  const feedPosts = useMemo(() => {
    if (feedFilter === 'following') {
      return visiblePosts.filter((p) => followingIds.includes(p.creatorId));
    }
    return visiblePosts;
  }, [visiblePosts, feedFilter, followingIds]);

  const savedPosts = useMemo(
    () => visiblePosts.filter((p) => savedIds.includes(p.id)),
    [visiblePosts, savedIds]
  );

  const publishedPosts = useMemo(
    () => (profile ? posts.filter((p) => p.creatorId === profile.id) : []),
    [posts, profile]
  );

  // Clamp activeIndex safely
  useEffect(() => {
    if (activeIndex >= feedPosts.length && feedPosts.length > 0) {
      setActiveIndex(feedPosts.length - 1);
    }
  }, [activeIndex, feedPosts.length]);

  const activePost = feedPosts[activeIndex] ?? null;

  const activePostComments = useMemo(
    () => (activePost ? comments.filter((c) => c.videoId === activePost.id) : []),
    [comments, activePost]
  );

  const scrollToIndex = useCallback(
    (idx: number) => {
      const clamped = Math.max(0, Math.min(feedPosts.length - 1, idx));
      setActiveIndex(clamped);
      const container = feedScrollRef.current;
      if (!container) return;
      container.scrollTo({
        top: clamped * container.clientHeight,
        behavior: 'smooth',
      });
    },
    [feedPosts.length]
  );

  // Sync activeIndex with scroll-snap position
  const handleFeedScroll = () => {
    const container = feedScrollRef.current;
    if (!container || container.clientHeight === 0) return;
    const nextIdx = Math.round(container.scrollTop / container.clientHeight);
    if (nextIdx !== activeIndex && nextIdx >= 0 && nextIdx < feedPosts.length) {
      setActiveIndex(nextIdx);
    }
  };

  const toggleLike = useCallback(
    (postId: string, forceAdd = false) => {
      setLikedIds((prev) => {
        const exists = prev.includes(postId);
        if (forceAdd && exists) return prev;
        const next = exists ? prev.filter((id) => id !== postId) : [...prev, postId];
        void setMeta('likedIds', next);
        return next;
      });
    },
    []
  );

  const toggleSave = useCallback(
    (postId: string) => {
      setSavedIds((prev) => {
        const exists = prev.includes(postId);
        const next = exists ? prev.filter((id) => id !== postId) : [...prev, postId];
        void setMeta('savedIds', next);
        showToast(exists ? 'Quitado de guardados' : 'Guardado en tu nodo');
        return next;
      });
    },
    [showToast]
  );

  const toggleFollow = useCallback(
    (creatorId: string) => {
      setFollowingIds((prev) => {
        const exists = prev.includes(creatorId);
        const next = exists ? prev.filter((id) => id !== creatorId) : [...prev, creatorId];
        void setMeta('followingIds', next);
        showToast(exists ? 'Dejaste de seguir' : 'Siguiendo al creador');
        return next;
      });
    },
    [showToast]
  );

  // Global desktop keyboard navigation for feed
  useEffect(() => {
    if (view !== 'feed' || uploadOpen || sharePost) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
      ) {
        return;
      }

      if (e.key === 'ArrowDown' || e.key.toLowerCase() === 'j') {
        e.preventDefault();
        scrollToIndex(activeIndex + 1);
      } else if (e.key === 'ArrowUp' || e.key.toLowerCase() === 'k') {
        if (e.key === 'ArrowUp') {
          e.preventDefault();
          scrollToIndex(activeIndex - 1);
        }
      } else if (e.key.toLowerCase() === 'm') {
        setIsMuted((v) => !v);
      } else if (e.key.toLowerCase() === 'l' && activePost) {
        toggleLike(activePost.id);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [view, uploadOpen, sharePost, activeIndex, activePost, scrollToIndex, toggleLike]);

  const handlePublishPost = (post: VideoPost) => {
    void putPost(post);
    setPosts((prev) => [post, ...prev]);
    channelRef.current?.postMessage({ type: 'new-post', post });
    setFeedFilter('for-you');
    setView('feed');
    setActiveIndex(0);
    window.setTimeout(() => {
      feedScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
    }, 60);
  };

  const handleDeletePost = async (post: VideoPost) => {
    await deletePostById(post.id);
    if (post.blobKey) {
      await deleteVideoBlob(post.blobKey).catch(() => {});
    }
    setPosts((prev) => prev.filter((p) => p.id !== post.id));
    channelRef.current?.postMessage({ type: 'delete-post', id: post.id });
    setMobileSheetOpen(false);
    showToast('Publicación eliminada del nodo local');
  };

  const handleAddComment = (videoId: string, text: string) => {
    if (!profile) return;
    const comment: CommentItem = {
      id: `c-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      videoId,
      authorId: profile.id,
      authorHandle: profile.handle,
      authorName: profile.displayName,
      authorFingerprint: profile.publicKeyFingerprint,
      avatarInitials: profile.avatarInitials,
      avatarColor: profile.avatarColor,
      text,
      createdAt: new Date().toISOString(),
    };
    void putComment(comment);
    setComments((prev) => [comment, ...prev]);
    channelRef.current?.postMessage({ type: 'new-comment', comment });
  };

  const handleUpdateProfile = (next: CreatorProfile) => {
    setProfile(next);
    void setMeta('profile', next);

    // Sync creator socials/handle on locally authored posts
    setPosts((prev) =>
      prev.map((post) => {
        if (post.creatorId !== next.id) return post;
        const updated: VideoPost = {
          ...post,
          creatorName: next.displayName,
          creatorHandle: next.handle,
          creatorSocials: next.socials,
          avatarInitials: next.avatarInitials,
        };
        void putPost(updated);
        return updated;
      })
    );
  };

  const handleAddMutedKeyword = (word: string) => {
    setMutedKeywords((prev) => {
      if (prev.includes(word)) return prev;
      const next = [...prev, word];
      void setMeta('mutedKeywords', next);
      showToast(`"${word}" ocultado localmente`);
      return next;
    });
  };

  const handleRemoveMutedKeyword = (word: string) => {
    setMutedKeywords((prev) => {
      const next = prev.filter((w) => w !== word);
      void setMeta('mutedKeywords', next);
      return next;
    });
  };

  const handleOpenPostFromGrid = (postId: string) => {
    setFeedFilter('for-you');
    const idx = visiblePosts.findIndex((p) => p.id === postId);
    setView('feed');
    const targetIdx = idx >= 0 ? idx : 0;
    setActiveIndex(targetIdx);
    window.setTimeout(() => {
      const container = feedScrollRef.current;
      if (container) {
        container.scrollTo({ top: targetIdx * container.clientHeight, behavior: 'auto' });
      }
    }, 40);
  };

  const handleExportBackup = () => {
    if (!profile) return;
    const payload: LocalBackupPayload = {
      version: 1,
      exportedAt: new Date().toISOString(),
      profile,
      posts: posts.filter((p) => p.sourceType !== 'local-blob'),
      comments,
      followingIds,
      likedIds,
      savedIds,
      mutedKeywords,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `nodo-respaldo-${profile.publicKeyFingerprint.slice(0, 9).toLowerCase()}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showToast('Respaldo JSON descargado');
  };

  const handleImportBackup = async (file: File) => {
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as Partial<LocalBackupPayload>;
      if (!parsed || typeof parsed !== 'object' || !parsed.profile) {
        showToast('El archivo no es un respaldo válido de NODO');
        return;
      }

      handleUpdateProfile(parsed.profile);
      if (Array.isArray(parsed.posts)) {
        for (const p of parsed.posts) {
          if (p.id && p.title) {
            await putPost(p);
          }
        }
        setPosts((prev) => {
          const map = new Map<string, VideoPost>();
          [...parsed.posts!, ...prev].forEach((item) => map.set(item.id, item));
          return Array.from(map.values()).sort(
            (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
          );
        });
      }
      if (Array.isArray(parsed.comments)) {
        for (const c of parsed.comments) {
          if (c.id && c.text) {
            await putComment(c);
          }
        }
        setComments((prev) => {
          const map = new Map<string, CommentItem>();
          [...parsed.comments!, ...prev].forEach((item) => map.set(item.id, item));
          return Array.from(map.values()).sort(
            (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
          );
        });
      }
      if (Array.isArray(parsed.followingIds)) {
        setFollowingIds(parsed.followingIds);
        void setMeta('followingIds', parsed.followingIds);
      }
      if (Array.isArray(parsed.savedIds)) {
        setSavedIds(parsed.savedIds);
        void setMeta('savedIds', parsed.savedIds);
      }
      if (Array.isArray(parsed.mutedKeywords)) {
        setMutedKeywords(parsed.mutedKeywords);
        void setMeta('mutedKeywords', parsed.mutedKeywords);
      }
      showToast('Respaldo importado en tu nodo');
    } catch {
      showToast('No se pudo leer el archivo JSON');
    }
  };

  if (!isReady || !profile || !keys) {
    return (
      <div className="flex h-[100dvh] w-full items-center justify-center bg-[#09090B] text-white">
        <span className="text-lg font-bold tracking-tight">NODO</span>
      </div>
    );
  }

  return (
    <div className="flex h-[100dvh] w-full overflow-hidden bg-[#09090B] text-[#FAFAFA]">
      {/* Desktop Left Navigation Rail */}
      <aside className="hidden lg:flex w-[232px] shrink-0 flex-col justify-between border-r border-white/[0.08] bg-[#09090B] px-4 py-5">
        <div>
          <button
            type="button"
            onClick={() => {
              setView('feed');
              setFeedFilter('for-you');
            }}
            className="mb-8 px-2 text-left text-xl font-bold tracking-tight text-white whitespace-nowrap shrink-0"
          >
            NODO
          </button>

          <nav className="space-y-1">
            <button
              type="button"
              onClick={() => {
                setView('feed');
                setFeedFilter('for-you');
              }}
              className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                view === 'feed' && feedFilter === 'for-you'
                  ? 'bg-[#18181B] text-white'
                  : 'text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-100'
              }`}
            >
              <Home className="h-[18px] w-[18px] shrink-0" />
              <span>Para ti</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setView('feed');
                setFeedFilter('following');
                setActiveIndex(0);
              }}
              className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                view === 'feed' && feedFilter === 'following'
                  ? 'bg-[#18181B] text-white'
                  : 'text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-100'
              }`}
            >
              <Users className="h-[18px] w-[18px] shrink-0" />
              <span>Siguiendo</span>
            </button>

            <button
              type="button"
              onClick={() => setView('explore')}
              className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                view === 'explore'
                  ? 'bg-[#18181B] text-white'
                  : 'text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-100'
              }`}
            >
              <Compass className="h-[18px] w-[18px] shrink-0" />
              <span>Explorar</span>
            </button>

            <button
              type="button"
              onClick={() => setView('saved')}
              className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                view === 'saved'
                  ? 'bg-[#18181B] text-white'
                  : 'text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-100'
              }`}
            >
              <Bookmark className="h-[18px] w-[18px] shrink-0" />
              <span>Guardados</span>
            </button>

            <button
              type="button"
              onClick={() => setView('profile')}
              className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                view === 'profile'
                  ? 'bg-[#18181B] text-white'
                  : 'text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-100'
              }`}
            >
              <User className="h-[18px] w-[18px] shrink-0" />
              <span>Perfil</span>
            </button>
          </nav>

          <button
            type="button"
            onClick={() => setUploadOpen(true)}
            className="mt-6 flex w-full items-center justify-center gap-2 rounded-lg bg-[#E11D48] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#BE123C] whitespace-nowrap"
          >
            <Plus className="h-4 w-4" />
            <span>Publicar</span>
          </button>
        </div>

        <div className="border-t border-white/[0.06] px-2 pt-4 text-[11px] text-zinc-500 space-y-1">
          <p className="font-mono text-zinc-400 tabular-nums">{profile.publicKeyFingerprint}</p>
          <p>Sin anuncios · Local-first</p>
        </div>
      </aside>

      {/* Main Content Stage */}
      <main className="relative flex flex-1 min-w-0 overflow-hidden">
        {view === 'feed' && (
          <>
            {/* Mobile Compact Top Overlay Switcher (< 15% cap) */}
            <header className="lg:hidden pointer-events-none fixed inset-x-0 top-0 z-30 flex items-center justify-between px-4 pt-safe h-12">
              <span className="pointer-events-auto text-base font-bold tracking-tight text-white drop-shadow">
                NODO
              </span>
              <div className="pointer-events-auto flex items-center gap-4 text-sm font-semibold">
                <button
                  type="button"
                  onClick={() => {
                    setFeedFilter('following');
                    setActiveIndex(0);
                  }}
                  className={`relative py-1 drop-shadow transition-opacity whitespace-nowrap ${
                    feedFilter === 'following' ? 'text-white opacity-100' : 'text-white/65'
                  }`}
                >
                  Siguiendo
                  {feedFilter === 'following' && (
                    <span className="absolute inset-x-2 -bottom-0.5 h-0.5 bg-white" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setFeedFilter('for-you');
                    setActiveIndex(0);
                  }}
                  className={`relative py-1 drop-shadow transition-opacity whitespace-nowrap ${
                    feedFilter === 'for-you' ? 'text-white opacity-100' : 'text-white/65'
                  }`}
                >
                  Para ti
                  {feedFilter === 'for-you' && (
                    <span className="absolute inset-x-2 -bottom-0.5 h-0.5 bg-white" />
                  )}
                </button>
              </div>
              <button
                type="button"
                onClick={() => setView('explore')}
                aria-label="Buscar y explorar"
                className="pointer-events-auto flex h-10 w-10 items-center justify-center text-white drop-shadow"
              >
                <Search className="h-5 w-5" />
              </button>
            </header>

            {/* Vertical Snap Feed */}
            <div className="relative flex-1 min-w-0 h-full">
              {feedPosts.length === 0 ? (
                <div className="flex h-full flex-col items-center justify-center px-6 text-center">
                  <p className="text-base font-semibold text-white">
                    {feedFilter === 'following'
                      ? 'Aún no sigues a ningún creador'
                      : 'No hay videos visibles'}
                  </p>
                  <p className="mt-1.5 max-w-sm text-xs leading-relaxed text-zinc-400">
                    {feedFilter === 'following'
                      ? 'Sigue creadores desde el feed Para ti para construir tu lista sin algoritmos.'
                      : 'Revisa tus filtros personales o publica un video desde tu dispositivo.'}
                  </p>
                  <button
                    type="button"
                    onClick={() => setFeedFilter('for-you')}
                    className="mt-4 rounded-lg bg-white px-4 py-2 text-xs font-semibold text-zinc-950 hover:bg-zinc-200"
                  >
                    Ir a Para ti
                  </button>
                </div>
              ) : (
                <div
                  ref={feedScrollRef}
                  onScroll={handleFeedScroll}
                  className="h-full w-full snap-y snap-mandatory overflow-y-auto no-scrollbar"
                >
                  {feedPosts.map((post, idx) => {
                    const commentCount = comments.filter((c) => c.videoId === post.id).length;
                    return (
                      <section
                        key={post.id}
                        className="h-[100dvh] w-full snap-start snap-always flex items-center justify-center lg:py-4"
                      >
                        <VideoStage
                          post={post}
                          isActive={idx === activeIndex}
                          isLiked={likedIds.includes(post.id)}
                          isSaved={savedIds.includes(post.id)}
                          isFollowing={followingIds.includes(post.creatorId)}
                          commentCount={commentCount}
                          isMuted={isMuted}
                          onToggleMute={() => setIsMuted((v) => !v)}
                          onToggleLike={() => toggleLike(post.id)}
                          onDoubleTapLike={() => toggleLike(post.id, true)}
                          onToggleSave={() => toggleSave(post.id)}
                          onToggleFollow={() => toggleFollow(post.creatorId)}
                          onOpenComments={() => {
                            setRightTab('comments');
                            setMobileSheetOpen(true);
                          }}
                          onOpenDetails={() => {
                            setRightTab('details');
                            setMobileSheetOpen(true);
                          }}
                          onOpenCreator={() => {
                            setRightTab('creator');
                            setMobileSheetOpen(true);
                          }}
                          onOpenShare={() => setSharePost(post)}
                        />
                      </section>
                    );
                  })}
                </div>
              )}

              {/* Desktop Quick Prev / Next Arrows */}
              {feedPosts.length > 1 && (
                <div className="hidden lg:flex fixed bottom-8 right-6 xl:right-[384px] z-20 flex-col gap-2">
                  <button
                    type="button"
                    onClick={() => scrollToIndex(activeIndex - 1)}
                    disabled={activeIndex === 0}
                    aria-label="Video anterior"
                    className="flex h-10 w-10 items-center justify-center rounded-full bg-[#18181B] text-white ring-1 ring-white/10 transition-colors hover:bg-[#27272A] disabled:opacity-30"
                  >
                    <ChevronUp className="h-5 w-5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => scrollToIndex(activeIndex + 1)}
                    disabled={activeIndex >= feedPosts.length - 1}
                    aria-label="Siguiente video"
                    className="flex h-10 w-10 items-center justify-center rounded-full bg-[#18181B] text-white ring-1 ring-white/10 transition-colors hover:bg-[#27272A] disabled:opacity-30"
                  >
                    <ChevronDown className="h-5 w-5" />
                  </button>
                </div>
              )}
            </div>

            {/* Desktop Contextual Right Panel */}
            {activePost && (
              <aside className="hidden xl:block w-[360px] shrink-0 border-l border-white/[0.08] bg-[#111113]">
                <RightPanel
                  post={activePost}
                  comments={activePostComments}
                  activeTab={rightTab}
                  onChangeTab={setRightTab}
                  onAddComment={handleAddComment}
                  isFollowing={followingIds.includes(activePost.creatorId)}
                  onToggleFollow={toggleFollow}
                  canDelete={activePost.creatorId === profile.id}
                  onDeletePost={(p) => void handleDeletePost(p)}
                  onToast={showToast}
                />
              </aside>
            )}
          </>
        )}

        {view === 'explore' && (
          <ExploreView
            posts={visiblePosts}
            mutedKeywords={mutedKeywords}
            onAddMutedKeyword={handleAddMutedKeyword}
            onRemoveMutedKeyword={handleRemoveMutedKeyword}
            onOpenPost={handleOpenPostFromGrid}
          />
        )}

        {view === 'saved' && (
          <ExploreView
            posts={savedPosts}
            mutedKeywords={mutedKeywords}
            onAddMutedKeyword={handleAddMutedKeyword}
            onRemoveMutedKeyword={handleRemoveMutedKeyword}
            onOpenPost={handleOpenPostFromGrid}
            title="Guardados"
            subtitle="Tu biblioteca privada almacenada localmente en este dispositivo."
          />
        )}

        {view === 'profile' && (
          <ProfileView
            profile={profile}
            publishedPosts={publishedPosts}
            savedPosts={savedPosts}
            followingCount={followingIds.length}
            onUpdateProfile={handleUpdateProfile}
            onOpenPost={handleOpenPostFromGrid}
            onOpenUpload={() => setUploadOpen(true)}
            onExportBackup={handleExportBackup}
            onImportBackup={(file) => void handleImportBackup(file)}
            onToast={showToast}
          />
        )}
      </main>

      {/* Mobile Bottom Navigation Bar */}
      <nav className="lg:hidden fixed inset-x-0 bottom-0 z-30 border-t border-white/[0.08] bg-[#09090B]/92 backdrop-blur-md pb-safe">
        <div className="grid grid-cols-5 items-center h-14">
          <button
            type="button"
            onClick={() => {
              setView('feed');
              setFeedFilter('for-you');
            }}
            className={`flex h-full flex-col items-center justify-center gap-0.5 transition-colors ${
              view === 'feed' ? 'text-white' : 'text-zinc-500'
            }`}
          >
            <Home className="h-5 w-5" />
            <span className="text-[10px] font-medium">Inicio</span>
          </button>

          <button
            type="button"
            onClick={() => setView('explore')}
            className={`flex h-full flex-col items-center justify-center gap-0.5 transition-colors ${
              view === 'explore' ? 'text-white' : 'text-zinc-500'
            }`}
          >
            <Compass className="h-5 w-5" />
            <span className="text-[10px] font-medium">Explorar</span>
          </button>

          <button
            type="button"
            onClick={() => setUploadOpen(true)}
            aria-label="Publicar video"
            className="flex h-full items-center justify-center"
          >
            <span className="flex h-9 w-11 items-center justify-center rounded-xl bg-[#E11D48] text-white transition-transform active:scale-95">
              <Plus className="h-5 w-5 stroke-[2.5]" />
            </span>
          </button>

          <button
            type="button"
            onClick={() => setView('saved')}
            className={`flex h-full flex-col items-center justify-center gap-0.5 transition-colors ${
              view === 'saved' ? 'text-white' : 'text-zinc-500'
            }`}
          >
            <Bookmark className="h-5 w-5" />
            <span className="text-[10px] font-medium">Guardados</span>
          </button>

          <button
            type="button"
            onClick={() => setView('profile')}
            className={`flex h-full flex-col items-center justify-center gap-0.5 transition-colors ${
              view === 'profile' ? 'text-white' : 'text-zinc-500'
            }`}
          >
            <User className="h-5 w-5" />
            <span className="text-[10px] font-medium">Perfil</span>
          </button>
        </div>
      </nav>

      {/* Mobile / Tablet Slide-Up Sheet for Comments / Details / Creator */}
      {mobileSheetOpen && activePost && (
        <div
          onClick={() => setMobileSheetOpen(false)}
          className="xl:hidden fixed inset-0 z-40 flex items-end justify-center bg-black/65 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="h-[74dvh] w-full max-w-lg overflow-hidden rounded-t-3xl bg-[#111113] ring-1 ring-white/[0.08] animate-sheet-up"
          >
            <RightPanel
              post={activePost}
              comments={activePostComments}
              activeTab={rightTab}
              onChangeTab={setRightTab}
              onAddComment={handleAddComment}
              isFollowing={followingIds.includes(activePost.creatorId)}
              onToggleFollow={toggleFollow}
              canDelete={activePost.creatorId === profile.id}
              onDeletePost={(p) => void handleDeletePost(p)}
              onCloseMobile={() => setMobileSheetOpen(false)}
              onToast={showToast}
            />
          </div>
        </div>
      )}

      {/* Upload / YouTube Import Modal */}
      {uploadOpen && (
        <UploadModal
          profile={profile}
          keys={keys}
          onPublish={handlePublishPost}
          onClose={() => setUploadOpen(false)}
          onToast={showToast}
        />
      )}

      {/* Share & Cross-Post Modal */}
      {sharePost && (
        <ShareSheet
          post={sharePost}
          onClose={() => setSharePost(null)}
          onToast={showToast}
        />
      )}

      <Toast message={toastMsg} />
    </div>
  );
}
