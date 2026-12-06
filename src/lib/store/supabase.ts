import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { GiftRecord, PhotoRecord } from "@/lib/schema";
import type { RetentionKind, Store } from "./types";

/**
 * Supabase-backed store. Uses the service-role key on the server only.
 * Tables and the private bucket are created by supabase/schema.sql.
 */

export const BUCKET = "gift-photos";

type GiftRow = {
  id: string;
  slug: string;
  edit_token: string;
  recipient_name: string;
  occasion: string;
  relationship: string;
  questionnaire: GiftRecord["answers"];
  content: GiftRecord["content"];
  content_source: GiftRecord["contentSource"];
  published: boolean;
  reveal_at: string | null;
  passcode_hash: string | null;
  unlock_failures?: number;
  unlock_locked_until?: string | null;
  creator_key?: string | null;
  last_opened_at?: string | null;
  created_at: string;
  updated_at: string;
};

type PhotoRow = {
  id: string;
  gift_id: string;
  storage_path: string;
  original_filename: string;
  mime_type: string;
  user_description: string;
  display_order: number;
  ai_caption: string;
  width: number | null;
  height: number | null;
  created_at: string;
};

const toGift = (r: GiftRow): GiftRecord => ({
  id: r.id,
  slug: r.slug,
  editToken: r.edit_token,
  recipientName: r.recipient_name,
  occasion: r.occasion,
  relationship: r.relationship,
  answers: r.questionnaire,
  content: r.content,
  contentSource: r.content_source,
  published: r.published,
  revealAt: r.reveal_at,
  passcodeHash: r.passcode_hash,
  unlockFailures: r.unlock_failures ?? 0,
  unlockLockedUntil: r.unlock_locked_until ?? null,
  creatorKey: r.creator_key ?? null,
  lastOpenedAt: r.last_opened_at ?? null,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
});

const giftPatchToRow = (p: Partial<GiftRecord>): Partial<GiftRow> => {
  const r: Partial<GiftRow> = {};
  if (p.recipientName !== undefined) r.recipient_name = p.recipientName;
  if (p.occasion !== undefined) r.occasion = p.occasion;
  if (p.relationship !== undefined) r.relationship = p.relationship;
  if (p.answers !== undefined) r.questionnaire = p.answers;
  if (p.content !== undefined) r.content = p.content;
  if (p.contentSource !== undefined) r.content_source = p.contentSource;
  if (p.published !== undefined) r.published = p.published;
  if (p.revealAt !== undefined) r.reveal_at = p.revealAt;
  if (p.passcodeHash !== undefined) r.passcode_hash = p.passcodeHash;
  if (p.unlockFailures !== undefined) r.unlock_failures = p.unlockFailures;
  if (p.unlockLockedUntil !== undefined) r.unlock_locked_until = p.unlockLockedUntil;
  if (p.creatorKey !== undefined) r.creator_key = p.creatorKey;
  if (p.lastOpenedAt !== undefined) r.last_opened_at = p.lastOpenedAt;
  return r;
};

const toPhoto = (r: PhotoRow): PhotoRecord => ({
  id: r.id,
  giftId: r.gift_id,
  storagePath: r.storage_path,
  originalName: r.original_filename,
  mimeType: r.mime_type,
  description: r.user_description,
  displayOrder: r.display_order,
  aiCaption: r.ai_caption,
  width: r.width,
  height: r.height,
  createdAt: r.created_at,
});

export class SupabaseStore implements Store {
  readonly kind = "supabase" as const;
  private db: SupabaseClient;

  constructor(url: string, serviceKey: string) {
    this.db = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  }

  async createGift(g: GiftRecord) {
    const { error } = await this.db.from("gifts").insert({
      id: g.id,
      slug: g.slug,
      edit_token: g.editToken,
      created_at: g.createdAt,
      updated_at: g.updatedAt,
      ...giftPatchToRow(g),
    });
    if (error) throw new Error(`Could not save gift: ${error.message}`);
  }

  async getGift(id: string) {
    const { data, error } = await this.db.from("gifts").select("*").eq("id", id).maybeSingle();
    if (error) throw new Error(error.message);
    return data ? toGift(data as GiftRow) : null;
  }

  async getGiftBySlug(slug: string) {
    const { data, error } = await this.db.from("gifts").select("*").eq("slug", slug).maybeSingle();
    if (error) throw new Error(error.message);
    return data ? toGift(data as GiftRow) : null;
  }

  async updateGift(id: string, patch: Partial<GiftRecord>) {
    const { data, error } = await this.db
      .from("gifts")
      .update({ ...giftPatchToRow(patch), updated_at: new Date().toISOString() })
      .eq("id", id)
      .select("*")
      .single();
    if (error) throw new Error(error.message);
    return toGift(data as GiftRow);
  }

  /** Every file in one gift's storage folder (photos, videos, posters, music, unfinished uploads). */
  private async folderFiles(folder: string): Promise<{ name: string; createdAt: string; size: number }[]> {
    const out: { name: string; createdAt: string; size: number }[] = [];
    for (let offset = 0; ; offset += 1000) {
      const { data, error } = await this.db.storage.from(BUCKET).list(folder, { limit: 1000, offset });
      if (error) throw new Error(`Could not list files: ${error.message}`);
      for (const f of data ?? []) if (f.id) out.push({ name: `${folder}/${f.name}`, createdAt: f.created_at ?? "", size: Number((f.metadata as { size?: number } | null)?.size ?? 0) });
      if (!data || data.length < 1000) return out;
    }
  }

  private async removeFiles(paths: string[]) {
    for (let i = 0; i < paths.length; i += 500) {
      const { error } = await this.db.storage.from(BUCKET).remove(paths.slice(i, i + 500));
      if (error) throw new Error(`Could not delete files: ${error.message}`);
    }
  }

  async deleteGift(id: string) {
    // Remove the whole folder, not just files listed in the photos table, so nothing is left behind.
    await this.removeFiles((await this.folderFiles(id)).map((f) => f.name));
    const { error } = await this.db.from("gifts").delete().eq("id", id); // photo rows cascade
    if (error) throw new Error(error.message);
  }

  async sweepOrphans(beforeIso: string) {
    const folders: string[] = [];
    for (let offset = 0; ; offset += 1000) {
      const { data, error } = await this.db.storage.from(BUCKET).list("", { limit: 1000, offset });
      if (error) throw new Error(`Could not list folders: ${error.message}`);
      for (const f of data ?? []) if (!f.id) folders.push(f.name);
      if (!data || data.length < 1000) break;
    }
    let files = 0;
    let bytes = 0;
    for (const folder of folders) {
      const { data: gift } = await this.db.from("gifts").select("id").eq("id", folder).maybeSingle();
      const { data: rows } = gift ? await this.db.from("photos").select("storage_path").eq("gift_id", folder) : { data: [] };
      const used = new Set((rows ?? []).flatMap((r: { storage_path: string }) => [r.storage_path, `${r.storage_path}.poster.jpg`]));
      // A file no gift uses, and old enough that it isn't an upload still in progress.
      const stray = (await this.folderFiles(folder)).filter((f) => !used.has(f.name) && (!gift || f.createdAt < beforeIso));
      if (!stray.length) continue;
      await this.removeFiles(stray.map((f) => f.name));
      files += stray.length;
      bytes += stray.reduce((t, f) => t + f.size, 0);
    }
    return { files, bytes };
  }

  async listPhotos(giftId: string) {
    const { data, error } = await this.db
      .from("photos")
      .select("*")
      .eq("gift_id", giftId)
      .order("display_order", { ascending: true })
      .order("created_at", { ascending: true });
    if (error) throw new Error(error.message);
    return (data as PhotoRow[]).map(toPhoto);
  }

  async addPhoto(p: PhotoRecord, bytes: Buffer) {
    const up = await this.db.storage.from(BUCKET).upload(p.storagePath, bytes, { contentType: p.mimeType, upsert: false });
    if (up.error) throw new Error(`Upload failed: ${up.error.message}`);
    const { error } = await this.db.from("photos").insert({
      id: p.id,
      gift_id: p.giftId,
      storage_path: p.storagePath,
      original_filename: p.originalName,
      mime_type: p.mimeType,
      user_description: p.description,
      display_order: p.displayOrder,
      ai_caption: p.aiCaption,
      width: p.width,
      height: p.height,
      created_at: p.createdAt,
    });
    if (error) {
      await this.db.storage.from(BUCKET).remove([p.storagePath]);
      throw new Error(`Could not save photo: ${error.message}`);
    }
  }

  async updatePhoto(id: string, patch: Partial<PhotoRecord>) {
    const r: Partial<PhotoRow> = {};
    if (patch.description !== undefined) r.user_description = patch.description;
    if (patch.displayOrder !== undefined) r.display_order = patch.displayOrder;
    if (patch.aiCaption !== undefined) r.ai_caption = patch.aiCaption;
    const { error } = await this.db.from("photos").update(r).eq("id", id);
    if (error) throw new Error(error.message);
  }

  async getPhoto(id: string) {
    const { data, error } = await this.db.from("photos").select("*").eq("id", id).maybeSingle();
    if (error) throw new Error(error.message);
    return data ? toPhoto(data as PhotoRow) : null;
  }

  async readPhotoBytes(p: PhotoRecord) {
    const { data, error } = await this.db.storage.from(BUCKET).download(p.storagePath);
    if (error || !data) throw new Error(`Could not read photo: ${error?.message ?? "missing"}`);
    return Buffer.from(await data.arrayBuffer());
  }

  async deletePhoto(p: PhotoRecord) {
    await this.db.storage.from(BUCKET).remove([p.storagePath, `${p.storagePath}.poster.jpg`]);
    const { error } = await this.db.from("photos").delete().eq("id", p.id);
    if (error) throw new Error(error.message);
  }

  async createUploadTarget(_giftId: string, _photoId: string, storagePath: string) {
    const { data, error } = await this.db.storage.from(BUCKET).createSignedUploadUrl(storagePath);
    if (error || !data) throw new Error(`Could not prepare the upload: ${error?.message ?? "no URL"}`);
    return { url: data.signedUrl, form: true };
  }

  async readHead(storagePath: string, _photoId: string, bytes: number) {
    const { data } = await this.db.storage.from(BUCKET).createSignedUrl(storagePath, 60);
    if (!data?.signedUrl) return null;
    const res = await fetch(data.signedUrl, { headers: { range: `bytes=0-${bytes - 1}` } });
    if (!res.ok) return null;
    return Buffer.from(await res.arrayBuffer()).subarray(0, bytes);
  }

  async addPhotoRecord(p: PhotoRecord) {
    const { error } = await this.db.from("photos").insert({
      id: p.id,
      gift_id: p.giftId,
      storage_path: p.storagePath,
      original_filename: p.originalName,
      mime_type: p.mimeType,
      user_description: p.description,
      display_order: p.displayOrder,
      ai_caption: p.aiCaption,
      width: p.width,
      height: p.height,
      created_at: p.createdAt,
    });
    if (error) throw new Error(`Could not save video: ${error.message}`);
  }

  async putPoster(p: PhotoRecord, jpeg: Buffer) {
    await this.db.storage.from(BUCKET).upload(`${p.storagePath}.poster.jpg`, jpeg, { contentType: "image/jpeg", upsert: true });
  }

  async readPoster(p: PhotoRecord) {
    const { data, error } = await this.db.storage.from(BUCKET).download(`${p.storagePath}.poster.jpg`);
    if (error || !data) return null;
    return Buffer.from(await data.arrayBuffer());
  }

  async mediaUrl(p: PhotoRecord, seconds: number) {
    const { data } = await this.db.storage.from(BUCKET).createSignedUrl(p.storagePath, seconds);
    return data?.signedUrl ?? null;
  }

  async discardUpload(storagePath: string) {
    await this.db.storage.from(BUCKET).remove([storagePath]);
  }

  async countRecentGifts(creatorKey: string, sinceIso: string) {
    const { count, error } = await this.db.from("gifts").select("id", { count: "exact", head: true }).eq("creator_key", creatorKey).gte("created_at", sinceIso);
    if (error) throw new Error(error.message);
    return count ?? 0;
  }

  async listGiftIds(kind: RetentionKind, beforeIso: string, limit: number) {
    let q = this.db.from("gifts").select("id");
    if (kind === "never-written") q = q.is("content", null).lt("created_at", beforeIso);
    else if (kind === "unpublished") q = q.eq("published", false).not("content", "is", null).lt("updated_at", beforeIso);
    // published and not opened since the cut-off (gifts never opened count from their last change)
    else q = q.eq("published", true).or(`last_opened_at.lt.${beforeIso},and(last_opened_at.is.null,updated_at.lt.${beforeIso})`);
    const { data, error } = await q.limit(limit);
    if (error) throw new Error(error.message);
    return (data as { id: string }[]).map((r) => r.id);
  }

  async forgetCreatorKeys(beforeIso: string) {
    const { data, error } = await this.db.from("gifts").update({ creator_key: null }).not("creator_key", "is", null).lt("created_at", beforeIso).select("id");
    if (error) throw new Error(error.message);
    return data?.length ?? 0;
  }

  async retireVideo(p: PhotoRecord) {
    // The video becomes its own still: the row points at the poster, the video file goes.
    const { error } = await this.db.from("photos").update({ mime_type: "image/jpeg", storage_path: `${p.storagePath}.poster.jpg` }).eq("id", p.id);
    if (error) throw new Error(error.message);
    await this.db.storage.from(BUCKET).remove([p.storagePath]);
  }
}
