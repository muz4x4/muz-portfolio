import { readIgSlip } from './igSlip';
import { openPictureReader, type PictureText } from './pictureText';
import type { Slip, SlipFormat } from './slip';

/** Every layout the app can read. To support another broker, write its format and add it here. */
const FORMATS: readonly SlipFormat[] = [readIgSlip];
/** Space left around the slip when the rest of the picture is cut away. */
const MARGIN = 24;

/** What one screenshot held. The picture is only for the user to check against, and is never saved. */
export type SlipPicture = { fileName: string } & ({ slip: Slip; picture: string } | { problem: string });

/** Reads each in turn. One that can't be used says why, and doesn't stop the rest. */
export async function readSlips(files: readonly File[], onStep: (number: number) => void): Promise<SlipPicture[]> {
  const reader = await openPictureReader();
  try {
    const found: SlipPicture[] = [];
    for (const [index, file] of files.entries()) {
      onStep(index + 1);
      const text = await reader.read(file);
      found.push({ fileName: file.name, ...(text ? readSlip(text) : { problem: 'It couldn’t be opened as a picture.' }) });
    }
    return found;
  } finally {
    reader.close();
  }
}

function readSlip(text: PictureText): { slip: Slip; picture: string } | { problem: string } {
  const lines = text.lines.map((line) => line.text);
  for (const format of FORMATS) {
    const reading = format(lines);
    if (reading) return reading.ok ? { slip: reading.slip, picture: cutOut(text, reading.slip.lines) } : { problem: reading.problem };
  }
  return { problem: 'It doesn’t look like IG’s page for one trade. Open the trade in IG and take a screenshot showing all of it. A photo of a screen isn’t clear enough.' };
}

function cutOut({ picture, lines }: PictureText, { first, last }: Slip['lines']): string {
  const top = Math.max(0, (lines[first]?.top ?? 0) - MARGIN);
  const bottom = Math.min(picture.height, (lines[last]?.bottom ?? picture.height) + MARGIN);
  const part = document.createElement('canvas');
  part.width = picture.width;
  part.height = bottom - top;
  part.getContext('2d')?.drawImage(picture, 0, -top);
  return part.toDataURL('image/jpeg', 0.8);
}
