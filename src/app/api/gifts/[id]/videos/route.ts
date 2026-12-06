import { getStore } from "@/lib/store";
import { HttpError, jsonError, requireCreator } from "@/lib/access";
import { newId } from "@/lib/ids";
import { MAX_PHOTOS_PER_GIFT, MAX_VIDEOS_PER_GIFT, MAX_VIDEO_BYTES, VIDEO_EXT, type VideoMime } from "@/lib/image";

/**
 * Step 1 of a video upload: { type, size } -> a one-time upload URL. Videos are too large to pass
 * through the app (hosts cap requests at a few MB), so the browser sends them straight to storage.
 * Nothing is recorded until step 2 checks the uploaded file.
 */
export async function POST(req: Request, ctx: RouteContext<"/api/gifts/[id]/videos">) {
  try {
    const { id } = await ctx.params;
    await requireCreator(req, id);
    const body = (await req.json().catch(() => null)) as { type?: string; size?: number } | null;
    const type = (body?.type ?? "") as VideoMime;
    if (!(type in VIDEO_EXT)) throw new HttpError(400, "Videos need to be MP4, MOV or WebM.");
    if (!body?.size || body.size > MAX_VIDEO_BYTES) throw new HttpError(400, "Videos can be up to 25 MB (about a minute). Try a shorter clip.");
    const existing = await getStore().listPhotos(id);
    if (existing.length >= MAX_PHOTOS_PER_GIFT) throw new HttpError(400, `A gift can hold up to ${MAX_PHOTOS_PER_GIFT} photos and videos.`);
    if (existing.filter((p) => p.mimeType.startsWith("video/")).length >= MAX_VIDEOS_PER_GIFT) throw new HttpError(400, `A gift can hold up to ${MAX_VIDEOS_PER_GIFT} videos.`);
    const photoId = newId();
    const storagePath = `${id}/${photoId}.${VIDEO_EXT[type]}`;
    const target = await getStore().createUploadTarget(id, photoId, storagePath);
    return Response.json({ photoId, storagePath, ...target });
  } catch (e) {
    return jsonError(e);
  }
}
