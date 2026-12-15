import { avatarLimit } from './settings';

export async function compressAvatar(file: File) {
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type))
    throw new Error('请选择 PNG、JPEG 或 WebP 图片');
  const image = new Image();
  const url = URL.createObjectURL(file);
  try {
    image.src = url;
    await image.decode().catch(() => {
      throw new Error('无法读取这张图片，请换一张');
    });
    const side = Math.min(image.naturalWidth, image.naturalHeight);
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('浏览器无法处理图片');
    const encode = (type: string, quality: number) =>
      new Promise<Blob | null>((done) => canvas.toBlob(done, type, quality));
    let webp = true;
    for (const size of [512, 384, 256]) {
      canvas.width = canvas.height = size;
      const draw = () => {
        if (!webp) {
          ctx.fillStyle = '#fff';
          ctx.fillRect(0, 0, size, size);
        }
        ctx.drawImage(
          image,
          (image.naturalWidth - side) / 2,
          (image.naturalHeight - side) / 2,
          side,
          side,
          0,
          0,
          size,
          size
        );
      };
      draw();
      for (const quality of [0.9, 0.8, 0.7, 0.6, 0.5]) {
        let blob = await encode(webp ? 'image/webp' : 'image/jpeg', quality);
        if (webp && blob?.type !== 'image/webp') {
          webp = false;
          draw();
          blob = await encode('image/jpeg', quality);
        }
        if (blob?.size && blob.size <= avatarLimit && blob.type === (webp ? 'image/webp' : 'image/jpeg'))
          return blob;
      }
    }
    throw new Error('压缩后仍超过 64 KiB，请换一张图片');
  } finally {
    URL.revokeObjectURL(url);
  }
}
