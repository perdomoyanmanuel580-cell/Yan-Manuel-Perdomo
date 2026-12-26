export interface LinkedSocials {
  google?: string;
  youtube?: string;
  facebook?: string;
  instagram?: string;
}

export interface CreatorProfile {
  id: string;
  handle: string;
  displayName: string;
  bio: string;
  publicKeyFingerprint: string;
  publicKeyJwk?: JsonWebKey;
  socials: LinkedSocials;
  joinedAt: string;
  avatarInitials: string;
  avatarColor: string;
}

export type VideoSourceType = 'local-blob' | 'youtube' | 'curated-reel';

export type VideoLicense =
  | 'open-cc0'
  | 'open-attribution'
  | 'creator-owned';

export interface VideoPost {
  id: string;
  cid: string; // Content Identifier (SHA-256 hex digest)
  signature?: string; // ECDSA P-256 signature from creator node key
  sourceType: VideoSourceType;
  blobKey?: string; // IndexedDB key when sourceType === 'local-blob'
  posterUrl: string; // Generated still, data URL thumbnail, or YouTube thumbnail
  youtubeId?: string;
  title: string;
  description: string;
  category: string;
  tags: string[];
  durationSec: number; // Unlimited duration support
  width?: number;
  height?: number;
  fileSizeBytes?: number;
  mimeType?: string;
  audioLabel: string;
  creatorId: string;
  creatorHandle: string;
  creatorName: string;
  creatorFingerprint: string;
  creatorSocials: LinkedSocials;
  avatarInitials: string;
  avatarColor: string;
  license: VideoLicense;
  likes: number;
  views: number;
  createdAt: string;
}

export interface CommentItem {
  id: string;
  videoId: string;
  authorId: string;
  authorHandle: string;
  authorName: string;
  authorFingerprint: string;
  avatarInitials: string;
  avatarColor: string;
  text: string;
  createdAt: string;
}

export interface NodeKeyBundle {
  publicKeyJwk: JsonWebKey;
  privateKeyJwk: JsonWebKey;
  fingerprint: string;
}

export interface LocalBackupPayload {
  version: number;
  exportedAt: string;
  profile: CreatorProfile;
  posts: VideoPost[];
  comments: CommentItem[];
  followingIds: string[];
  likedIds: string[];
  savedIds: string[];
  mutedKeywords: string[];
}

export type AppView = 'feed' | 'explore' | 'saved' | 'profile';
export type FeedFilter = 'for-you' | 'following';
export type RightPanelTab = 'comments' | 'details' | 'creator';
