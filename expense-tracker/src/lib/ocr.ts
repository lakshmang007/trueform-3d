import { simd } from 'wasm-feature-detect';
import { isNative } from './install';

export type OcrProgress = (status: string, progress: number) => void;

/**
 * Sizes a photo to about 1800 px on its long side, in grey: big photos shrink (much faster), and
 * small ones grow, since the reader misreads small print (0 as 6, say).
 */
async function prepare(image: Blob): Promise<Blob> {
  const bitmap = await createImageBitmap(image);
  const scale = Math.min(4, 1800 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const context = canvas.getContext('2d')!;
  context.imageSmoothingQuality = 'high';
  context.filter = 'grayscale(1)';
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return new Promise((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Could not read the image.'))), 'image/png'));
}

/**
 * Reads the text in a photo, on the device: the engine and English model ship with the app
 * (in ocr/), so no image leaves the phone and no connection is needed.
 */
export async function readText(image: Blob, onProgress?: OcrProgress): Promise<string> {
  const { createWorker } = await import('tesseract.js');
  const base = new URL('./ocr/', document.baseURI).href;
  const core = (await simd()) ? 'tesseract-core-simd-lstm.wasm.js' : 'tesseract-core-lstm.wasm.js';
  const worker = await createWorker('eng', 1, {
    workerPath: `${base}worker.min.js`,
    corePath: `${base}${core}`,
    langPath: base,
    // Android's packaging unzips eng.traineddata.gz inside the APK (and drops the .gz).
    gzip: !isNative,
    workerBlobURL: false,
    logger: (m: { status: string; progress: number }) => onProgress?.(m.status, m.progress),
  });
  try {
    const { data } = await worker.recognize(await prepare(image));
    return data.text;
  } finally {
    await worker.terminate();
  }
}
