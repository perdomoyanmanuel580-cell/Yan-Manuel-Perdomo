export function extractYouTubeId(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  // Allow direct 11-char ID
  if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) {
    return trimmed;
  }

  try {
    const normalized = trimmed.startsWith('http') ? trimmed : `https://${trimmed}`;
    const url = new URL(normalized);
    const host = url.hostname.replace(/^www\./, '');

    if (host === 'youtu.be') {
      const id = url.pathname.slice(1).split('/')[0];
      return /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : null;
    }

    if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'youtube-nocookie.com') {
      const v = url.searchParams.get('v');
      if (v && /^[a-zA-Z0-9_-]{11}$/.test(v)) return v;

      const parts = url.pathname.split('/').filter(Boolean);
      const markerIdx = parts.findIndex((p) => p === 'shorts' || p === 'embed' || p === 'live' || p === 'v');
      if (markerIdx !== -1 && parts[markerIdx + 1]) {
        const id = parts[markerIdx + 1];
        return /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : null;
      }
    }
  } catch {
    return null;
  }

  return null;
}

export function normalizeSocialUrl(
  platform: 'google' | 'youtube' | 'facebook' | 'instagram',
  raw: string
): string {
  const value = raw.trim();
  if (!value) return '';

  if (/^https?:\/\//i.test(value)) {
    return value;
  }

  const handle = value.replace(/^@/, '');
  switch (platform) {
    case 'youtube':
      return value.includes('youtube.com') || value.includes('youtu.be')
        ? `https://${value}`
        : `https://www.youtube.com/@${handle}`;
    case 'instagram':
      return value.includes('instagram.com')
        ? `https://${value}`
        : `https://www.instagram.com/${handle}`;
    case 'facebook':
      return value.includes('facebook.com')
        ? `https://${value}`
        : `https://www.facebook.com/${handle}`;
    case 'google':
      return value.includes('@') && !value.startsWith('@')
        ? `mailto:${value}`
        : value.includes('.')
          ? `https://${value}`
          : value;
  }
}

export function displaySocialHandle(
  platform: 'google' | 'youtube' | 'facebook' | 'instagram',
  urlOrHandle?: string
): string {
  if (!urlOrHandle) return '';
  if (urlOrHandle.startsWith('mailto:')) return urlOrHandle.replace('mailto:', '');
  try {
    const u = new URL(urlOrHandle);
    const path = u.pathname.replace(/^\/+|\/+$/g, '');
    if (path) return path.startsWith('@') ? path : `@${path.split('/').pop()}`;
    return u.hostname;
  } catch {
    return urlOrHandle;
  }
}

export function formatDuration(totalSeconds: number): string {
  if (!Number.isFinite(totalSeconds) || totalSeconds < 0) return '0:00';
  const secs = Math.floor(totalSeconds);
  const h = Math.floor(secs / 3600);
  const m = Math.floor((secs % 3600) / 60);
  const s = secs % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function formatBytes(bytes?: number): string {
  if (!bytes || bytes <= 0) return '—';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let idx = 0;
  let val = bytes;
  while (val >= 1024 && idx < units.length - 1) {
    val /= 1024;
    idx += 1;
  }
  return `${val >= 10 || idx === 0 ? Math.round(val) : val.toFixed(1)} ${units[idx]}`;
}

export function formatCompactCount(num: number): string {
  if (num >= 1_000_000) return `${(num / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  if (num >= 1_000) return `${(num / 1_000).toFixed(1).replace(/\.0$/, '')}K`;
  return String(num);
}

export function formatRelativeDate(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const min = Math.floor(diffMs / 60000);
  if (min < 1) return 'Ahora';
  if (min < 60) return `Hace ${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return `Hace ${h} h`;
  const d = Math.floor(h / 24);
  if (d < 30) return `Hace ${d} d`;
  return new Date(iso).toLocaleDateString('es-ES', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function isSafeExternalUrl(url?: string): boolean {
  if (!url) return false;
  return /^https?:\/\//i.test(url) || /^mailto:/i.test(url);
}
