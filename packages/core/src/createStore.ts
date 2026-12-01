import {
  applyMiddleware,
  compose,
  createStore as createReduxStore,
  type Middleware,
  type Store,
  type StoreEnhancer
} from 'redux';
import createSagaMiddleware from 'redux-saga';

import sagaError from './actions/sagaError';
import createSagas from './createSagas';
import createPrepareMiddleware from './prepare/createPrepareMiddleware';
import reducer from './reducer';
import createSliceStore, { type SliceStore } from './sliceStore/createSliceStore';
import withSliceStore from './sliceStore/withSliceStore';
import slices from './slices';
import { RestrictedStoreDebugAPI } from './types/StoreDebugAPI';

import type { GlobalScopePonyfill } from './types/GlobalScopePonyfill';
import SliceStoreRegistry from './internal/SliceStoreRegistry';
import StoreDebugAPIRegistry from './internal/StoreDebugAPIRegistry';

// The Redux DevTools browser extension sets this global, Redux Toolkit reads it the same way.
// Typed here instead of globally, so it is not part of the published typings.
type WindowWithReduxDevTools = Window & {
  readonly __REDUX_DEVTOOLS_EXTENSION_COMPOSE__?: ((enhancer: StoreEnhancer) => StoreEnhancer) | undefined;
};

type CreateStoreOptions = {
  /**
   * True, to enable Redux development tools, otherwise, false.
   *
   * Because Web Chat use sagas for business logics, some store state are keep at JavaScript heaps.
   * Time-travelling and saving/restoring store state are not supported.
   */
  devTools?: boolean;

  /**
   * Ponyfill to overrides specific global scope members.
   *
   * This option is for development use only. Not all features in Web Chat are ponyfilled.
   *
   * To fake timers, `setTimeout` and related functions can be passed to overrides the original global scope members.
   *
   * Please see [#4662](https://github.com/microsoft/BotFramework-WebChat/pull/4662) for details.
   */
  ponyfill?: Partial<GlobalScopePonyfill>;
};

function createEnhancerAndSagaMiddleware(
  getStore: () => any,
  sliceStore: SliceStore,
  prepareMiddleware: Middleware,
  ...middlewares: readonly Middleware[]
) {
  const sagaMiddleware = createSagaMiddleware({
    onError: (...args) => {
      const [err] = args;

      console.error(err);

      const store = getStore();

      store && store.dispatch(sagaError());
    }
  });

  return {
    // Innermost: the reducers get every action prepared, the host middleware and the sagas see it as dispatched.
    // Inside the middleware, the slice store and the Redux store look like one store.
    enhancer: compose(
      applyMiddleware(...middlewares, sagaMiddleware, prepareMiddleware),
      withSliceStore(sliceStore)
    ) as StoreEnhancer,
    sagaMiddleware
  };
}

/**
 * Creates a Redux store internally used by Web Chat.
 *
 * This store is critical for Web Chat business logics to operate, please use with cautions.
 */

// The complexity is introduced by the check of ponyfill.
// eslint-disable-next-line complexity
export function withOptions(
  options: CreateStoreOptions,
  initialState?: any | undefined,
  ...middlewares: readonly Middleware[]
): Store {
  // IE Mode does not have `globalThis`.
  const globalThisOrWindow = typeof globalThis === 'undefined' ? window : globalThis;
  const ponyfillFromOptions: Partial<GlobalScopePonyfill> = options.ponyfill || {};

  // TODO: [P2] Dedupe: when we have an utility package, move this code there and mark it as internal use.
  const ponyfill: GlobalScopePonyfill = {
    cancelAnimationFrame:
      ponyfillFromOptions.cancelAnimationFrame ||
      // Using clock functions from global if not provided.
      // eslint-disable-next-line no-restricted-globals
      (typeof cancelAnimationFrame === 'function' ? cancelAnimationFrame.bind(globalThisOrWindow) : undefined),
    cancelIdleCallback:
      ponyfillFromOptions.cancelIdleCallback ||
      // eslint-disable-next-line no-restricted-globals
      (typeof cancelIdleCallback === 'function' ? cancelIdleCallback.bind(globalThisOrWindow) : undefined),
    clearImmediate:
      ponyfillFromOptions.clearImmediate ||
      // eslint-disable-next-line no-restricted-globals
      (typeof clearImmediate === 'function' ? clearImmediate.bind(globalThisOrWindow) : undefined),
    clearInterval:
      ponyfillFromOptions.clearInterval ||
      // eslint-disable-next-line no-restricted-globals
      (typeof clearInterval === 'function' ? clearInterval.bind(globalThisOrWindow) : undefined),
    clearTimeout:
      ponyfillFromOptions.clearTimeout ||
      // eslint-disable-next-line no-restricted-globals
      (typeof clearTimeout === 'function' ? clearTimeout.bind(globalThisOrWindow) : undefined),
    // eslint-disable-next-line no-restricted-globals
    Date: ponyfillFromOptions.Date || Date,
    requestAnimationFrame:
      ponyfillFromOptions.requestAnimationFrame ||
      // eslint-disable-next-line no-restricted-globals
      (typeof requestAnimationFrame === 'function' ? requestAnimationFrame.bind(globalThisOrWindow) : undefined),
    requestIdleCallback:
      ponyfillFromOptions.requestIdleCallback ||
      // eslint-disable-next-line no-restricted-globals
      (typeof requestIdleCallback === 'function' ? requestIdleCallback.bind(globalThisOrWindow) : undefined),
    setImmediate:
      ponyfillFromOptions.setImmediate ||
      // eslint-disable-next-line no-restricted-globals
      (typeof setImmediate === 'function' ? setImmediate.bind(globalThisOrWindow) : undefined),
    setInterval:
      ponyfillFromOptions.setInterval ||
      // eslint-disable-next-line no-restricted-globals
      (typeof setInterval === 'function' ? setInterval.bind(globalThisOrWindow) : undefined),
    setTimeout:
      ponyfillFromOptions.setTimeout ||
      // eslint-disable-next-line no-restricted-globals
      (typeof setTimeout === 'function' ? setTimeout.bind(globalThisOrWindow) : undefined)
  };

  // We are doing lazy init and cyclic dependencies.
  // eslint-disable-next-line prefer-const
  let store: Store | undefined;

  const restrictedStoreDebugAPI = new RestrictedStoreDebugAPI(() => store?.getState().activities);

  // The host's initial state seeds each listed slice by its name; Redux gets the rest.
  const sliceStore = createSliceStore(slices, { ...initialState });
  const reduxInitialState: any = Object.fromEntries(
    Object.entries({ ...initialState }).filter(([name]) => !slices.some(slice => slice.name === name))
  );

  // We are sure the "getStore" (first argument) is not called on "createEnhancerAndSagaMiddleware()".
  const { enhancer, sagaMiddleware } = createEnhancerAndSagaMiddleware(
    () => store,
    sliceStore,
    createPrepareMiddleware({ debugAPI: restrictedStoreDebugAPI, ponyfill }),
    ...middlewares
  );

  const devToolsWindow: WindowWithReduxDevTools | undefined =
    options.devTools && typeof window !== 'undefined' ? window : undefined;
  const composeWithDevTools = devToolsWindow?.__REDUX_DEVTOOLS_EXTENSION_COMPOSE__;

  // `internal.ponyfill` is for `<Composer>`, to check that it matches its own; the reducer keeps it as it is.
  store = createReduxStore(
    reducer,
    { ...reduxInitialState, internal: { ponyfill } },
    composeWithDevTools ? composeWithDevTools(enhancer) : enhancer
  );

  SliceStoreRegistry.set(store, sliceStore);

  // TODO: [P1] When we redesign the store and chat adapter, we should have the Debug API stored somewhere else.
  StoreDebugAPIRegistry.set(store, restrictedStoreDebugAPI.toPublic());

  // TODO: [P1] When we redesign the store and chat adapter, we shoulstore.getState().activities
  sagaMiddleware.run(createSagas({ ponyfill }));

  return store;
}

/**
 * Creates a Redux store internally used by Web Chat.
 *
 * This store is critical for Web Chat business logics to operate, please use with cautions.
 */
export default function createStore(initialState?: any, ...middlewares: readonly Middleware[]): Store {
  return withOptions({}, initialState, ...middlewares);
}

/**
 * Creates a Redux store internally used by Web Chat, with Redux development tools.
 *
 * This store is critical for Web Chat business logics to operate, please use with cautions.
 *
 * @deprecated Use `withOptions` instead and pass `{ devTools: true }`
 */
export function withDevTools(initialState?: any, ...middlewares: readonly Middleware[]): Store {
  return withOptions({ devTools: true }, initialState, ...middlewares);
}
