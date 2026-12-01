import { isKeyedSlice, type KeyedSlice, type Slice, type SliceAction } from './defineSlice';

type AnySlice = Slice<any> | KeyedSlice<any>;
type Listener = () => void;

type SliceStore = Readonly<{
  /** Returns the state, created on first use (like `useReducer()`) from `initialState`, the host's or the slice's. */
  get: {
    <S>(slice: Slice<S>): S;
    <S>(slice: KeyedSlice<S>, key: string, initialState?: S | undefined): S;
  };
  /** The states of the slices without keys by name: the same object until one of them changes. */
  getStates: () => Readonly<Record<string, unknown>>;
  /** Lists a slice by its name; a name listed already keeps its slice. */
  list: (slice: AnySlice) => void;
  /** Reduces the action in every listed slice and returns `commit()`, which stores what changed and notifies. */
  reduce: (action: SliceAction) => () => void;
  /** Calls the listener after the state of the slice (or of its key) changed, until unsubscribed. */
  subscribe: {
    (slice: Slice<unknown>, listener: Listener): () => void;
    (slice: KeyedSlice<unknown>, key: string, listener: Listener): () => void;
  };
}>;

const idOf = (name: string, key: string | undefined): string => (typeof key === 'undefined' ? name : `${name}\0${key}`);

/**
 * Creates a store that holds the state of each listed slice by name, not in a tree: there is no root state to arrange.
 * `initialStates` seeds the slices without keys by name (the host's initial state).
 */
export default function createSliceStore(
  slices: readonly AnySlice[],
  initialStates: Readonly<Record<string, unknown>> = {}
): SliceStore {
  const listed = new Map<string, AnySlice>();
  const listeners = new Map<string, Set<Listener>>();
  const states = new Map<string, unknown>();
  let reducing = false;
  let statesWithoutKeys: Readonly<Record<string, unknown>> | undefined;

  const getListed = (name: string): AnySlice => {
    const slice = listed.get(name);

    if (!slice) {
      throw new Error(`botframework-webchat: slice "${name}" is not listed in this store`);
    }

    return slice;
  };

  // The current state, or the one it would be created with, without storing it.
  const peek = (slice: AnySlice, key: string | undefined, initialState?: unknown): unknown => {
    const id = idOf(slice.name, key);

    if (states.has(id)) {
      return states.get(id);
    } else if (typeof initialState !== 'undefined') {
      return initialState;
    } else if (isKeyedSlice(slice)) {
      return slice.init(key as string);
    }

    return slice.name in initialStates ? initialStates[slice.name] : slice.initialState;
  };

  const get = (slice: AnySlice, key?: string, initialState?: unknown): unknown => {
    const id = idOf(slice.name, key);

    states.has(id) || states.set(id, peek(getListed(slice.name), key, initialState));

    return states.get(id);
  };

  const list = (slice: AnySlice): void => {
    if (!listed.has(slice.name)) {
      listed.set(slice.name, slice);
      isKeyedSlice(slice) || (statesWithoutKeys = undefined);
    }
  };

  slices.forEach(list);

  return Object.freeze({
    get: get as SliceStore['get'],
    getStates: () =>
      (statesWithoutKeys ||= Object.freeze(
        Object.fromEntries(
          Array.from(listed.values())
            .filter(slice => !isKeyedSlice(slice))
            .map(slice => [slice.name, get(slice)])
        )
      )),
    list,
    reduce: action => {
      if (reducing) {
        throw new Error('botframework-webchat: slice reducers may not dispatch actions');
      }

      const changes: (readonly [id: string, next: unknown, keyed: boolean])[] = [];

      reducing = true;

      try {
        for (const slice of listed.values()) {
          const key = isKeyedSlice(slice) ? slice.keyOf(action) : undefined;

          if (!isKeyedSlice(slice) || typeof key === 'string') {
            const state = peek(slice, key);
            const next = slice.reducer(state, action);

            Object.is(state, next) || changes.push(Object.freeze([idOf(slice.name, key), next, isKeyedSlice(slice)]));
          }
        }
      } finally {
        reducing = false;
      }

      return () => {
        for (const [id, next, keyed] of changes) {
          typeof next === 'undefined' ? states.delete(id) : states.set(id, next);
          keyed || (statesWithoutKeys = undefined);
        }

        changes.forEach(([id]) => Array.from(listeners.get(id) || []).forEach(listener => listener()));
      };
    },
    subscribe: (slice: AnySlice, keyOrListener: string | Listener, listenerWithKey?: Listener) => {
      const [key, listener] =
        typeof keyOrListener === 'function' ? [undefined, keyOrListener] : [keyOrListener, listenerWithKey];
      const id = idOf(getListed(slice.name).name, key);
      const set = listeners.get(id) || new Set<Listener>();

      listeners.set(id, set.add(listener));

      return () => {
        set.delete(listener);
        set.size || listeners.get(id) !== set || listeners.delete(id);
      };
    }
  });
}

export type { AnySlice, SliceStore };
