import type { PSM, Worker } from 'tesseract.js';
import { ImportError } from './importedRecords';

/**
 * Reads the words in screenshots with Tesseract, on this device. A picture is never sent or saved.
 * The reader is about 7 MB, so it is downloaded the first time it is used, not with the app.
 */
export interface PictureText {
  picture: HTMLCanvasElement;
  lines: TextLine[];
}

export interface TextLine {
  text: string;
  /** Where the line is in the picture, in pixels. */
  top: number;
  bottom: number;
}

export interface PictureReader {
  /** Null if the file couldn't be opened or read as a picture. */
  read(file: Blob): Promise<PictureText | null>;
  close(): void;
}

/** A screenshot is about this tall. A bigger picture is slower to read and no clearer. */
const LONGEST_SIDE = 2800;
/** For getting the reader started, and then for each picture. */
const TIME_LIMIT = 60_000;
/** Tesseract's name for "one block of text", which keeps each label on the same line as its value. */
const ONE_BLOCK = '6' as PSM.SINGLE_BLOCK;

const STARTS: readonly (readonly number[])[] = [[0x89, 0x50, 0x4e, 0x47], [0xff, 0xd8, 0xff], [0x52, 0x49, 0x46, 0x46]];

/** PNG, JPEG and WebP by their first bytes, and an iPhone's own HEIC by its name for itself. */
export function isPicture(bytes: Uint8Array): boolean {
  return STARTS.some((start) => start.every((byte, index) => bytes[index] === byte)) || new TextDecoder('latin1').decode(bytes.subarray(4, 11)) === 'ftyphei';
}

/** One reader does the whole load, because starting it takes longer than reading. Close it, because it holds a lot of memory. */
export async function openPictureReader(): Promise<PictureReader> {
  const paths = await download();
  const { createWorker, OEM } = await import('tesseract.js');
  let fail: (reason: unknown) => void = () => undefined;
  // Tesseract reports some failures only through `errorHandler`, and its own promise then never settles.
  const failure = new Promise<never>((_, reject) => {
    fail = reject;
  });
  // Nobody may be waiting when it fails.
  failure.catch(() => undefined);

  const starting = createWorker('eng', OEM.LSTM_ONLY, {
    workerPath: paths.worker,
    corePath: paths.core,
    langPath: paths.language.slice(0, paths.language.lastIndexOf('/')),
    // By default it would run from a blob address, which the security policy refuses, and keep
    // its files in a database shared with the other apps at this web address.
    workerBlobURL: false,
    cacheMethod: 'none',
    errorHandler: fail,
  });
  const close = () => void starting.then((worker) => worker.terminate(), () => undefined);

  let worker: Worker;
  try {
    worker = await inTime(Promise.race([starting, failure]));
    await worker.setParameters({ tessedit_pageseg_mode: ONE_BLOCK });
  } catch {
    close();
    throw new ImportError('The part of the app that reads screenshots couldn’t start. Close the app, open it and try again.');
  }

  return {
    close,
    async read(file) {
      const picture = await openPicture(file);
      if (!picture) return null;
      try {
        return { picture, lines: await inTime(Promise.race([findLines(worker, picture), failure])) };
      } catch {
        return null;
      }
    },
  };
}

/** Gets the reader's files, which the service worker then keeps for use offline. */
async function download(): Promise<{ worker: string; core: string; language: string }> {
  try {
    const [{ default: worker }, { default: core }, { default: language }] = await Promise.all([
      import('tesseract.js/dist/worker.min.js?url'),
      import('tesseract.js-core/tesseract-core-simd-lstm.wasm.js?url'),
      import('@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz?url'),
    ]);
    await Promise.all([worker, core, language].map(async (path) => {
      const response = await fetch(path);
      if (!response.ok) throw new Error(`Status ${response.status}`);
      await response.arrayBuffer();
    }));
    return { worker, core, language };
  } catch {
    throw new ImportError('The part of the app that reads screenshots isn’t on this device yet. Go online and try again. After that it works offline.');
  }
}

async function openPicture(file: Blob): Promise<HTMLCanvasElement | null> {
  let image: ImageBitmap;
  try {
    image = await createImageBitmap(file);
  } catch {
    return null;
  }
  const scale = Math.min(1, LONGEST_SIDE / Math.max(image.width, image.height));
  const picture = document.createElement('canvas');
  picture.width = Math.round(image.width * scale);
  picture.height = Math.round(image.height * scale);
  picture.getContext('2d')?.drawImage(image, 0, 0, picture.width, picture.height);
  image.close();
  return picture;
}

async function findLines(worker: Worker, picture: HTMLCanvasElement): Promise<TextLine[]> {
  const { data } = await worker.recognize(picture, {}, { blocks: true });
  return (data.blocks ?? [])
    .flatMap((block) => block.paragraphs)
    .flatMap((paragraph) => paragraph.lines)
    .map(({ text, bbox }) => ({ text: text.trim(), top: bbox.y0, bottom: bbox.y1 }));
}

async function inTime<T>(work: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([work, new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error('Too slow')), TIME_LIMIT);
    })]);
  } finally {
    clearTimeout(timer);
  }
}
