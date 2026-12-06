import { getStore } from "@/lib/store";
import { HttpError, jsonError, requireCreator, toStudio } from "@/lib/access";
import { newId } from "@/lib/ids";
import { MAX_PHOTO_BYTES, MAX_PHOTOS_PER_GIFT, sniffImage } from "@/lib/image";
import { saveContent, withNewPhotos, withoutPhoto } from "@/lib/gifts";
import type { PhotoRecord } from "@/lib/schema";

const EXT = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" } as const;

/** Upload one or more photos (multipart field "photos"). Optional "replaceId" swaps one photo in place. */
export async function POST(req: Request, ctx: RouteContext<"/api/gifts/[id]/photos">) {
  try {
    const { id } = await ctx.params;
    let gift = await requireCreator(req, id);
    const store = getStore();
    const form = await req.formData().catch(() => {
      throw new HttpError(400, "Expected a file upload");
    });
    const files = form.getAll("photos").filter((f): f is File => f instanceof File && f.size > 0);
    const replaceId = (form.get("replaceId") as string | null) || null;
    if (!files.length) throw new HttpError(400, "No photos received");

    const existing = await store.listPhotos(id);
    const replacing = replaceId ? existing.find((p) => p.id === replaceId) : undefined;
    if (replaceId && !replacing) throw new HttpError(404, "Photo to replace not found");
    if (existing.length - (replacing ? 1 : 0) + files.length > MAX_PHOTOS_PER_GIFT) {
      throw new HttpError(400, `A gift can hold up to ${MAX_PHOTOS_PER_GIFT} photos.`);
    }

    const added: PhotoRecord[] = [];
    const rejected: { name: string; reason: string }[] = [];
    let order = existing.reduce((m, p) => Math.max(m, p.displayOrder), -1) + 1;

    for (const file of files) {
      if (file.size > MAX_PHOTO_BYTES) {
        rejected.push({ name: file.name, reason: "is larger than 10 MB" });
        continue;
      }
      const bytes = Buffer.from(await file.arrayBuffer());
      const info = sniffImage(bytes);
      if (!info) {
        rejected.push({ name: file.name, reason: "isn't a JPG, PNG or WebP image" });
        continue;
      }
      const photoId = newId();
      const photo: PhotoRecord = {
        id: photoId,
        giftId: id,
        storagePath: `${id}/${photoId}.${EXT[info.mime]}`,
        originalName: file.name.slice(0, 200),
        mimeType: info.mime,
        description: replacing && added.length === 0 ? replacing.description : "",
        displayOrder: replacing && added.length === 0 ? replacing.displayOrder : order++,
        aiCaption: "",
        width: info.width,
        height: info.height,
        createdAt: new Date().toISOString(),
      };
      await store.addPhoto(photo, bytes);
      added.push(photo);
    }

    if (gift.content && added.length) {
      let content = withNewPhotos(gift.content, added, replacing?.id);
      if (replacing) content = withoutPhoto(content, replacing.id);
      gift = await saveContent(gift, content, null);
    }
    if (replacing && added.length) await store.deletePhoto(replacing);

    const photos = await store.listPhotos(id);
    return Response.json({ gift: toStudio(gift, photos), added: added.map((p) => p.id), rejected });
  } catch (e) {
    return jsonError(e);
  }
}

/** Reorder photos and/or update their descriptions. */
export async function PATCH(req: Request, ctx: RouteContext<"/api/gifts/[id]/photos">) {
  try {
    const { id } = await ctx.params;
    const gift = await requireCreator(req, id);
    const store = getStore();
    const body = (await req.json().catch(() => null)) as { order?: string[]; descriptions?: Record<string, string> } | null;
    if (!body) throw new HttpError(400, "Nothing to update");
    const photos = await store.listPhotos(id);
    const known = new Map(photos.map((p) => [p.id, p]));

    if (body.order) {
      const ids = body.order.filter((pid) => known.has(pid));
      await Promise.all(ids.map((pid, i) => (known.get(pid)!.displayOrder !== i ? store.updatePhoto(pid, { displayOrder: i }) : null)));
    }
    if (body.descriptions) {
      await Promise.all(
        Object.entries(body.descriptions)
          .filter(([pid]) => known.has(pid))
          .map(([pid, d]) => store.updatePhoto(pid, { description: String(d).slice(0, 400) })),
      );
    }
    return Response.json(toStudio(gift, await store.listPhotos(id)));
  } catch (e) {
    return jsonError(e);
  }
}
