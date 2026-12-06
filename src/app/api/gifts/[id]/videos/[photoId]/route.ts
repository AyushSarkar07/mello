import { getStore } from "@/lib/store";
import { HttpError, jsonError, requireCreator, toStudio } from "@/lib/access";
import { sniffImage, sniffVideo } from "@/lib/image";
import { saveContent, withNewPhotos } from "@/lib/gifts";
import type { PhotoRecord } from "@/lib/schema";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const num = (v: FormDataEntryValue | null) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) && n > 0 && n < 20000 ? n : null;
};

/**
 * Step 2 of a video upload: checks the uploaded file really is a video, records it, keeps the
 * poster frame the browser captured, and places it in the story.
 * Multipart: storagePath, width, height, description?, poster? (JPEG)
 */
export async function POST(req: Request, ctx: RouteContext<"/api/gifts/[id]/videos/[photoId]">) {
  try {
    const { id, photoId } = await ctx.params;
    let gift = await requireCreator(req, id);
    if (!UUID.test(photoId)) throw new HttpError(400, "Invalid video");
    const store = getStore();
    const form = await req.formData().catch(() => {
      throw new HttpError(400, "Expected form data");
    });
    const storagePath = String(form.get("storagePath") ?? "");
    if (!new RegExp(`^${id}/${photoId}\\.(mp4|mov|webm)$`).test(storagePath)) throw new HttpError(400, "That upload doesn't belong to this gift.");
    if (await store.getPhoto(photoId)) throw new HttpError(409, "Already added");

    const head = await store.readHead(storagePath, photoId, 64);
    const mime = head ? sniffVideo(head) : null;
    if (!mime) {
      await store.discardUpload(storagePath, photoId).catch(() => {});
      throw new HttpError(400, head ? "That file isn't a video Mello can play." : "The upload didn't arrive. Try again.");
    }
    const existing = await store.listPhotos(id);
    const photo: PhotoRecord = {
      id: photoId,
      giftId: id,
      storagePath,
      originalName: String(form.get("name") ?? "video").slice(0, 200),
      mimeType: mime,
      description: String(form.get("description") ?? "").slice(0, 400),
      displayOrder: existing.reduce((m, p) => Math.max(m, p.displayOrder), -1) + 1,
      aiCaption: "",
      width: num(form.get("width")),
      height: num(form.get("height")),
      createdAt: new Date().toISOString(),
    };
    await store.addPhotoRecord(photo);

    const poster = form.get("poster");
    if (poster instanceof File && poster.size > 0 && poster.size < 4 * 1024 * 1024) {
      const bytes = Buffer.from(await poster.arrayBuffer());
      if (sniffImage(bytes)?.mime === "image/jpeg") await store.putPoster(photo, bytes);
    }

    if (gift.content) gift = await saveContent(gift, withNewPhotos(gift.content, [photo]), null);
    return Response.json({ gift: toStudio(gift, await store.listPhotos(id)) });
  } catch (e) {
    return jsonError(e);
  }
}
