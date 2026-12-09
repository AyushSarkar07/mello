import "server-only";
import { getStore } from "@/lib/store";
import type { ContentSource, GiftContent, GiftRecord, PhotoRecord } from "@/lib/schema";

/** Saves content and keeps each photo's ai_caption column in step with it. */
export async function saveContent(gift: GiftRecord, content: GiftContent, source: ContentSource | null): Promise<GiftRecord> {
  const store = getStore();
  const photos = await store.listPhotos(gift.id);
  const updated = await store.updateGift(gift.id, { content, ...(source ? { contentSource: source } : {}) });
  await Promise.all(
    photos
      .filter((p) => (content.captions[p.id] ?? "") !== p.aiCaption)
      .map((p) => store.updatePhoto(p.id, { aiCaption: content.captions[p.id] ?? "" })),
  );
  return updated;
}

/** Drops a photo from the story without touching anything else. */
export function withoutPhoto(content: GiftContent, photoId: string): GiftContent {
  const captions = { ...content.captions };
  delete captions[photoId];
  return {
    ...content,
    chapters: content.chapters.map((c) => ({ ...c, photoIds: c.photoIds.filter((id) => id !== photoId) })),
    loose: (content.loose ?? []).filter((id) => id !== photoId),
    captions,
  };
}

/** Puts newly uploaded photos into the story, or swaps one in for a replaced photo. */
export function withNewPhotos(content: GiftContent, added: PhotoRecord[], replaceId?: string | null): GiftContent {
  const next: GiftContent = {
    ...content,
    chapters: content.chapters.map((c) => ({ ...c, photoIds: [...c.photoIds] })),
    loose: [...(content.loose ?? [])],
    captions: { ...content.captions },
  };
  for (const [i, p] of added.entries()) {
    if (replaceId && i === 0) {
      const ch = next.chapters.find((c) => c.photoIds.includes(replaceId));
      const at = next.loose.indexOf(replaceId);
      if (ch || at >= 0) {
        if (ch) ch.photoIds[ch.photoIds.indexOf(replaceId)] = p.id;
        else next.loose[at] = p.id;
        delete next.captions[replaceId];
        next.captions[p.id] = p.description;
        continue;
      }
    }
    // New photos join the loose pile; the creator can put one with a moment in the studio.
    next.loose.push(p.id);
    next.captions[p.id] = p.description;
  }
  return next;
}
