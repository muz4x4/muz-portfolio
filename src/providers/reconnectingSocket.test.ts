import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { openReconnectingSocket } from './reconnectingSocket';
import { FakeSocket } from './testing/fakeSocket';

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(Math, 'random').mockReturnValue(1);
  FakeSocket.install();
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function open() {
  const events = { onOpen: vi.fn(), onMessage: vi.fn(), onStatus: vi.fn() };
  return { events, socket: openReconnectingSocket({ url: 'wss://demo.invalid', silenceLimit: 30_000, ...events }) };
}

describe('reconnecting socket', () => {
  it('reports each stage and passes on parsed messages', () => {
    const { events } = open();
    expect(events.onStatus).toHaveBeenLastCalledWith('connecting');
    FakeSocket.latest().accept();
    expect(events.onStatus).toHaveBeenLastCalledWith('live');
    FakeSocket.latest().receive({ hello: 1 });
    expect(events.onMessage).toHaveBeenCalledWith({ hello: 1 });
  });

  it('waits longer between repeated tries, then resets after a good connection', () => {
    open();
    FakeSocket.latest().drop();
    vi.advanceTimersByTime(1_000);
    expect(FakeSocket.all).toHaveLength(2);
    FakeSocket.latest().drop();
    vi.advanceTimersByTime(1_999);
    expect(FakeSocket.all).toHaveLength(2);
    vi.advanceTimersByTime(1);
    expect(FakeSocket.all).toHaveLength(3);
    FakeSocket.latest().accept();
    FakeSocket.latest().receive({});
    FakeSocket.latest().drop();
    vi.advanceTimersByTime(1_000);
    expect(FakeSocket.all).toHaveLength(4);
  });

  it('replaces a connection that has gone silent', () => {
    const { events } = open();
    FakeSocket.latest().accept();
    vi.advanceTimersByTime(30_000);
    expect(events.onStatus).toHaveBeenLastCalledWith('down');
    vi.advanceTimersByTime(1_000);
    expect(FakeSocket.all).toHaveLength(2);
  });

  it('stays closed once closed, and ignores messages that are not JSON', () => {
    const { events, socket } = open();
    FakeSocket.latest().accept();
    FakeSocket.latest().receiveText('oops');
    expect(events.onMessage).not.toHaveBeenCalled();
    socket.close();
    vi.advanceTimersByTime(120_000);
    expect(FakeSocket.all).toHaveLength(1);
  });
});
