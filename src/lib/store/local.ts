import { promises as fs } from "node:fs";
import path from "node:path";
import type { GiftRecord, PhotoRecord } from "@/lib/schema";
import type { RetentionKind, Store } from "./types";

/**
 * Development fallback used when Supabase is not configured.
 * Writes JSON and photo files under .data/ in the project folder.
 * It does NOT work on Vercel (read-only, per-request filesystem).
 */

const ROOT = path.join(process.cwd(), ".data");
const GIFTS = path.join(ROOT, "gifts");
const PHOTOS = path.join(ROOT, "photos");
const FILES = path.join(ROOT, "files");

const SAFE_ID = /^[A-Za-z0-9_-]{1,64}$/;
function safe(id: string): string {
  if (!SAFE_ID.test(id)) throw new Error("Invalid id");
  return id;
}

async function ensure() {
  await Promise.all([GIFTS, PHOTOS, FILES].map((d) => fs.mkdir(d, { recursive: true })));
}

async function readJson<T>(file: string): Promise<T | null> {
  try {
    return JSON.parse(await fs.readFile(file, "utf8")) as T;
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw e;
  }
}

async function writeJson(file: string, data: unknown) {
  const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(data, null, 2));
  await fs.rename(tmp, file);
}

export class LocalStore implements Store {
  readonly kind = "local" as const;

  async createGift(gift: GiftRecord) {
    await ensure();
    await writeJson(path.join(GIFTS, `${safe(gift.id)}.json`), gift);
  }

  async getGift(id: string) {
    if (!SAFE_ID.test(id)) return null;
    await ensure();
    return readJson<GiftRecord>(path.join(GIFTS, `${id}.json`));
  }

  async getGiftBySlug(slug: string) {
    if (!SAFE_ID.test(slug)) return null;
    await ensure();
    for (const f of await fs.readdir(GIFTS)) {
      if (!f.endsWith(".json")) continue;
      const g = await readJson<GiftRecord>(path.join(GIFTS, f));
      if (g?.slug === slug) return g;
    }
    return null;
  }

  async updateGift(id: string, patch: Partial<GiftRecord>) {
    const g = await this.getGift(id);
    if (!g) throw new Error("Gift not found");
    const next = { ...g, ...patch, updatedAt: new Date().toISOString() };
    await writeJson(path.join(GIFTS, `${safe(id)}.json`), next);
    return next;
  }

  async deleteGift(id: string) {
    // Every record for this gift, music included: read the files directly, not the filtered list.
    await ensure();
    for (const f of await fs.readdir(PHOTOS)) {
      if (!f.endsWith(".json")) continue;
      const p = await readJson<PhotoRecord>(path.join(PHOTOS, f));
      if (p?.giftId === id) await this.deletePhoto(p);
    }
    await fs.rm(path.join(GIFTS, `${safe(id)}.json`), { force: true });
  }

  async listPhotos(giftId: string) {
    await ensure();
    const out: PhotoRecord[] = [];
    for (const f of await fs.readdir(PHOTOS)) {
      if (!f.endsWith(".json")) continue;
      const p = await readJson<PhotoRecord>(path.join(PHOTOS, f));
      if (p?.giftId === giftId) out.push(p);
    }
    return out.sort((a, b) => a.displayOrder - b.displayOrder || a.createdAt.localeCompare(b.createdAt));
  }

  async addPhoto(photo: PhotoRecord, bytes: Buffer) {
    await ensure();
    await fs.writeFile(path.join(FILES, safe(photo.id)), bytes);
    await writeJson(path.join(PHOTOS, `${safe(photo.id)}.json`), photo);
  }

  async updatePhoto(id: string, patch: Partial<PhotoRecord>) {
    const p = await this.getPhoto(id);
    if (!p) throw new Error("Photo not found");
    await writeJson(path.join(PHOTOS, `${safe(id)}.json`), { ...p, ...patch });
  }

  async getPhoto(id: string) {
    if (!SAFE_ID.test(id)) return null;
    await ensure();
    return readJson<PhotoRecord>(path.join(PHOTOS, `${id}.json`));
  }

  async readPhotoBytes(photo: PhotoRecord) {
    return fs.readFile(path.join(FILES, safe(photo.id)));
  }

  async deletePhoto(photo: PhotoRecord) {
    await fs.rm(path.join(FILES, safe(photo.id)), { force: true });
    await fs.rm(path.join(FILES, `${safe(photo.id)}-poster`), { force: true });
    await fs.rm(path.join(PHOTOS, `${safe(photo.id)}.json`), { force: true });
  }

  async createUploadTarget(giftId: string, photoId: string) {
    // Development only: the browser sends the bytes to our own route, which calls writeUpload.
    return { url: `/api/gifts/${safe(giftId)}/videos/${safe(photoId)}/raw`, form: false };
  }

  async writeUpload(photoId: string, bytes: Buffer) {
    await ensure();
    await fs.writeFile(path.join(FILES, safe(photoId)), bytes);
  }

  async readHead(_storagePath: string, photoId: string, bytes: number) {
    try {
      const fh = await fs.open(path.join(FILES, safe(photoId)), "r");
      const buf = Buffer.alloc(bytes);
      const { bytesRead } = await fh.read(buf, 0, bytes, 0);
      await fh.close();
      return buf.subarray(0, bytesRead);
    } catch {
      return null;
    }
  }

  async addPhotoRecord(photo: PhotoRecord) {
    await ensure();
    await writeJson(path.join(PHOTOS, `${safe(photo.id)}.json`), photo);
  }

  async putPoster(photo: PhotoRecord, jpeg: Buffer) {
    await fs.writeFile(path.join(FILES, `${safe(photo.id)}-poster`), jpeg);
  }

  async readPoster(photo: PhotoRecord) {
    return fs.readFile(path.join(FILES, `${safe(photo.id)}-poster`)).catch(() => null);
  }

  async mediaUrl() {
    return null;
  }

  async discardUpload(_storagePath: string, photoId: string) {
    await fs.rm(path.join(FILES, safe(photoId)), { force: true });
  }

  private async allGifts(): Promise<GiftRecord[]> {
    await ensure();
    const out: GiftRecord[] = [];
    for (const f of await fs.readdir(GIFTS)) if (f.endsWith(".json")) {
      const g = await readJson<GiftRecord>(path.join(GIFTS, f));
      if (g) out.push(g);
    }
    return out;
  }

  async countRecentGifts(creatorKey: string, sinceIso: string) {
    return (await this.allGifts()).filter((g) => g.creatorKey === creatorKey && g.createdAt >= sinceIso).length;
  }

  async listGiftIds(kind: RetentionKind, beforeIso: string, limit: number) {
    const match = (g: GiftRecord) =>
      kind === "never-written"
        ? !g.content && g.createdAt < beforeIso
        : kind === "unpublished"
          ? !g.published && Boolean(g.content) && g.updatedAt < beforeIso
          : g.published && (g.lastOpenedAt ?? g.updatedAt) < beforeIso;
    return (await this.allGifts()).filter(match).slice(0, limit).map((g) => g.id);
  }

  async forgetCreatorKeys(beforeIso: string) {
    let n = 0;
    for (const g of await this.allGifts()) {
      if (g.creatorKey && g.createdAt < beforeIso) {
        await writeJson(path.join(GIFTS, `${safe(g.id)}.json`), { ...g, creatorKey: null });
        n++;
      }
    }
    return n;
  }

  async retireVideo(p: PhotoRecord) {
    const poster = path.join(FILES, `${safe(p.id)}-poster`);
    await fs.rename(poster, path.join(FILES, safe(p.id)));
    await writeJson(path.join(PHOTOS, `${safe(p.id)}.json`), { ...p, mimeType: "image/jpeg", storagePath: `${p.storagePath}.poster.jpg` });
  }

  async sweepOrphans(beforeIso: string) {
    await ensure();
    const used = new Set<string>();
    for (const f of await fs.readdir(PHOTOS)) if (f.endsWith(".json")) {
      const id = f.slice(0, -5);
      used.add(id);
      used.add(`${id}-poster`);
    }
    let files = 0;
    let bytes = 0;
    for (const f of await fs.readdir(FILES)) {
      if (used.has(f)) continue;
      const st = await fs.stat(path.join(FILES, f));
      if (st.mtime.toISOString() >= beforeIso) continue;
      await fs.rm(path.join(FILES, f), { force: true });
      files++;
      bytes += st.size;
    }
    return { files, bytes };
  }
}
