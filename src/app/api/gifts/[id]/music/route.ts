import { getStore } from "@/lib/store";
import { HttpError, jsonError, requireCreator, toStudio } from "@/lib/access";
import { newId } from "@/lib/ids";
import { AUDIO_EXT, MAX_AUDIO_BYTES, type AudioMime } from "@/lib/image";
import { saveContent } from "@/lib/gifts";

const TYPES: Record<string, AudioMime> = {
  "audio/mpeg": "audio/mpeg",
  "audio/mp3": "audio/mpeg",
  "audio/mp4": "audio/mp4",
  "audio/x-m4a": "audio/mp4",
  "audio/m4a": "audio/mp4",
  "audio/aac": "audio/aac",
  "audio/wav": "audio/wav",
  "audio/x-wav": "audio/wav",
  "audio/ogg": "audio/ogg",
};

/** Step 1 of adding music: { type, size } -> a one-time upload URL, like videos. */
export async function POST(req: Request, ctx: RouteContext<"/api/gifts/[id]/music">) {
  try {
    const { id } = await ctx.params;
    await requireCreator(req, id);
    const body = (await req.json().catch(() => null)) as { type?: string; size?: number } | null;
    const type = TYPES[body?.type ?? ""];
    if (!type) throw new HttpError(400, "Music needs to be an MP3, M4A, AAC, WAV or OGG file.");
    if (!body?.size || body.size > MAX_AUDIO_BYTES) throw new HttpError(400, "Songs can be up to 15 MB.");
    const photoId = newId();
    const storagePath = `${id}/${photoId}.${AUDIO_EXT[type]}`;
    const target = await getStore().createUploadTarget(id, photoId, storagePath);
    return Response.json({ photoId, storagePath, ...target });
  } catch (e) {
    return jsonError(e);
  }
}

/** Removes the music, file and all. */
export async function DELETE(req: Request, ctx: RouteContext<"/api/gifts/[id]/music">) {
  try {
    const { id } = await ctx.params;
    let gift = await requireCreator(req, id);
    const store = getStore();
    for (const a of (await store.listAudio?.(id)) ?? []) await store.deletePhoto(a);
    if (gift.content?.modules.music) gift = await saveContent(gift, { ...gift.content, modules: { ...gift.content.modules, music: null } }, null);
    return Response.json(toStudio(gift, await store.listPhotos(id)));
  } catch (e) {
    return jsonError(e);
  }
}
