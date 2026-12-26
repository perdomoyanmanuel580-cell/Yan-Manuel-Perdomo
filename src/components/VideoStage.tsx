import { useEffect, useRef, useState } from 'react';
import {
  Bookmark,
  ExternalLink,
  Heart,
  Info,
  Maximize2,
  MessageCircle,
  Pause,
  PictureInPicture2,
  Play,
  Repeat,
  Share2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { getVideoBlob } from '../lib/db';
import { formatCompactCount, formatDuration } from '../lib/social';
import type { VideoPost } from '../types/nodo';

interface VideoStageProps {
  post: VideoPost;
  isActive: boolean;
  isLiked: boolean;
  isSaved: boolean;
  isFollowing: boolean;
  commentCount: number;
  isMuted: boolean;
  onToggleMute: () => void;
  onToggleLike: () => void;
  onDoubleTapLike: () => void;
  onToggleSave: () => void;
  onToggleFollow: () => void;
  onOpenComments: () => void;
  onOpenDetails: () => void;
  onOpenShare: () => void;
  onOpenCreator: () => void;
}

const SPEEDS = [0.75, 1, 1.25, 1.5, 2];

export function VideoStage({
  post,
  isActive,
  isLiked,
  isSaved,
  isFollowing,
  commentCount,
  isMuted,
  onToggleMute,
  onToggleLike,
  onDoubleTapLike,
  onToggleSave,
  onToggleFollow,
  onOpenComments,
  onOpenDetails,
  onOpenShare,
  onOpenCreator,
}: VideoStageProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const tapTimerRef = useRef<number | null>(null);

  const [objectUrl, setObjectUrl] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState(true);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(post.durationSec || 60);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [loopEnabled, setLoopEnabled] = useState(true);
  const [imageError, setImageError] = useState(false);
  const [heartBursts, setHeartBursts] = useState<Array<{ id: number; x: number; y: number }>>([]);
  const [showCenterFlash, setShowCenterFlash] = useState<'play' | 'pause' | null>(null);
  const [isSeeking, setIsSeeking] = useState(false);

  // Load real video Blob from IndexedDB when sourceType === 'local-blob'
  useEffect(() => {
    let active = true;
    let createdUrl: string | null = null;

    if (post.sourceType === 'local-blob' && post.blobKey) {
      getVideoBlob(post.blobKey)
        .then((blob) => {
          if (!active || !blob) return;
          createdUrl = URL.createObjectURL(blob);
          setObjectUrl(createdUrl);
        })
        .catch(() => {
          if (active) setObjectUrl(null);
        });
    } else {
      setObjectUrl(null);
    }

    return () => {
      active = false;
      if (createdUrl) {
        URL.revokeObjectURL(createdUrl);
      }
    };
  }, [post.blobKey, post.sourceType]);

  // Reset play state on slide change
  useEffect(() => {
    if (isActive) {
      setIsPlaying(true);
      if (post.sourceType === 'local-blob' && videoRef.current) {
        videoRef.current.play().catch(() => {
          setIsPlaying(false);
        });
      }
    } else {
      setIsPlaying(false);
      if (videoRef.current) {
        videoRef.current.pause();
      }
    }
  }, [isActive, post.sourceType]);

  // Sync mute and speed on real <video>
  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.muted = isMuted;
      videoRef.current.playbackRate = playbackRate;
      videoRef.current.loop = loopEnabled;
    }
  }, [isMuted, playbackRate, loopEnabled, objectUrl]);

  // Simulated fluid timeline progression for curated reels
  useEffect(() => {
    if (post.sourceType !== 'curated-reel' || !isActive || !isPlaying || isSeeking) return;
    const interval = window.setInterval(() => {
      setCurrentTime((prev) => {
        const next = prev + 0.25 * playbackRate;
        if (next >= duration) {
          return loopEnabled ? 0 : duration;
        }
        return next;
      });
    }, 250);
    return () => window.clearInterval(interval);
  }, [post.sourceType, isActive, isPlaying, playbackRate, duration, loopEnabled, isSeeking]);

  // Keyboard shortcuts when active slide
  useEffect(() => {
    if (!isActive) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
      ) {
        return;
      }

      if (e.code === 'Space' || e.key.toLowerCase() === 'k') {
        e.preventDefault();
        togglePlayPause();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        seekRelative(5);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        seekRelative(-5);
      } else if (e.key.toLowerCase() === 'f') {
        e.preventDefault();
        toggleFullscreen();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const flashState = (state: 'play' | 'pause') => {
    setShowCenterFlash(state);
    window.setTimeout(() => setShowCenterFlash(null), 520);
  };

  const togglePlayPause = () => {
    if (post.sourceType === 'youtube') return;
    if (post.sourceType === 'local-blob' && videoRef.current) {
      if (videoRef.current.paused) {
        videoRef.current.play().catch(() => {});
        setIsPlaying(true);
        flashState('play');
      } else {
        videoRef.current.pause();
        setIsPlaying(false);
        flashState('pause');
      }
      return;
    }

    setIsPlaying((prev) => {
      const next = !prev;
      flashState(next ? 'play' : 'pause');
      return next;
    });
  };

  const seekRelative = (delta: number) => {
    const target = Math.max(0, Math.min(duration, currentTime + delta));
    setCurrentTime(target);
    if (post.sourceType === 'local-blob' && videoRef.current) {
      videoRef.current.currentTime = target;
    }
  };

  const handleScrub = (nextVal: number) => {
    setCurrentTime(nextVal);
    if (post.sourceType === 'local-blob' && videoRef.current) {
      videoRef.current.currentTime = nextVal;
    }
  };

  const cycleSpeed = () => {
    const idx = SPEEDS.indexOf(playbackRate);
    const next = SPEEDS[(idx + 1) % SPEEDS.length];
    setPlaybackRate(next);
  };

  const togglePiP = async () => {
    if (!videoRef.current || !document.pictureInPictureEnabled) return;
    try {
      if (document.pictureInPictureElement) {
        await document.exitPictureInPicture();
      } else {
        await videoRef.current.requestPictureInPicture();
      }
    } catch {
      // Ignore unsupported browser errors
    }
  };

  const toggleFullscreen = async () => {
    if (!containerRef.current) return;
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        await containerRef.current.requestFullscreen();
      }
    } catch {
      // Ignore sandbox fullscreen blocks
    }
  };

  const handleStageClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (post.sourceType === 'youtube') return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    if (tapTimerRef.current !== null) {
      window.clearTimeout(tapTimerRef.current);
      tapTimerRef.current = null;
      const burstId = Date.now() + Math.random();
      setHeartBursts((prev) => [...prev.slice(-3), { id: burstId, x, y }]);
      window.setTimeout(() => {
        setHeartBursts((prev) => prev.filter((item) => item.id !== burstId));
      }, 780);
      onDoubleTapLike();
    } else {
      tapTimerRef.current = window.setTimeout(() => {
        tapTimerRef.current = null;
        togglePlayPause();
      }, 210);
    }
  };

  const progressPct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;
  const isLongForm = duration >= 600;

  return (
    <div
      ref={containerRef}
      className="relative flex h-full w-full items-center justify-center overflow-hidden bg-[#09090B] select-none"
    >
      {/* Main Media Surface */}
      <div
        onClick={handleStageClick}
        className="relative h-full w-full max-w-[520px] lg:h-[calc(100dvh-2rem)] lg:w-auto lg:aspect-[9/16] lg:rounded-2xl overflow-hidden bg-[#111113] lg:ring-1 lg:ring-white/[0.08] cursor-pointer"
      >
        {post.sourceType === 'youtube' && post.youtubeId ? (
          <div className="h-full w-full bg-black">
            <iframe
              title={post.title}
              src={`https://www.youtube-nocookie.com/embed/${post.youtubeId}?rel=0&modestbranding=1&playsinline=1${isActive ? '&autoplay=0' : ''}`}
              className="h-full w-full border-0"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
              allowFullScreen
            />
          </div>
        ) : post.sourceType === 'local-blob' && objectUrl ? (
          <video
            ref={videoRef}
            src={objectUrl}
            poster={post.posterUrl}
            playsInline
            muted={isMuted}
            loop={loopEnabled}
            preload="metadata"
            onLoadedMetadata={(e) => {
              const vid = e.currentTarget;
              if (Number.isFinite(vid.duration) && vid.duration > 0) {
                setDuration(vid.duration);
              }
            }}
            onTimeUpdate={(e) => {
              if (!isSeeking) {
                setCurrentTime(e.currentTarget.currentTime);
              }
            }}
            className="h-full w-full object-contain bg-black"
          />
        ) : (
          <div className="relative h-full w-full overflow-hidden bg-[#111113]">
            {!imageError ? (
              <img
                src={post.posterUrl}
                alt={post.title}
                referrerPolicy="no-referrer"
                onError={() => setImageError(true)}
                className={`h-full w-full object-cover transition-opacity duration-300 ${
                  isActive ? 'animate-cinema-pan' : ''
                } ${!isPlaying ? 'cinema-paused' : ''}`}
              />
            ) : (
              <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-[#18181B] via-[#111113] to-[#271219] p-8 text-center">
                <Play className="mb-3 h-10 w-10 text-zinc-400" />
                <p className="text-sm font-medium text-zinc-200">{post.title}</p>
              </div>
            )}
          </div>
        )}

        {/* Measured Contrast Scrims (skip heavy scrim on YouTube iframe) */}
        {post.sourceType !== 'youtube' && (
          <>
            <div className="pointer-events-none absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-black/65 via-black/25 to-transparent" />
            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-60 bg-gradient-to-t from-black/90 via-black/50 to-transparent" />
          </>
        )}

        {/* Double-tap heart animations */}
        {heartBursts.map((burst) => (
          <div
            key={burst.id}
            style={{ left: burst.x, top: burst.y }}
            className="pointer-events-none absolute z-30 animate-heart-pop"
          >
            <Heart className="h-24 w-24 fill-[#E11D48] text-[#E11D48] drop-shadow-2xl" />
          </div>
        ))}

        {/* Transient play/pause center feedback */}
        {showCenterFlash && (
          <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center">
            <div className="flex h-16 w-16 items-center justify-center rounded-full bg-black/55 backdrop-blur-sm">
              {showCenterFlash === 'play' ? (
                <Play className="h-7 w-7 translate-x-0.5 fill-white text-white" />
              ) : (
                <Pause className="h-7 w-7 fill-white text-white" />
              )}
            </div>
          </div>
        )}

        {/* Paused affordance */}
        {post.sourceType !== 'youtube' && !isPlaying && !showCenterFlash && (
          <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center">
            <div className="flex h-16 w-16 items-center justify-center rounded-full bg-black/50 backdrop-blur-sm ring-1 ring-white/15">
              <Play className="h-7 w-7 translate-x-0.5 fill-white text-white" />
            </div>
          </div>
        )}

        {/* Top discreet player utility bar (audio / speed / loop / fullscreen) */}
        {post.sourceType !== 'youtube' && (
          <div
            onClick={(e) => e.stopPropagation()}
            className="absolute right-3 top-14 lg:top-3 z-20 flex items-center gap-1"
          >
            <button
              type="button"
              onClick={cycleSpeed}
              title="Velocidad de reproducción"
              aria-label="Cambiar velocidad de reproducción"
              className="flex h-10 min-w-[44px] items-center justify-center rounded-lg bg-black/45 px-2 font-mono text-xs font-medium text-white/95 backdrop-blur-md transition-colors hover:bg-black/70 tabular-nums"
            >
              {playbackRate}x
            </button>
            <button
              type="button"
              onClick={() => setLoopEnabled((v) => !v)}
              title={loopEnabled ? 'Repetición activada' : 'Repetición desactivada'}
              aria-label="Alternar repetición"
              className={`flex h-10 w-10 items-center justify-center rounded-lg backdrop-blur-md transition-colors ${
                loopEnabled ? 'bg-black/55 text-white' : 'bg-black/30 text-white/50 hover:text-white'
              }`}
            >
              <Repeat className="h-4 w-4" />
            </button>
            {post.sourceType === 'local-blob' && (
              <button
                type="button"
                onClick={togglePiP}
                title="Imagen en imagen"
                aria-label="Imagen en imagen"
                className="hidden sm:flex h-10 w-10 items-center justify-center rounded-lg bg-black/45 text-white/90 backdrop-blur-md transition-colors hover:bg-black/70"
              >
                <PictureInPicture2 className="h-4 w-4" />
              </button>
            )}
            <button
              type="button"
              onClick={onToggleMute}
              title={isMuted ? 'Activar sonido' : 'Silenciar'}
              aria-label={isMuted ? 'Activar sonido' : 'Silenciar'}
              className="flex h-10 w-10 items-center justify-center rounded-lg bg-black/45 text-white/90 backdrop-blur-md transition-colors hover:bg-black/70"
            >
              {isMuted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={toggleFullscreen}
              title="Pantalla completa"
              aria-label="Pantalla completa"
              className="hidden sm:flex h-10 w-10 items-center justify-center rounded-lg bg-black/45 text-white/90 backdrop-blur-md transition-colors hover:bg-black/70"
            >
              <Maximize2 className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Bottom creator & description overlay */}
        <div
          onClick={(e) => e.stopPropagation()}
          className={`pointer-events-auto absolute inset-x-0 z-20 px-4 ${
            post.sourceType === 'youtube' ? 'bottom-16 lg:bottom-4' : 'bottom-16 lg:bottom-4'
          } pr-16 lg:pr-16`}
        >
          {post.sourceType !== 'youtube' && (
            <>
              <div className="mb-1.5 flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={onOpenCreator}
                  className="text-sm font-semibold text-white hover:underline whitespace-nowrap shrink-0"
                >
                  {post.creatorHandle}
                </button>
                <span aria-hidden="true" className="text-white/40">·</span>
                <button
                  type="button"
                  onClick={onToggleFollow}
                  className={`text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    isFollowing ? 'text-white/75 hover:text-white' : 'text-[#FB7185] hover:text-[#FDA4AF]'
                  }`}
                >
                  {isFollowing ? 'Siguiendo' : 'Seguir'}
                </button>
              </div>

              <h2 className="mb-1 text-[15px] font-semibold leading-snug text-white line-clamp-2">
                {post.title}
              </h2>

              <p className="mb-2 text-[13px] leading-relaxed text-zinc-200/90 line-clamp-2">
                {post.description}
              </p>

              {/* Clean unboxed metadata row — zero pill clutter */}
              <div className="mb-3 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-zinc-300/90">
                <span>{post.category}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">
                  {formatDuration(duration)}
                  {isLongForm ? ' (largo)' : ''}
                </span>
                <span aria-hidden="true">·</span>
                <span>{post.sourceType === 'local-blob' ? 'Archivo local' : 'Nodo abierto'}</span>
                {post.creatorSocials.youtube && (
                  <>
                    <span aria-hidden="true">·</span>
                    <a
                      href={post.creatorSocials.youtube}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-zinc-200 hover:text-white underline decoration-white/30 underline-offset-2"
                    >
                      YouTube
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  </>
                )}
              </div>

              {/* Precision Scrub Bar for short or multi-hour videos */}
              <div className="flex items-center gap-2.5 pt-1">
                <span className="w-12 font-mono text-[11px] text-white/85 tabular-nums">
                  {formatDuration(currentTime)}
                </span>
                <div className="relative flex flex-1 items-center">
                  <div className="pointer-events-none absolute inset-x-0 h-[3px] rounded-full bg-white/25 overflow-hidden">
                    <div
                      className="h-full bg-[#E11D48] transition-[width] duration-75"
                      style={{ width: `${progressPct}%` }}
                    />
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={Math.max(1, duration)}
                    step={0.1}
                    value={Math.min(currentTime, duration)}
                    onMouseDown={() => setIsSeeking(true)}
                    onMouseUp={() => setIsSeeking(false)}
                    onTouchStart={() => setIsSeeking(true)}
                    onTouchEnd={() => setIsSeeking(false)}
                    onChange={(e) => handleScrub(Number(e.target.value))}
                    aria-label="Posición de reproducción"
                    className="nodo-scrub relative z-10 w-full"
                  />
                </div>
                <span className="w-12 text-right font-mono text-[11px] text-white/70 tabular-nums">
                  {formatDuration(duration)}
                </span>
              </div>
            </>
          )}
        </div>

        {/* Right-side vertical thumb action stack (Mobile & compact inside stage; also visible on desktop) */}
        <div
          onClick={(e) => e.stopPropagation()}
          className="absolute bottom-24 right-2.5 lg:bottom-14 z-20 flex flex-col items-center gap-3"
        >
          <button
            type="button"
            onClick={onOpenCreator}
            aria-label={`Ver perfil de ${post.creatorName}`}
            className="relative flex h-11 w-11 items-center justify-center rounded-full text-xs font-semibold text-white ring-2 ring-white/80 transition-transform active:scale-95"
            style={{ backgroundColor: post.avatarColor }}
          >
            {post.avatarInitials}
          </button>

          <button
            type="button"
            onClick={onToggleLike}
            aria-label={isLiked ? 'Quitar me gusta' : 'Me gusta'}
            className="flex min-h-[44px] min-w-[44px] flex-col items-center justify-center gap-0.5 text-white transition-transform active:scale-90"
          >
            <Heart
              className={`h-7 w-7 drop-shadow transition-colors ${
                isLiked ? 'fill-[#E11D48] text-[#E11D48]' : 'text-white'
              }`}
            />
            <span className="font-mono text-[11px] font-medium drop-shadow tabular-nums">
              {formatCompactCount(post.likes + (isLiked ? 1 : 0))}
            </span>
          </button>

          <button
            type="button"
            onClick={onOpenComments}
            aria-label="Abrir comentarios"
            className="flex min-h-[44px] min-w-[44px] flex-col items-center justify-center gap-0.5 text-white transition-transform active:scale-90"
          >
            <MessageCircle className="h-7 w-7 drop-shadow" />
            <span className="font-mono text-[11px] font-medium drop-shadow tabular-nums">
              {formatCompactCount(commentCount)}
            </span>
          </button>

          <button
            type="button"
            onClick={onToggleSave}
            aria-label={isSaved ? 'Quitar de guardados' : 'Guardar video'}
            className="flex min-h-[44px] min-w-[44px] flex-col items-center justify-center gap-0.5 text-white transition-transform active:scale-90"
          >
            <Bookmark
              className={`h-6 w-6 drop-shadow transition-colors ${
                isSaved ? 'fill-white text-white' : 'text-white'
              }`}
            />
            <span className="text-[10px] font-medium drop-shadow">
              {isSaved ? 'Guardado' : 'Guardar'}
            </span>
          </button>

          <button
            type="button"
            onClick={onOpenShare}
            aria-label="Compartir video"
            className="flex min-h-[44px] min-w-[44px] flex-col items-center justify-center gap-0.5 text-white transition-transform active:scale-90"
          >
            <Share2 className="h-6 w-6 drop-shadow" />
            <span className="text-[10px] font-medium drop-shadow">Compartir</span>
          </button>

          <button
            type="button"
            onClick={onOpenDetails}
            aria-label="Detalles técnicos y verificación"
            className="flex xl:hidden min-h-[44px] min-w-[44px] flex-col items-center justify-center gap-0.5 text-white/90 transition-transform active:scale-90"
          >
            <Info className="h-6 w-6 drop-shadow" />
            <span className="text-[10px] font-medium drop-shadow">Nodo</span>
          </button>
        </div>
      </div>
    </div>
  );
}
