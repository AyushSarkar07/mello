/**
 * Upload validation. We trust the file's bytes, not its name or the browser's
 * declared type, and read width/height so layouts can respect orientation.
 */

export const MAX_PHOTO_BYTES = 10 * 1024 * 1024; // 10 MB
export const MAX_PHOTOS_PER_GIFT = 30;
export const MAX_VIDEO_BYTES = 25 * 1024 * 1024; // about a minute at phone quality; storage enforces it too
export const MAX_VIDEOS_PER_GIFT = 6;

export const MAX_AUDIO_BYTES = 15 * 1024 * 1024;
export type AudioMime = "audio/mpeg" | "audio/mp4" | "audio/wav" | "audio/ogg" | "audio/aac";
export const AUDIO_EXT: Record<AudioMime, string> = { "audio/mpeg": "mp3", "audio/mp4": "m4a", "audio/wav": "wav", "audio/ogg": "ogg", "audio/aac": "aac" };

/** What an audio file really is, from its first bytes. */
export function sniffAudio(buf: Buffer): AudioMime | null {
  if (buf.length < 12) return null;
  if (buf.toString("ascii", 0, 3) === "ID3") return "audio/mpeg";
  if (buf[0] === 0xff && (buf[1] & 0xf6) === 0xf0) return "audio/aac"; // ADTS
  if (buf[0] === 0xff && (buf[1] & 0xe0) === 0xe0) return "audio/mpeg"; // MPEG frame sync
  if (buf.toString("ascii", 4, 8) === "ftyp") return "audio/mp4"; // M4A (checked for a music upload only)
  if (buf.toString("ascii", 0, 4) === "RIFF" && buf.toString("ascii", 8, 12) === "WAVE") return "audio/wav";
  if (buf.toString("ascii", 0, 4) === "OggS") return "audio/ogg";
  return null;
}

export type VideoMime = "video/mp4" | "video/quicktime" | "video/webm";
export const VIDEO_EXT: Record<VideoMime, string> = { "video/mp4": "mp4", "video/quicktime": "mov", "video/webm": "webm" };

/** What a video file really is, from its first bytes (MP4/MOV "ftyp" box, WebM EBML header). */
export function sniffVideo(buf: Buffer): VideoMime | null {
  if (buf.length < 12) return null;
  if (buf.toString("ascii", 4, 8) === "ftyp") return buf.toString("ascii", 8, 10) === "qt" ? "video/quicktime" : "video/mp4";
  if (buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3) return "video/webm";
  return null;
}

export type ImageInfo = { mime: "image/jpeg" | "image/png" | "image/webp"; width: number | null; height: number | null };

export function sniffImage(buf: Buffer): ImageInfo | null {
  if (buf.length < 16) return null;

  // PNG
  if (buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    const width = buf.length >= 24 ? buf.readUInt32BE(16) : null;
    const height = buf.length >= 24 ? buf.readUInt32BE(20) : null;
    return { mime: "image/png", width, height };
  }

  // JPEG
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return { mime: "image/jpeg", ...jpegSize(buf) };
  }

  // WebP
  if (buf.toString("ascii", 0, 4) === "RIFF" && buf.toString("ascii", 8, 12) === "WEBP") {
    return { mime: "image/webp", ...webpSize(buf) };
  }

  return null;
}

function jpegSize(buf: Buffer): { width: number | null; height: number | null } {
  let i = 2;
  while (i + 9 < buf.length) {
    if (buf[i] !== 0xff) { i++; continue; }
    const marker = buf[i + 1];
    if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) { i += 2; continue; }
    const len = buf.readUInt16BE(i + 2);
    const isSOF = marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc;
    if (isSOF) {
      const height = buf.readUInt16BE(i + 5);
      const width = buf.readUInt16BE(i + 7);
      const orientation = jpegOrientation(buf);
      // EXIF orientations 5–8 rotate the image by 90°: swap so layout matches what browsers show.
      return orientation >= 5 ? { width: height, height: width } : { width, height };
    }
    i += 2 + len;
  }
  return { width: null, height: null };
}

function jpegOrientation(buf: Buffer): number {
  // Look for APP1 Exif and the Orientation tag (0x0112). Best effort.
  const idx = buf.indexOf(Buffer.from("Exif\0\0", "binary"));
  if (idx < 0 || idx > 65536) return 1;
  const tiff = idx + 6;
  if (tiff + 8 > buf.length) return 1;
  const little = buf.toString("ascii", tiff, tiff + 2) === "II";
  const r16 = (o: number) => (little ? buf.readUInt16LE(o) : buf.readUInt16BE(o));
  const r32 = (o: number) => (little ? buf.readUInt32LE(o) : buf.readUInt32BE(o));
  const ifd = tiff + r32(tiff + 4);
  if (ifd + 2 > buf.length) return 1;
  const count = r16(ifd);
  for (let n = 0; n < count; n++) {
    const entry = ifd + 2 + n * 12;
    if (entry + 12 > buf.length) break;
    if (r16(entry) === 0x0112) return r16(entry + 8);
  }
  return 1;
}

function webpSize(buf: Buffer): { width: number | null; height: number | null } {
  const chunk = buf.toString("ascii", 12, 16);
  try {
    if (chunk === "VP8X") {
      return { width: 1 + buf.readUIntLE(24, 3), height: 1 + buf.readUIntLE(27, 3) };
    }
    if (chunk === "VP8 ") {
      return { width: buf.readUInt16LE(26) & 0x3fff, height: buf.readUInt16LE(28) & 0x3fff };
    }
    if (chunk === "VP8L") {
      const b = buf.readUInt32LE(21);
      return { width: (b & 0x3fff) + 1, height: ((b >> 14) & 0x3fff) + 1 };
    }
  } catch {
    /* fall through */
  }
  return { width: null, height: null };
}
