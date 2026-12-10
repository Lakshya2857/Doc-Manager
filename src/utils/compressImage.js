/**
 * Compresses large images (JPG/PNG/WebP) client-side before upload so phone photos
 * upload rapidly and stay well below serverless payload limits while keeping text crisp.
 */
export async function compressImageIfNeeded(file) {
  if (!file || !file.type || !file.type.startsWith('image/')) {
    return file;
  }
  // Skip tiny images (< 300 KB) or SVGs/GIFs
  if (
    file.size < 300 * 1024 ||
    file.type === 'image/svg+xml' ||
    file.type === 'image/gif'
  ) {
    return file;
  }

  try {
    const bitmap = await createImageBitmap(file);
    const maxDim = 1800;
    let { width, height } = bitmap;

    if (width > maxDim || height > maxDim) {
      const scale = Math.min(maxDim / width, maxDim / height);
      width = Math.round(width * scale);
      height = Math.round(height * scale);
    }

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      bitmap.close();
      return file;
    }
    ctx.drawImage(bitmap, 0, 0, width, height);
    bitmap.close();

    const targetType = 'image/jpeg';
    const blob = await new Promise((resolve) =>
      canvas.toBlob(resolve, targetType, 0.82)
    );

    if (!blob || blob.size >= file.size) {
      return file;
    }

    const baseName = file.name.replace(/\.[^/.]+$/, '') || 'image';
    return new File([blob], `${baseName}.jpg`, {
      type: targetType,
      lastModified: file.lastModified,
    });
  } catch {
    return file;
  }
}
