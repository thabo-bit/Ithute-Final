export const ADMIN_BOOTSTRAP_EMAIL = 'admin@ithuteng.co.za';

export function isBootstrapAdminEmail(email?: string | null): boolean {
  if (!email) return false;
  return email.trim().toLowerCase() === ADMIN_BOOTSTRAP_EMAIL;
}

export function generateStrongPassword(length = 12): string {
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lower = 'abcdefghijkmnopqrstuvwxyz';
  const digits = '23456789';
  const symbols = '!@#$%&*';
  const all = upper + lower + digits + symbols;
  const pick = (pool: string) => {
    const arr = new Uint32Array(1);
    crypto.getRandomValues(arr);
    return pool[arr[0] % pool.length];
  };
  const chars = [pick(upper), pick(lower), pick(digits), pick(symbols)];
  while (chars.length < length) {
    chars.push(pick(all));
  }
  for (let i = chars.length - 1; i > 0; i--) {
    const arr = new Uint32Array(1);
    crypto.getRandomValues(arr);
    const j = arr[0] % (i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join('');
}

export function makeSafeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}-${Date.now()}-${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

export function formatVideoEmbed(url: string): {
  platform: 'youtube' | 'facebook' | 'direct' | 'other' | 'none';
  embedUrl: string | null;
  directVideoUrl: string | null;
} {
  const trimmed = url.trim();
  if (!trimmed) return { platform: 'none', embedUrl: null, directVideoUrl: null };
  if (trimmed.startsWith('/api/videos/')) {
    return { platform: 'direct', embedUrl: null, directVideoUrl: trimmed };
  }
  try {
    const u = new URL(trimmed);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') {
      return { platform: 'none', embedUrl: null, directVideoUrl: null };
    }
    const host = u.hostname.toLowerCase();
    if (host === 'youtube.com' || host.endsWith('.youtube.com') || host === 'youtu.be') {
      let videoId = u.searchParams.get('v') || '';
      if (!videoId && host === 'youtu.be') {
        videoId = u.pathname.replace(/^\/+/, '').split('/')[0] || '';
      }
      if (!videoId && u.pathname.includes('/embed/')) {
        videoId = u.pathname.split('/embed/')[1]?.split('/')[0] || '';
      }
      if (!videoId && u.pathname.includes('/shorts/')) {
        videoId = u.pathname.split('/shorts/')[1]?.split('/')[0] || '';
      }
      const safeVideoId = videoId.replace(/[^a-zA-Z0-9_-]/g, '');
      if (safeVideoId) {
        return {
          platform: 'youtube',
          embedUrl: `https://www.youtube.com/embed/${safeVideoId}`,
          directVideoUrl: null,
        };
      }
    }
    if (host === 'facebook.com' || host.endsWith('.facebook.com') || host === 'fb.watch') {
      return {
        platform: 'facebook',
        embedUrl: `https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(trimmed)}&show_text=false&width=560`,
        directVideoUrl: null,
      };
    }
    const isDirectVideoFile =
      /\.(mp4|webm|mov|m4v|ogv|ogg)$/i.test(u.pathname) ||
      u.pathname.includes('/api/videos/');
    if (isDirectVideoFile) {
      return {
        platform: 'direct',
        embedUrl: null,
        directVideoUrl: trimmed,
      };
    }
    return { platform: 'other', embedUrl: null, directVideoUrl: null };
  } catch {
    return { platform: 'none', embedUrl: null, directVideoUrl: null };
  }
}
