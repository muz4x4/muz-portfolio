import { ImportError } from './importedRecords';

/** One piece of text and where it sits on the page, in points from the bottom left. */
export interface PlacedText {
  text: string;
  x: number;
  y: number;
  width: number;
}

export function isPdf(bytes: Uint8Array): boolean {
  // The mark can come a little way in.
  return new TextDecoder('latin1').decode(bytes.subarray(0, 1024)).includes('%PDF-');
}

/** Every page's text. The PDF library is large, so it is fetched only when there is a PDF to read. */
export async function readPdfText(bytes: Uint8Array, name: string): Promise<PlacedText[][]> {
  const { getDocument } = await loadPdfReader();
  // The library may take over the bytes it is given, so it gets its own copy. Text needs no fonts drawn.
  const task = getDocument({ data: bytes.slice(), disableFontFace: true, useSystemFonts: false, verbosity: 0 });
  try {
    const pdf = await task.promise;
    const pages: PlacedText[][] = [];
    for (let number = 1; number <= pdf.numPages; number += 1) {
      const { items } = await (await pdf.getPage(number)).getTextContent();
      pages.push(items.flatMap((item) => {
        if (!('str' in item) || item.str.trim() === '') return [];
        const [, , , , x, y] = item.transform as number[];
        return [{ text: item.str.trim(), x: x ?? 0, y: y ?? 0, width: item.width }];
      }));
    }
    return pages;
  } catch (error) {
    const isLocked = error instanceof Error && error.name === 'PasswordException';
    throw new ImportError(isLocked ? `${name} is locked with a password, so the app can’t read it.` : `${name} couldn’t be read. It may be damaged, so save it from the email again.`);
  } finally {
    await task.destroy();
  }
}

async function loadPdfReader() {
  try {
    // The build for older browsers, because the newest one leaves out iPhones a version or two behind.
    const [reader, { default: workerAddress }] = await Promise.all([
      import('pdfjs-dist/legacy/build/pdf.mjs'),
      import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url'),
    ]);
    // Tests run without a browser, where the library finds its own worker.
    if (typeof Worker !== 'undefined') reader.GlobalWorkerOptions.workerSrc = workerAddress;
    return reader;
  } catch {
    throw new ImportError('The part of the app that reads PDFs couldn’t be opened. Go online, then try again.');
  }
}
