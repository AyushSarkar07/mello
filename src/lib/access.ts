import "server-only";
import { cookies } from "next/headers";
import { getStore } from "@/lib/store";
import { photoViewKey, safeEqual, unlockSignature } from "@/lib/ids";
import type { GiftRecord, PhotoRecord, StudioGift } from "@/lib/schema";

export const EDIT_HEADER = "x-edit-token";

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export function jsonError(e: unknown): Response {
  if (e instanceof HttpError) return Response.json({ error: e.message }, { status: e.status });
  console.error(e);
  // Never send internal error text (database or storage messages) to the browser.
  return Response.json({ error: "Something went wrong on our side. Your work is saved; please try again." }, { status: 500 });
}

/** Loads a gift for its creator. The edit token is the creator's only credential. */
export async function requireCreator(req: Request, id: string, tokenOverride?: string | null): Promise<GiftRecord> {
  const token = tokenOverride ?? req.headers.get(EDIT_HEADER);
  const gift = await getStore().getGift(id);
  if (!gift || !token || !safeEqual(token, gift.editToken)) {
    throw new HttpError(404, "Gift not found");
  }
  return gift;
}

export function toStudio(g: GiftRecord, photos: PhotoRecord[]): StudioGift {
  return {
    id: g.id,
    slug: g.slug,
    recipientName: g.recipientName,
    answers: g.answers,
    content: g.content,
    contentSource: g.contentSource,
    published: g.published,
    revealAt: g.revealAt,
    hasPasscode: Boolean(g.passcodeHash),
    musicSrc: g.content?.modules?.music ? `/api/photos/${g.content.modules.music.photoId}?c=${photoViewKey(g.content.modules.music.photoId, g.editToken)}` : null,
    photos: photos.map((p) => ({
      id: p.id,
      description: p.description,
      displayOrder: p.displayOrder,
      width: p.width,
      height: p.height,
      src: `/api/photos/${p.id}?c=${photoViewKey(p.id, g.editToken)}`,
      kind: p.mimeType.startsWith("video/") ? ("video" as const) : ("image" as const),
      poster: p.mimeType.startsWith("video/") ? `/api/photos/${p.id}?c=${photoViewKey(p.id, g.editToken)}&poster=1` : null,
    })),
  };
}

export const unlockCookieName = (slug: string) => `ks_${slug}`;

export type RecipientState = "missing" | "scheduled" | "locked" | "open";

/** What a recipient is allowed to see right now. */
export async function recipientState(gift: GiftRecord | null): Promise<RecipientState> {
  if (!gift || !gift.published || !gift.content) return "missing";
  if (gift.revealAt && new Date(gift.revealAt).getTime() > Date.now()) return "scheduled";
  if (gift.passcodeHash) {
    const jar = await cookies();
    const sig = jar.get(unlockCookieName(gift.slug))?.value;
    if (!sig || !safeEqual(sig, unlockSignature(gift.slug, gift.passcodeHash))) return "locked";
  }
  return "open";
}
