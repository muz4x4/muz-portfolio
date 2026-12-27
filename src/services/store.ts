type Listener = () => void;

/** A value that screens can watch. */
export interface Store<T> {
  get(): T;
  subscribe(listener: Listener): () => void;
}

export interface WritableStore<T> extends Store<T> {
  set(value: T): void;
}

export function createStore<T>(initial: T): WritableStore<T> {
  let value = initial;
  const listeners = new Set<Listener>();
  return {
    get: () => value,
    set(next) {
      if (Object.is(next, value)) return;
      value = next;
      listeners.forEach((listener) => listener());
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
  };
}

/**
 * Many values, each watched on its own. Prices can change many times a second, so
 * changes are gathered and sent once every `gap` milliseconds, only to what changed.
 */
export interface KeyedStore<T> {
  get(key: string): T | undefined;
  set(key: string, value: T): void;
  entries(): [string, T][];
  subscribe(key: string, listener: Listener): () => void;
  subscribeAll(listener: Listener): () => void;
  /** Goes up each time `subscribeAll` listeners are told. */
  version(): number;
}

export function createKeyedStore<T>(gap: number): KeyedStore<T> {
  const values = new Map<string, T>();
  const listeners = new Map<string, Set<Listener>>();
  const allListeners = new Set<Listener>();
  const changed = new Set<string>();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let version = 0;

  function tell(): void {
    timer = undefined;
    version += 1;
    const keys = [...changed];
    changed.clear();
    keys.forEach((key) => listeners.get(key)?.forEach((listener) => listener()));
    allListeners.forEach((listener) => listener());
  }

  return {
    get: (key) => values.get(key),
    set(key, value) {
      if (Object.is(values.get(key), value)) return;
      values.set(key, value);
      changed.add(key);
      timer ??= setTimeout(tell, gap);
    },
    entries: () => [...values],
    subscribe(key, listener) {
      const group = listeners.get(key) ?? new Set();
      listeners.set(key, group.add(listener));
      return () => void group.delete(listener);
    },
    subscribeAll(listener) {
      allListeners.add(listener);
      return () => void allListeners.delete(listener);
    },
    version: () => version,
  };
}
