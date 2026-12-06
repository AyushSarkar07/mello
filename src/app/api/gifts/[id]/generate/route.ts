import { getStore } from "@/lib/store";
import { jsonError, requireCreator, toStudio } from "@/lib/access";
import { activeProvider, draftContent, generateContent } from "@/lib/ai";
import { saveContent } from "@/lib/gifts";
import { restoreKept } from "@/lib/sections";
import type { GiftContent } from "@/lib/schema";

/** Writing again never throws away what the creator made: kept sections, friends' messages, crops, the chosen look. */
function carryOver(next: GiftContent, prev: GiftContent | null): GiftContent {
  if (!prev) return next;
  return restoreKept(
    { ...next, design: prev.design, theme: prev.theme, focus: prev.focus, modules: { ...next.modules, envelope: prev.modules.envelope, photoReveal: prev.modules.photoReveal, people: prev.modules.people, music: prev.modules.music } },
    prev,
  );
}

// Vercel allows up to 300s; writing plus the line edit usually takes under a minute.
export const maxDuration = 300;

/**
 * Writes the gift. With an AI provider configured this is a real model call.
 * Without one, it arranges the creator's own words and says so (source = "draft").
 * Body: { allowDraft?: boolean } — the draft path only runs if the client asks for it.
 */
export async function POST(req: Request, ctx: RouteContext<"/api/gifts/[id]/generate">) {
  try {
    const { id } = await ctx.params;
    const gift = await requireCreator(req, id);
    const body = (await req.json().catch(() => ({}))) as { allowDraft?: boolean };
    const photos = await getStore().listPhotos(id);

    if (!activeProvider()) {
      if (!body.allowDraft) {
        return Response.json(
          { error: "AI isn't connected yet, so we can't write this for you.", code: "ai_unavailable" },
          { status: 503 },
        );
      }
      const updated = await saveContent(gift, carryOver(draftContent(gift.answers, photos), gift.content), "draft");
      return Response.json(toStudio(updated, photos));
    }

    try {
      const content = carryOver(await generateContent(gift.answers, photos), gift.content);
      const updated = await saveContent(gift, content, "ai");
      return Response.json(toStudio(updated, await getStore().listPhotos(id)));
    } catch (e) {
      console.error("generate failed", e);
      return Response.json(
        { error: "The writer hit a problem and couldn't finish. Your answers and photos are saved — try again.", code: "ai_failed" },
        { status: 502 },
      );
    }
  } catch (e) {
    return jsonError(e);
  }
}
