import "server-only";
import { LocalStore } from "./local";
import { SupabaseStore } from "./supabase";
import type { Store } from "./types";
import { AnswersSchema, ContentSchema, emptyAnswers, type GiftRecord } from "@/lib/schema";

let store: Store | null = null;

/**
 * Gifts saved by earlier versions lack newer fields (design, modules, focus, kept, answer
 * extras). Every read fills them with their defaults, so old links keep opening.
 */
function upgrade(g: GiftRecord | null): GiftRecord | null {
  if (!g) return g;
  const content = g.content ? ContentSchema.safeParse(g.content) : null;
  const answers = AnswersSchema.safeParse({ ...emptyAnswers, ...g.answers });
  return {
    ...g,
    content: content ? (content.success ? content.data : g.content) : null,
    answers: answers.success ? answers.data : { ...emptyAnswers, ...g.answers },
  };
}

function withUpgrades(s: Store): Store {
  return Object.assign(Object.create(Object.getPrototypeOf(s)), s, {
    getGift: async (id: string) => upgrade(await s.getGift(id)),
    getGiftBySlug: async (slug: string) => upgrade(await s.getGiftBySlug(slug)),
    updateGift: async (id: string, patch: Partial<GiftRecord>) => upgrade(await s.updateGift(id, patch))!,
    // Music lives in the same table and bucket as photos; every photo list leaves it out.
    listPhotos: async (giftId: string) => (await s.listPhotos(giftId)).filter((p) => !p.mimeType.startsWith("audio/")),
    listAudio: async (giftId: string) => (await s.listPhotos(giftId)).filter((p) => p.mimeType.startsWith("audio/")),
  }) as Store;
}

export function getStore(): Store {
  if (store) return store;
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (url && key) {
    store = withUpgrades(new SupabaseStore(url, key));
  } else {
    if (process.env.VERCEL) {
      throw new Error("Supabase is not configured. Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.");
    }
    store = withUpgrades(new LocalStore());
  }
  return store;
}

export type { Store };
