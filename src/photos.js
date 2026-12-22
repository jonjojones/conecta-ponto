// Photos are shrunk on the phone before upload: smaller files for slow connections, and
// re-encoding drops the camera's metadata (including where the photo was taken).

export const MAX_PHOTOS = 3;
const MAX_INPUT_BYTES = 25 * 1024 * 1024;

export function photoProblem(file) {
  if (!file || !/^image\//.test(file.type)) return 'Escolha uma foto (JPG, PNG ou do celular).';
  if (file.size > MAX_INPUT_BYTES) return 'Esta foto é grande demais. Tente outra.';
  return '';
}

// Long side at most `maxSide` pixels, as JPEG. Returns { blob, url } where url previews it.
export async function shrinkPhoto(file, { maxSide = 1280, quality = 0.78 } = {}) {
  const bitmap = await loadBitmap(file);
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const width = Math.round(bitmap.width * scale);
  const height = Math.round(bitmap.height * scale);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  context.fillStyle = '#fff';
  context.fillRect(0, 0, width, height);
  context.drawImage(bitmap, 0, 0, width, height);
  bitmap.close?.();
  let blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', quality));
  // The bucket accepts up to 1 MB; very detailed photos get a second, stronger pass.
  if (blob && blob.size > 950 * 1024) blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.6));
  if (!blob) throw new Error('Could not encode photo');
  return { blob, url: URL.createObjectURL(blob) };
}

async function loadBitmap(file) {
  if ('createImageBitmap' in window) {
    try { return await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch { /* fall through */ }
  }
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    return image;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}
