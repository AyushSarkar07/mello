import { getStore } from "@/lib/store";
import { HttpError, jsonError, requireCreator, toStudio } from "@/lib/access";
import { sniffAudio } from "@/lib/image";
import { saveContent } from "@/lib/gifts";
import type { PhotoRecord } from "@/lib/schema";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/**
 * Step 2 of adding music: checks the uploaded file really is audio, replaces any earlier song,
 * and turns the music on. JSON: { storagePath, title }
 */
export async function POST(req: Request, ctx: RouteContext<"/api/gifts/[id]/music/[photoId]">) {
  try {
    const { id, photoId } = await ctx.params;
    let gift = await requireCreator(req, id);
    if (!UUID.test(photoId)) throw new HttpError(400, "Invalid file");
    if (!gift.content) throw new HttpError(409, "Write the gift before adding music.");
    const body = (await req.json().catch(() => null)) as { storagePath?: string; title?: string } | null;
    const storagePath = body?.storagePath ?? "";
    if (!new RegExp(`^${id}/${photoId}\\.(mp3|m4a|aac|wav|ogg)$`).test(storagePath)) throw new HttpError(400, "That upload doesn't belong to this gift.");
    const store = getStore();
    const head = await store.readHead(storagePath, photoId, 64);
    const mime = head ? sniffAudio(head) : null;
    if (!mime) {
      await store.discardUpload(storagePath, photoId).catch(() => {});
      throw new HttpError(400, head ? "That file isn't music Mello can play." : "The upload didn't arrive. Try again.");
    }
    for (const old of (await store.listAudio?.(id)) ?? []) await store.deletePhoto(old);
    const title = String(body?.title ?? "").trim().slice(0, 120);
    const record: PhotoRecord = {
      id: photoId,
      giftId: id,
      storagePath,
      originalName: title || "music",
      mimeType: mime,
      description: "",
      displayOrder: 10_000,
      aiCaption: "",
      width: null,
      height: null,
      createdAt: new Date().toISOString(),
    };
    await store.addPhotoRecord(record);
    gift = await saveContent(gift, { ...gift.content, modules: { ...gift.content.modules, music: { photoId, title } } }, null);
    return Response.json(toStudio(gift, await store.listPhotos(id)));
  } catch (e) {
    return jsonError(e);
  }
}
