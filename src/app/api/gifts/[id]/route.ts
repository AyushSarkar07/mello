import { AnswersSchema, ContentSchema } from "@/lib/schema";
import { getStore } from "@/lib/store";
import { HttpError, jsonError, requireCreator, toStudio } from "@/lib/access";
import { normalizeContent } from "@/lib/ai";
import { saveContent } from "@/lib/gifts";
import { shouldMarkOpened } from "@/lib/retention";

export async function GET(req: Request, ctx: RouteContext<"/api/gifts/[id]">) {
  try {
    const { id } = await ctx.params;
    let gift = await requireCreator(req, id);
    // The creator coming back counts as the gift being opened (it resets the retention clock).
    if (gift.published && shouldMarkOpened(gift.lastOpenedAt)) gift = await getStore().updateGift(id, { lastOpenedAt: new Date().toISOString() });
    const photos = await getStore().listPhotos(id);
    return Response.json(toStudio(gift, photos), { headers: { "cache-control": "no-store" } });
  } catch (e) {
    return jsonError(e);
  }
}

/** Manual edits from the studio: answers (before generation) or content (after). */
export async function PATCH(req: Request, ctx: RouteContext<"/api/gifts/[id]">) {
  try {
    const { id } = await ctx.params;
    let gift = await requireCreator(req, id);
    const body = (await req.json().catch(() => null)) as { answers?: unknown; content?: unknown } | null;
    if (!body) throw new HttpError(400, "Nothing to update");
    const store = getStore();

    if (body.answers !== undefined) {
      const a = AnswersSchema.safeParse(body.answers);
      if (!a.success) throw new HttpError(400, a.error.issues[0]?.message ?? "Invalid answers");
      gift = await store.updateGift(id, {
        answers: a.data,
        recipientName: a.data.recipientName,
        occasion: a.data.occasion,
        relationship: a.data.relationship,
      });
    }

    if (body.content !== undefined) {
      const c = ContentSchema.safeParse(body.content);
      if (!c.success) throw new HttpError(400, `Invalid content: ${c.error.issues[0]?.message}`);
      const photos = await store.listPhotos(id);
      gift = await saveContent(gift, normalizeContent(c.data, photos.map((p) => p.id)), null);
    }

    const photos = await store.listPhotos(id);
    return Response.json(toStudio(gift, photos));
  } catch (e) {
    return jsonError(e);
  }
}

export async function DELETE(req: Request, ctx: RouteContext<"/api/gifts/[id]">) {
  try {
    const { id } = await ctx.params;
    await requireCreator(req, id);
    await getStore().deleteGift(id);
    return Response.json({ deleted: true });
  } catch (e) {
    return jsonError(e);
  }
}
