import { getStore } from "@/lib/store";
import { HttpError, jsonError, requireCreator } from "@/lib/access";
import { MAX_VIDEO_BYTES } from "@/lib/image";
import type { LocalStore } from "@/lib/store/local";

/** Local development only: stands in for the direct-to-storage upload Supabase provides. */
export async function PUT(req: Request, ctx: RouteContext<"/api/gifts/[id]/videos/[photoId]/raw">) {
  try {
    const { id, photoId } = await ctx.params;
    await requireCreator(req, id);
    const store = getStore();
    if (store.kind !== "local") throw new HttpError(404, "Not found");
    const bytes = Buffer.from(await req.arrayBuffer());
    if (!bytes.length || bytes.length > MAX_VIDEO_BYTES) throw new HttpError(400, "Videos can be up to 25 MB.");
    await (store as unknown as LocalStore).writeUpload(photoId, bytes);
    return Response.json({ ok: true });
  } catch (e) {
    return jsonError(e);
  }
}
