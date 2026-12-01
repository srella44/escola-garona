/*
 * Carátula de un escenario: el cartel se reduce EN EL NAVEGADOR antes de subirlo (como mucho 1200 px por
 * lado y ~300 KB, en WebP; si el navegador no sabe hacer WebP, JPEG). Así D1 guarda poco y la web del
 * alumnado carga rápido en las tabletas. El servidor vuelve a comprobar el tipo (por los bytes) y el tamaño.
 */

export const LADO_MAX = 1200;
export const OBJETIVO_BYTES = 300_000;
/** Fichero de entrada más grande que se acepta (una foto del móvil). */
export const MAX_ENTRADA = 25_000_000;

export interface ImagenReducida { blob: Blob; ancho: number; alto: number }

function cargar(f: Blob): Promise<HTMLImageElement> {
  return new Promise((ok, ko) => {
    const url = URL.createObjectURL(f);
    const img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); ok(img); };
    img.onerror = () => { URL.revokeObjectURL(url); ko(new Error('Non se pòt léger eth imatge. Utiliza un JPEG, PNG o WebP.')); };
    img.src = url;
  });
}

const aBlob = (c: HTMLCanvasElement, tipo: string, q: number) => new Promise<Blob | null>(ok => c.toBlob(ok, tipo, q));

/** Reduce y comprime la imagen (WebP; JPEG si el navegador no codifica WebP). */
export async function reducirCaratula(f: Blob): Promise<ImagenReducida> {
  if (!f.type.startsWith('image/')) throw new Error('Cau un imatge (JPEG, PNG o WebP).');
  if (f.size > MAX_ENTRADA) throw new Error('Eth imatge ei massa gran (maxim 25 MB).');
  const img = await cargar(f);
  let escala = Math.min(1, LADO_MAX / Math.max(img.naturalWidth, img.naturalHeight));
  let mejor: ImagenReducida | null = null;
  for (let intento = 0; intento < 4; intento++) {
    const ancho = Math.max(1, Math.round(img.naturalWidth * escala));
    const alto = Math.max(1, Math.round(img.naturalHeight * escala));
    const c = document.createElement('canvas');
    c.width = ancho;
    c.height = alto;
    const g = c.getContext('2d');
    if (!g) throw new Error('Eth navegador non pòt redusir eth imatge.');
    // Fondo blanco: un PNG con transparencia no queda negro en JPEG.
    g.fillStyle = '#fff';
    g.fillRect(0, 0, ancho, alto);
    g.imageSmoothingQuality = 'high';
    g.drawImage(img, 0, 0, ancho, alto);
    for (const q of [0.86, 0.78, 0.7, 0.62, 0.54]) {
      let b = await aBlob(c, 'image/webp', q);
      if (!b || b.type !== 'image/webp') b = await aBlob(c, 'image/jpeg', q);
      if (!b) continue;
      mejor = { blob: b, ancho, alto };
      if (b.size <= OBJETIVO_BYTES) return mejor;
    }
    escala *= 0.8;
  }
  if (!mejor || mejor.blob.size > 590_000) throw new Error('Non s’a podut redusir eth imatge pro.');
  return mejor;
}
