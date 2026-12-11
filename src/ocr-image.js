export async function loadImage(blob) {
  return createImageBitmap(blob, { imageOrientation: 'from-image' });
}
// Rescale for small print, flatten transparency, rotate, and normalize luminance.
// The original Blob is never changed.
export function prepareImage(source, { angle = 0, enhance = false, target = 2200 } = {}) {
  const scale = Math.min(3, target / Math.max(source.width, source.height));
  const w = Math.max(1, Math.round(source.width * scale));
  const h = Math.max(1, Math.round(source.height * scale));
  const swapped = angle % 180 !== 0;
  const canvas = document.createElement('canvas');
  const border = 16;
  canvas.width = (swapped ? h : w) + border * 2;
  canvas.height = (swapped ? w : h) + border * 2;
  const ctx = canvas.getContext('2d', { willReadFrequently: enhance });
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.save(); ctx.translate(canvas.width / 2, canvas.height / 2); ctx.rotate(angle * Math.PI / 180);
  ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, -w / 2, -h / 2, w, h); ctx.restore();
  if (enhance) {
    const pixels = ctx.getImageData(border, border, canvas.width - 2 * border, canvas.height - 2 * border);
    const values = pixels.data;
    const histogram = new Uint32Array(256);
    for (let i = 0; i < values.length; i += 4) {
      const gray = Math.round(.299 * values[i] + .587 * values[i + 1] + .114 * values[i + 2]);
      values[i] = gray; histogram[gray]++;
    }
    const count = values.length / 4;
    let low = 0, high = 255, accumulated = 0;
    for (let i = 0; i < 256; i++) { accumulated += histogram[i]; if (accumulated >= count * .01) { low = i; break; } }
    accumulated = 0;
    for (let i = 255; i >= 0; i--) { accumulated += histogram[i]; if (accumulated >= count * .02) { high = i; break; } }
    const span = Math.max(60, high - low);
    for (let i = 0; i < values.length; i += 4) {
      const gray = Math.max(0, Math.min(255, (values[i] - low) * 255 / span));
      values[i] = values[i + 1] = values[i + 2] = gray;
    }
    ctx.putImageData(pixels, border, border);
  }
  return canvas;
}
