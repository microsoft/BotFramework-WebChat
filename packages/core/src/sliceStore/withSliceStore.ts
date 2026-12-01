import { isAction, type StoreEnhancer } from 'redux';

import type { SliceStore } from './createSliceStore';

/**
 * Returns a Redux store enhancer that makes a slice store and a Redux store look like one Redux store: `dispatch()`
 * reduces both, `getState()` composes both, `subscribe()` is Redux's. Put it inside `applyMiddleware()`, so middleware
 * (and redux-saga's `take`, `put`, `select`) work as before.
 */
export default function withSliceStore(sliceStore: SliceStore): StoreEnhancer {
  return createStore => (reducer, preloadedState) => {
    const store = createStore(reducer, preloadedState);
    let commit: (() => void) | undefined;
    let lastState: unknown;
    let lastStates: unknown;
    let lastView: ReturnType<typeof store.getState>;

    // Subscribed first: the slices commit only if the Redux reducer did not throw, before any other listener sees the
    // state, and nested dispatches commit in the order Redux notifies.
    store.subscribe(() => {
      const current = commit;

      commit = undefined;
      current?.();
    });

    return {
      ...store,
      dispatch: (action => {
        // An invalid action goes to Redux as it is, for its usual error.
        commit = isAction(action) ? sliceStore.reduce(action) : undefined;

        try {
          return store.dispatch(action);
        } finally {
          commit = undefined;
        }
      }) as typeof store.dispatch,
      getState: () => {
        const state = store.getState();
        const states = sliceStore.getStates();

        if (state !== lastState || states !== lastStates) {
          lastState = state;
          lastStates = states;
          // Not frozen, as the state from `combineReducers()` is not.
          lastView = { ...state, ...states };
        }

        return lastView;
      }
    };
  };
}
