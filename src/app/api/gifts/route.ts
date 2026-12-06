import { AnswersSchema, type GiftRecord } from "@/lib/schema";
import { getStore } from "@/lib/store";
import { creatorKeyFor, newEditToken, newId, newSlug } from "@/lib/ids";
import { HttpError, jsonError } from "@/lib/access";

const MAX_GIFTS_PER_HOUR = 15;

export async function POST(req: Request) {
  try {
    const body = (await req.json().catch(() => null)) as { answers?: unknown } | null;
    const parsed = AnswersSchema.safeParse(body?.answers);
    if (!parsed.success) throw new HttpError(400, parsed.error.issues[0]?.message ?? "Invalid answers");
    const answers = parsed.data;
    const now = new Date().toISOString();
    // A generous hourly limit per network address keeps storage from being filled by scripts.
    const creatorKey = creatorKeyFor(req);
    const recent = await getStore().countRecentGifts(creatorKey, new Date(Date.now() - 3600_000).toISOString());
    if (recent >= MAX_GIFTS_PER_HOUR) {
      throw new HttpError(429, "You've started a lot of gifts in the last hour. Finish one of those, or try again a little later.");
    }
    const gift: GiftRecord = {
      id: newId(),
      slug: newSlug(),
      editToken: newEditToken(),
      recipientName: answers.recipientName,
      occasion: answers.occasion,
      relationship: answers.relationship,
      answers,
      content: null,
      contentSource: null,
      published: false,
      revealAt: null,
      passcodeHash: null,
      creatorKey,
      createdAt: now,
      updatedAt: now,
    };
    await getStore().createGift(gift);
    return Response.json({ id: gift.id, editToken: gift.editToken, slug: gift.slug }, { status: 201 });
  } catch (e) {
    return jsonError(e);
  }
}
