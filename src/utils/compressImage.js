function loadImageElement(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = (err) => {
      URL.revokeObjectURL(url);
      reject(err);
    };
    img.src = url;
  });
}

async function renderScaledJpeg(source, srcWidth, srcHeight, maxDim, quality) {
  let width = srcWidth;
  let height = srcHeight;
  if (width > maxDim || height > maxDim) {
    const scale = Math.min(maxDim / width, maxDim / height);
    width = Math.max(1, Math.round(width * scale));
    height = Math.max(1, Math.round(height * scale));
  }
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.drawImage(source, 0, 0, width, height);
  return new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));
}

/**
 * Compresses large images client-side so phone photos upload fast and fit
 * comfortably within serverless request limits while keeping text crisp.
 */
export async function compressImageIfNeeded(file) {
  if (!file || !file.type || !file.type.startsWith('image/')) {
    return file;
  }
  if (
    file.size < 300 * 1024 ||
    file.type === 'image/svg+xml' ||
    file.type === 'image/gif'
  ) {
    return file;
  }

  let bitmap = null;
  try {
    let source;
    let srcW;
    let srcH;

    if (typeof createImageBitmap === 'function') {
      try {
        bitmap = await createImageBitmap(file);
        source = bitmap;
        srcW = bitmap.width;
        srcH = bitmap.height;
      } catch {
        const img = await loadImageElement(file);
        source = img;
        srcW = img.naturalWidth || img.width;
        srcH = img.naturalHeight || img.height;
      }
    } else {
      const img = await loadImageElement(file);
      source = img;
      srcW = img.naturalWidth || img.width;
      srcH = img.naturalHeight || img.height;
    }

    let blob = await renderScaledJpeg(source, srcW, srcH, 1800, 0.82);
    // Second pass if image is still above 3.2 MB
    if (blob && blob.size > 3.2 * 1024 * 1024) {
      blob = await renderScaledJpeg(source, srcW, srcH, 1280, 0.68);
    }

    if (!blob || blob.size >= file.size) {
      return file;
    }

    const baseName = file.name.replace(/\.[^/.]+$/, '') || 'image';
    return new File([blob], `${baseName}.jpg`, {
      type: 'image/jpeg',
      lastModified: file.lastModified,
    });
  } catch {
    return file;
  } finally {
    if (bitmap && typeof bitmap.close === 'function') {
      bitmap.close();
    }
  }
}
