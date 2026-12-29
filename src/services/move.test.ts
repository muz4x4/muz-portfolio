// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { NEW_ADDRESS, OLD_ADDRESS } from '../providers';
import { watchForMove } from './move';

const fetchMock = vi.fn<(address: string) => Promise<Response>>();
vi.stubGlobal('fetch', fetchMock);
afterEach(() => fetchMock.mockReset());

const comeBack = () => document.dispatchEvent(new Event('visibilitychange'));

it('says nothing until the app itself answers at the new address', async () => {
  fetchMock.mockRejectedValueOnce(new TypeError('No such address'));
  const movedTo = watchForMove(OLD_ADDRESS);
  await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
  fetchMock.mockResolvedValueOnce(new Response('<h1>This domain is parked</h1>'));
  comeBack();
  await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
  fetchMock.mockResolvedValueOnce(new Response('{"version":"1.0.0"}', { status: 404 }));
  comeBack();
  await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(3));
  expect(movedTo.get()).toBeNull();
  fetchMock.mockResolvedValueOnce(new Response('{"version":"1.0.0"}'));
  comeBack();
  await vi.waitFor(() => expect(movedTo.get()).toBe(NEW_ADDRESS));
});

it('asks nothing anywhere but the old address', () => {
  const movedTo = watchForMove(NEW_ADDRESS);
  comeBack();
  expect(fetchMock).not.toHaveBeenCalled();
  expect(movedTo.get()).toBeNull();
});
