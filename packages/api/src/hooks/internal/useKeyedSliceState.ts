import { useReduxContext } from '@msinternal/botframework-webchat-redux-store';
import { useSyncExternalStore } from '@msinternal/botframework-webchat-react-hooks';
import { SliceStoreRegistry, type KeyedSlice } from 'botframework-webchat-core/internal.js';
import { useCallback, useMemo } from 'react';
import { useRefFrom } from 'use-ref-from';

/**
 * Returns the state of one key (entity ID) of a keyed slice and re-renders when it changes, like `useReducer()`: the
 * state is created on first use from `initialState`, or the slice's `init(key)`. It is held by the slice store, not the
 * component: a component that mounts again with the same key gets it back.
 *
 * The slice is listed in the slice store on first use. Change it by dispatching an action its `keyOf()` routes to the key.
 */
export default function useKeyedSliceState<S>(
  slice: KeyedSlice<S>,
  key: string,
  initialState?: S | undefined
): readonly [S] {
  const { store } = useReduxContext();
  const initialStateRef = useRefFrom(initialState);
  const sliceStore = SliceStoreRegistry.get(store);

  if (!sliceStore) {
    throw new Error('botframework-webchat: a keyed slice needs the store from createStore()');
  }

  sliceStore.list(slice);

  const state = useSyncExternalStore(
    useCallback(listener => sliceStore.subscribe(slice, key, listener), [key, slice, sliceStore]),
    useCallback(() => sliceStore.get(slice, key, initialStateRef.current), [initialStateRef, key, slice, sliceStore])
  );

  return useMemo(() => Object.freeze([state] as const), [state]);
}
