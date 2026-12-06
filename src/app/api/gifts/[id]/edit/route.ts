import { getStore } from "@/lib/store";
import { HttpError, jsonError, requireCreator, toStudio } from "@/lib/access";
import { activeProvider, editContent } from "@/lib/ai";
import { saveContent } from "@/lib/gifts";

// Vercel allows up to 300s; writing plus the line edit usually takes under a minute.
export const maxDuration = 300;

/** Plain-language edit: { instruction: string, section?: string } */
export async function POST(req: Request, ctx: RouteContext<"/api/gifts/[id]/edit">) {
  try {
    const { id } = await ctx.params;
    const gift = await requireCreator(req, id);
    if (!gift.content) throw new HttpError(409, "Create the gift before editing it.");
    const body = (await req.json().catch(() => null)) as { instruction?: string; section?: string } | null;
    const instruction = body?.instruction?.trim().slice(0, 600);
    if (!instruction) throw new HttpError(400, "Tell us what to change.");
    if (!activeProvider()) {
      return Response.json(
        { error: "Plain-language editing needs AI, which isn't connected. You can still edit any text directly.", code: "ai_unavailable" },
        { status: 503 },
      );
    }

    const photos = await getStore().listPhotos(id);
    try {
      const content = await editContent({
        answers: gift.answers,
        photos,
        content: gift.content,
        instruction,
        section: body?.section && /^(cover|letter|story|notes|captions|promise|closing|hidden|surprise|chapter:[a-z0-9-]{1,40}|caption:[0-9a-f-]{36})$/.test(body.section) ? body.section : null,
      });
      const updated = await saveContent(gift, content, "ai");
      return Response.json(toStudio(updated, photos));
    } catch (e) {
      console.error("edit failed", e);
      return Response.json({ error: "That change didn't go through. Nothing was lost — try wording it differently.", code: "ai_failed" }, { status: 502 });
    }
  } catch (e) {
    return jsonError(e);
  }
}
