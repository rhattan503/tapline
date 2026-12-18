// Photo shrinking in the browser. Guarantee: the picture that comes out is a JPEG data URL, as sharp as fits about 150 KB
// (no longer than 1280 px on its long side, never over the shared size limit), with no camera data left in it, or a
// plain-words error. Copyright (c) Brass & Ember.
import { compressToTarget, fitWithin } from '../domain/photo';

export async function shrinkPhoto(file: Blob): Promise<string> {
  if (!file.type.startsWith('image/')) throw new Error('That file is not a picture. Pick a photo.');
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    throw new Error("That picture couldn't be opened. Try another photo.");
  }
  let canvas: HTMLCanvasElement | undefined;
  try {
    canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error("This phone couldn't shrink the photo. Try again.");
    ctx.imageSmoothingQuality = 'high';
    let edge = 0;
    return await compressToTarget((long, quality) => {
      if (long !== edge) { // draw again only when the size changes; quality changes reuse the drawing
        const { w, h } = fitWithin(bitmap.width, bitmap.height, long);
        canvas!.width = w; canvas!.height = h; // resizing clears the canvas, so draw straight after
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(bitmap, 0, 0, w, h);
        edge = long;
      }
      return canvas!.toDataURL('image/jpeg', quality);
    });
  } finally {
    bitmap.close();
    if (canvas) { canvas.width = 0; canvas.height = 0; } // WebKit counts every canvas until it is collected; a batch of photos would hit its cap
  }
}
