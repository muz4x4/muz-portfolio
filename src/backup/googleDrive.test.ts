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

it('reads a sheet as CSV', async () => {
  const fetch = pretendGoogle(() => new Response('a,b\r\n1,2'));
  expect(await createGoogleDrive(() => 'demo-pass').readSheet('sheet-1')).toBe('a,b\r\n1,2');
  expect(fetch.mock.calls[0]?.[0]).toBe('https://www.googleapis.com/drive/v3/files/sheet-1/export?mimeType=text%2Fcsv');
});
