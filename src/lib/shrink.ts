"use client";

/**
 * Prepares a photo for upload in the browser: decodes it (including iPhone HEIC where the
 * browser can, as Safari does), turns it upright, scales the long side to at most 2400px and
 * re-encodes it as JPEG. Keeps every upload well under the host's ~4.5 MB request limit.
 */

const MAX_SIDE = 2400;
const TARGET_BYTES = 3.2 * 1024 * 1024;
const PASS_THROUGH = new Set(["image/jpeg", "image/png", "image/webp"]);

export class ShrinkError extends Error {}

export async function shrinkPhoto(file: File): Promise<File> {
  // Small, already-web-ready files go up untouched.
  if (PASS_THROUGH.has(file.type) && file.size <= TARGET_BYTES) return file;

  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    throw new ShrinkError(
      /\.hei[cf]$/i.test(file.name) || /hei[cf]/i.test(file.type)
        ? `${file.name} is an iPhone HEIC photo this browser can't open. Share it as a JPG, or use Safari.`
        : `${file.name} couldn't be read as a photo.`,
    );
  }

  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const w = Math.round(bitmap.width * scale);
  const h = Math.round(bitmap.height * scale);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new ShrinkError(`${file.name} couldn't be prepared.`);
  ctx.drawImage(bitmap, 0, 0, w, h);
  bitmap.close();

  for (const quality of [0.86, 0.78, 0.7]) {
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", quality));
    if (blob && (blob.size <= TARGET_BYTES || quality === 0.7)) {
      const name = file.name.replace(/\.[^.]+$/, "") + ".jpg";
      return new File([blob], name, { type: "image/jpeg", lastModified: file.lastModified });
    }
  }
  throw new ShrinkError(`${file.name} couldn't be prepared.`);
}
