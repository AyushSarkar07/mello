import { getStore } from "@/lib/store";
import { HttpError, jsonError, requireCreator, toStudio } from "@/lib/access";
import { hashPasscode } from "@/lib/ids";

/**
 * { publish: boolean, passcode?: string | null, revealAt?: string | null }
 * passcode: string sets a new one, null removes it, undefined keeps it.
 */
export async function POST(req: Request, ctx: RouteContext<"/api/gifts/[id]/publish">) {
  try {
    const { id } = await ctx.params;
    const gift = await requireCreator(req, id);
    const body = (await req.json().catch(() => null)) as { publish?: boolean; passcode?: string | null; revealAt?: string | null } | null;
    if (!body || typeof body.publish !== "boolean") throw new HttpError(400, "Say whether to publish");
    if (body.publish && !gift.content) throw new HttpError(409, "Create the gift before publishing it.");

    const patch: Parameters<ReturnType<typeof getStore>["updateGift"]>[1] = { published: body.publish };

    if (body.passcode === null) patch.passcodeHash = null;
    else if (typeof body.passcode === "string") {
      const code = body.passcode.trim();
      if (code.length < 4 || code.length > 64) throw new HttpError(400, "Passcodes need 4 to 64 characters.");
      patch.passcodeHash = hashPasscode(code);
      patch.unlockFailures = 0;
      patch.unlockLockedUntil = null;
    }

    if (body.revealAt === null) patch.revealAt = null;
    else if (typeof body.revealAt === "string") {
      const t = new Date(body.revealAt);
      if (Number.isNaN(t.getTime())) throw new HttpError(400, "That reveal time isn't valid.");
      patch.revealAt = t.toISOString();
    }

    const updated = await getStore().updateGift(id, patch);
    return Response.json(toStudio(updated, await getStore().listPhotos(id)));
  } catch (e) {
    return jsonError(e);
  }
}
