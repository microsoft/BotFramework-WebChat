import { useReduxContext } from '@msinternal/botframework-webchat-redux-store';
import { useSyncExternalStore } from '@msinternal/botframework-webchat-react-hooks';
import { SliceStoreRegistry, type Slice } from 'botframework-webchat-core/internal.js';
import { useCallback, useMemo } from 'react';

/**
 * Returns the state of a slice and re-renders when it changes: `useSyncExternalStore()` on the slice store of the store,
 * which notifies only the hooks of the slices that changed.
 *
 * A store without a slice store (a copy of the store from `createStore()`) is read through `getState()`, which has the
 * slice under its name.
 */
export default function useSliceState<S>(slice: Slice<S>): readonly [S] {
  const { store, subscribe } = useReduxContext();
  const sliceStore = SliceStoreRegistry.get(store);

  const state = useSyncExternalStore(
    useCallback(
      listener => (sliceStore ? sliceStore.subscribe(slice, listener) : subscribe(listener)),
      [slice, sliceStore, subscribe]
    ),
    useCallback(() => (sliceStore ? sliceStore.get(slice) : store.getState()[slice.name]), [slice, sliceStore, store])
  );

  return useMemo(() => Object.freeze([state] as const), [state]);
}
