import { afterEach, expect, it, vi } from 'vitest';
import { createGoogleDrive } from './googleDrive';

afterEach(() => vi.unstubAllGlobals());

function pretendGoogle(reply: () => Response) {
  const fetch = vi.fn<(url: string, options: RequestInit) => Promise<Response>>(async () => reply());
  vi.stubGlobal('fetch', fetch);
  return fetch;
}

it('makes a Google Sheet from rows, marked as the app’s own', async () => {
  const fetch = pretendGoogle(() => new Response(JSON.stringify({ id: 'sheet-1', name: 'Demo sheet', appProperties: { app: 'muz-portfolio', role: 'inbox' } })));
  const made = await createGoogleDrive(() => 'demo-pass').createSheet({ name: 'Demo sheet', role: 'inbox', csv: 'a,b' }, 'folder-1');
  expect(made).toMatchObject({ id: 'sheet-1', role: 'inbox', checksum: '' });
  const [url, { method, body }] = fetch.mock.calls[0] ?? ['', {}];
  expect(url).toContain('/upload/drive/v3/files?uploadType=multipart');
  expect(method).toBe('POST');
  const [, details = '', contents = ''] = String(body).split(/--part-[\w-]+/);
  expect(JSON.parse(details.split('\r\n\r\n')[1] ?? '')).toEqual({
    name: 'Demo sheet', parents: ['folder-1'], mimeType: 'application/vnd.google-apps.spreadsheet', appProperties: { app: 'muz-portfolio', role: 'inbox' },
  });
  expect(contents).toBe('\r\nContent-Type: text/csv; charset=UTF-8\r\n\r\na,b\r\n');
});

it('marks a summary as text, and everything else as unreadable', async () => {
  const fetch = pretendGoogle(() => new Response(JSON.stringify({ id: 'file-1', name: 'Demo' })));
  const drive = createGoogleDrive(() => 'demo-pass');
  await drive.create({ name: 'Demo.txt', role: 'summary', text: 'words' }, 'folder-1');
  await drive.create({ name: 'Demo.backup', role: 'backup', text: 'sealed' }, 'folder-1');
  await drive.replace('file-1', 'words', 'text/plain');
  await drive.replace('file-1', 'sealed');
  const calls = fetch.mock.calls.map(([, options]) => options);
  expect(String(calls[0]?.body)).toContain('"mimeType":"text/plain"');
  expect(String(calls[1]?.body)).toContain('"mimeType":"application/octet-stream"');
  expect(calls.slice(2).map((options) => (options?.headers as Record<string, string>)['Content-Type'])).toEqual(['text/plain; charset=UTF-8', 'application/octet-stream']);
});

it('reads a sheet as CSV', async () => {
  const fetch = pretendGoogle(() => new Response('a,b\r\n1,2'));
  expect(await createGoogleDrive(() => 'demo-pass').readSheet('sheet-1')).toBe('a,b\r\n1,2');
  expect(fetch.mock.calls[0]?.[0]).toBe('https://www.googleapis.com/drive/v3/files/sheet-1/export?mimeType=text%2Fcsv');
});

it('says Drive can’t be reached when the connection drops part-way through a file', async () => {
  pretendGoogle(() => new Response(new ReadableStream({ start: (stream) => stream.error(new Error('dropped')) })));
  await expect(createGoogleDrive(() => 'pass').read('file-1')).rejects.toMatchObject({ reason: 'unreachable' });
});

it('says the same when it drops part-way through any other answer', async () => {
  pretendGoogle(() => new Response(new ReadableStream({ start: (stream) => stream.error(new DOMException('Fetch is aborted', 'AbortError')) })));
  const drive = createGoogleDrive(() => 'pass');
  for (const ask of [drive.list, drive.email, () => drive.readSheet('sheet-1'), () => drive.isThere('file-1'), () => drive.replace('file-1', 'sealed')]) {
    await expect(ask()).rejects.toMatchObject({ reason: 'unreachable' });
  }
});
