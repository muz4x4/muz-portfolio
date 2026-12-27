import type { ConnectionStatus } from './provider';

const FIRST_WAIT = 1_000;
const LONGEST_WAIT = 60_000;

interface SocketOptions {
  url: string;
  /** A connection with no message for this long is treated as lost. Phones often drop one without saying so. */
  silenceLimit: number;
  onOpen(): void;
  onMessage(message: unknown): void;
  onStatus(status: ConnectionStatus): void;
}

export interface ReconnectingSocket {
  /** Sends if connected. Otherwise does nothing: `onOpen` runs after every connection and can send again. */
  send(message: unknown): void;
  close(): void;
}

/** A WebSocket that reconnects by itself, waiting longer after each failed try. */
export function openReconnectingSocket(options: SocketOptions): ReconnectingSocket {
  let socket: WebSocket | null = null;
  let failures = 0;
  let isClosed = false;
  let retryTimer: ReturnType<typeof setTimeout> | undefined;
  let silenceTimer: ReturnType<typeof setTimeout> | undefined;

  function connect(): void {
    options.onStatus('connecting');
    const current = new WebSocket(options.url);
    socket = current;
    watchForSilence();
    current.onopen = () => {
      options.onStatus('live');
      watchForSilence();
      options.onOpen();
    };
    current.onmessage = (event: MessageEvent<string>) => {
      failures = 0;
      watchForSilence();
      let message: unknown;
      try {
        message = JSON.parse(event.data);
      } catch {
        return;
      }
      options.onMessage(message);
    };
    current.onclose = lost;
  }

  function watchForSilence(): void {
    clearTimeout(silenceTimer);
    silenceTimer = setTimeout(lost, options.silenceLimit);
  }

  function lost(): void {
    letGo();
    if (isClosed) return;
    options.onStatus('down');
    // The random part stops many devices from reconnecting at the same instant.
    const wait = Math.min(FIRST_WAIT * 2 ** failures, LONGEST_WAIT) * (0.5 + Math.random() / 2);
    failures += 1;
    retryTimer = setTimeout(connect, wait);
  }

  function letGo(): void {
    clearTimeout(silenceTimer);
    if (!socket) return;
    socket.onopen = socket.onmessage = socket.onclose = null;
    socket.close();
    socket = null;
  }

  connect();
  return {
    send(message) {
      if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify(message));
    },
    close() {
      isClosed = true;
      clearTimeout(retryTimer);
      letGo();
    },
  };
}
