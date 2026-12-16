// Photos are shrunk in the browser before they are sent: the model reads up to
// about 1,600 pixels on the long side anyway, and a phone photo is often far
// bigger than the 3.75 MB the server takes. Nothing here keeps the photo.

const LONG_EDGE = 1600;
const MAX_BYTES = 3.5 * 1024 * 1024; // under the server's 3.75 MB
export const PHOTO_ACCEPT = 'image/*';
// Photo input stays off until the real-photo test passes. The server has its
// own switch (CHECK_PHOTO_ENABLED); both must be on.
export const PHOTO_ENABLED = process.env.NEXT_PUBLIC_CHECK_PHOTO === 'true';

async function decode(file: Blob): Promise<{ source: CanvasImageSource; width: number; height: number; done: () => void }> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
      return { source: bitmap, width: bitmap.width, height: bitmap.height, done: () => bitmap.close() };
    } catch { /* fall through to <img> */ }
  }
  const url = URL.createObjectURL(file);
  const img = new Image();
  try {
    await new Promise<void>((resolve, reject) => { img.onload = () => resolve(); img.onerror = () => reject(new Error('not an image')); img.src = url; });
  } catch (e) {
    URL.revokeObjectURL(url);
    throw e;
  }
  return { source: img, width: img.naturalWidth, height: img.naturalHeight, done: () => URL.revokeObjectURL(url) };
}

const toJpeg = (canvas: HTMLCanvasElement, quality: number) =>
  new Promise<Blob>((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('could not encode'))), 'image/jpeg', quality));

// -> a JPEG small enough to send. Throws when the browser can't open the file
// as an image (a PDF, or HEIC outside Safari).
export async function shrinkPhoto(file: Blob): Promise<Blob> {
  const image = await decode(file);
  try {
    for (const [edge, quality] of [[LONG_EDGE, 0.85], [1200, 0.75]] as const) {
      const scale = Math.min(1, edge / Math.max(image.width, image.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(image.width * scale));
      canvas.height = Math.max(1, Math.round(image.height * scale));
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('no canvas');
      ctx.fillStyle = '#fff'; // transparent PNGs read as dark on black otherwise
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(image.source, 0, 0, canvas.width, canvas.height);
      const blob = await toJpeg(canvas, quality);
      if (blob.size <= MAX_BYTES) return blob;
    }
    throw new Error('too large');
  } finally {
    image.done();
  }
}

// The first image in a paste or a drop, if there is one.
export function imageFrom(items: DataTransferItemList | null | undefined, files?: FileList | null): File | null {
  for (const item of Array.from(items || [])) {
    if (item.kind === 'file' && item.type.startsWith('image/')) return item.getAsFile();
  }
  for (const f of Array.from(files || [])) if (f.type.startsWith('image/')) return f;
  return null;
}
