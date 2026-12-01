type SliceAction = { readonly type: string };

type Slice<S> = Readonly<{
  initialState: S;
  /** Where today's selectors find the state in `getState()`, e.g. `sendBoxValue`. */
  name: string;
  reducer: (state: S, action: SliceAction) => S;
}>;

type KeyedSlice<S> = Readonly<{
  /** The state of a key that is read or routed to before it has one. */
  init: (key: string) => S;
  /** The key the action is for, or `undefined` if it is for no key of this slice. */
  keyOf: (action: SliceAction) => string | undefined;
  name: string;
  /** Returns `undefined` to delete the state of the key. */
  reducer: (state: S, action: SliceAction) => S | undefined;
}>;

/** A reducer with a name, held by a slice store instead of being arranged in a tree of reducers. */
export default function defineSlice<S>(name: string, reducer: Slice<S>['reducer'], initialState: S): Slice<S> {
  return Object.freeze({ initialState, name, reducer });
}

/** A reducer with a name, holding one state per key (entity ID): actions reach the key `keyOf(action)` returns. */
export function defineKeyedSlice<S>(
  name: string,
  reducer: KeyedSlice<S>['reducer'],
  { init, keyOf }: Pick<KeyedSlice<S>, 'init' | 'keyOf'>
): KeyedSlice<S> {
  return Object.freeze({ init, keyOf, name, reducer });
}

export function isKeyedSlice<S>(slice: Slice<S> | KeyedSlice<S>): slice is KeyedSlice<S> {
  return 'keyOf' in slice;
}

export type { KeyedSlice, Slice, SliceAction };
