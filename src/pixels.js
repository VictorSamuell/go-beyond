async function read(bitmapSource, size, square = false) {
  const bitmap = await createImageBitmap(bitmapSource);
  const scale = Math.min(1, size / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = square ? size : Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = square ? size : Math.max(1, Math.round(bitmap.height * scale));
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return ctx.getImageData(0, 0, canvas.width, canvas.height);
}

export async function qrText(file) {
  try {
    const { default: decode } = await import('jsqr');
    const { data, width, height } = await read(file, 1500);
    const value = decode(data, width, height)?.data || '';
    return value.length <= 2048 ? value : '';
  } catch { return ''; }
}

// Keep query images in memory. Compare coarse layout, palette and local edges.
async function fingerprint(file) {
  const { data } = await read(file, 16, true);
  const v = [];
  for (let i = 0; i < data.length; i += 4) {
    for (let j = 0; j < 3; j++) {
      const value = data[i+j];
      v.push(value, i%64 ? value-data[i+j-4] : 0, i>=64 ? value-data[i+j-64] : 0);
    }
  }
  return Int16Array.from(v);
}

const samples = new WeakMap();
export async function similarities(file, items, progress) {
  const query = await fingerprint(file);
  const scores = new Map();
  let n = 0;
  for (const item of items) {
    try {
      let sample=samples.get(item);
      if (!sample) {
        const image=item.blob || await (await fetch(item.thumbnail)).blob();
        sample=await fingerprint(image);
        samples.set(item,sample);
      }
      let distance = 0;
      for (let i=0; i<sample.length; i++) distance += (sample[i]-query[i]) ** 2;
      scores.set(item.id, distance);
    } catch { /* Keep the rest of the results if this image cannot be decoded. */ }
    if (++n % 10 === 0) progress(n);
  }
  return scores;
}
