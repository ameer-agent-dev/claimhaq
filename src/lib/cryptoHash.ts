export async function hashArrayBufferSha256(
  buffer: ArrayBuffer
): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", buffer);
  const bytes = new Uint8Array(digest);
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export async function hashFileSha256(file: Blob): Promise<string> {
  const buffer = await file.arrayBuffer();
  return hashArrayBufferSha256(buffer);
}

export async function hashTextSha256(text: string): Promise<string> {
  const encoded = new TextEncoder().encode(text);
  return hashArrayBufferSha256(encoded.buffer);
}

export async function compressThumbnail(
  file: File,
  maxBytes = 120_000
): Promise<string> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Failed to decode image for thumbnail"));
      el.src = objectUrl;
    });

    const maxDim = 480;
    const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
    const width = Math.max(1, Math.round(img.width * scale));
    const height = Math.max(1, Math.round(img.height * scale));

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return "";
    ctx.drawImage(img, 0, 0, width, height);

    let quality = 0.72;
    let dataUrl = canvas.toDataURL("image/jpeg", quality);
    while (dataUrl.length > maxBytes && quality > 0.25) {
      quality -= 0.12;
      dataUrl = canvas.toDataURL("image/jpeg", quality);
    }
    return dataUrl.length <= maxBytes ? dataUrl : "";
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
