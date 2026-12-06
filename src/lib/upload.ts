"use client";

/** Sends a file straight to storage (Supabase signed URL, as multipart) or, in development, to our own route. Reports progress. */
export function put(url: string, file: File, form: boolean, token: string, onProgress: (p: number) => void): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url);
    if (url.startsWith("/")) xhr.setRequestHeader("x-edit-token", token);
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(e.loaded / e.total);
    xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error(`Upload failed (${xhr.status})`)));
    xhr.onerror = () => reject(new Error("The connection dropped during the upload."));
    if (form) {
      const fd = new FormData();
      fd.append("cacheControl", "3600");
      fd.append("", file);
      xhr.send(fd);
    } else xhr.send(file);
  });
}
