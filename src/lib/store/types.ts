import type { GiftRecord, PhotoRecord } from "@/lib/schema";

/**
 * never-written: started, no gift written (by creation time)
 * unpublished:   written but not published (by last change)
 * idle:          published and not opened (by last opened, or last change if never opened)
 */
export type RetentionKind = "never-written" | "unpublished" | "idle";

export interface Store {
  readonly kind: "supabase" | "local";

  createGift(gift: GiftRecord): Promise<void>;
  getGift(id: string): Promise<GiftRecord | null>;
  getGiftBySlug(slug: string): Promise<GiftRecord | null>;
  updateGift(id: string, patch: Partial<Omit<GiftRecord, "id" | "slug" | "editToken" | "createdAt">>): Promise<GiftRecord>;
  /** Deletes the gift, its photo rows and the photo files. */
  deleteGift(id: string): Promise<void>;

  /** Photos and videos (never music). */
  listPhotos(giftId: string): Promise<PhotoRecord[]>;
  /** The gift's background music, if any (stored alongside photos, kept out of every photo list). */
  listAudio?(giftId: string): Promise<PhotoRecord[]>;
  addPhoto(photo: PhotoRecord, bytes: Buffer): Promise<void>;
  updatePhoto(id: string, patch: Partial<Pick<PhotoRecord, "description" | "displayOrder" | "aiCaption">>): Promise<void>;
  getPhoto(id: string): Promise<PhotoRecord | null>;
  readPhotoBytes(photo: PhotoRecord): Promise<Buffer>;
  deletePhoto(photo: PhotoRecord): Promise<void>;

  /* Video: too big to pass through the app, so the browser uploads it straight to storage. */
  /** A one-time URL the browser PUTs the file to. `form`: send as multipart (Supabase); otherwise raw bytes to our own route. */
  createUploadTarget(giftId: string, photoId: string, storagePath: string): Promise<{ url: string; form: boolean }>;
  /** The first bytes of an uploaded file, to check what it really is. Null if nothing was uploaded. */
  readHead(storagePath: string, photoId: string, bytes: number): Promise<Buffer | null>;
  /** Records media whose file is already in storage. */
  addPhotoRecord(photo: PhotoRecord): Promise<void>;
  putPoster(photo: PhotoRecord, jpeg: Buffer): Promise<void>;
  readPoster(photo: PhotoRecord): Promise<Buffer | null>;
  /** A short-lived direct link for streaming a video, or null when the app streams it itself. */
  mediaUrl(photo: PhotoRecord, seconds: number): Promise<string | null>;
  /** How many gifts one creator key made since a time (the hourly limit). */
  countRecentGifts(creatorKey: string, sinceIso: string): Promise<number>;
  /** Gift ids a retention rule applies to (see RetentionKind), older than a time. */
  listGiftIds(kind: RetentionKind, beforeIso: string, limit: number): Promise<string[]>;
  /** Clears the hashed network address on gifts made before a time. Returns how many. */
  forgetCreatorKeys(beforeIso: string): Promise<number>;
  /** Replaces a video with its still frame and deletes the video file. */
  retireVideo(photo: PhotoRecord): Promise<void>;
  /** Removes stored files no gift uses (unfinished uploads, leftovers), older than a time. */
  sweepOrphans(beforeIso: string): Promise<{ files: number; bytes: number }>;
  /** Removes an uploaded file that failed checks. */
  discardUpload(storagePath: string, photoId: string): Promise<void>;
}
