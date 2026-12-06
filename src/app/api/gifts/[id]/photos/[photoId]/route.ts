import { getStore } from "@/lib/store";
import { HttpError, jsonError, requireCreator, toStudio } from "@/lib/access";
import { saveContent, withoutPhoto } from "@/lib/gifts";

export async function DELETE(req: Request, ctx: RouteContext<"/api/gifts/[id]/photos/[photoId]">) {
  try {
    const { id, photoId } = await ctx.params;
    let gift = await requireCreator(req, id);
    const store = getStore();
    const photo = await store.getPhoto(photoId);
    if (!photo || photo.giftId !== id) throw new HttpError(404, "Photo not found");
    await store.deletePhoto(photo);
    if (gift.content) gift = await saveContent(gift, withoutPhoto(gift.content, photoId), null);
    return Response.json(toStudio(gift, await store.listPhotos(id)));
  } catch (e) {
    return jsonError(e);
  }
}
