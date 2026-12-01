import { stdChannel, type RunSagaOptions } from 'redux-saga';

import sagaError from '../actions/sagaError';
import type { EntityAction, EntityStates } from './types';

/**
 * What `runSaga()` needs to run our sagas unmodified, without a Redux store: a channel that gets every action after it was
 * reduced (`take`), a `dispatch` (`put`) and a `getState()` that answers their selectors (`select`).
 */
export default function createSagaShell(states: EntityStates): RunSagaOptions<EntityAction, unknown> {
  const channel = stdChannel<EntityAction>();

  // A read-only view for the sagas' selectors, which read a root-shaped object (`({ sendBoxValue }) => …`). Each name
  // resolves when read: nothing builds a root object.
  const view = new Proxy(Object.freeze({}), {
    get(_, name) {
      const kind = typeof name === 'string' ? states.getKind(name) : undefined;

      return kind?.keyed
        ? Object.freeze(
            Object.fromEntries(
              states
                .getEntityIds(kind)
                .map(id => [id, states.getState(kind, id)])
                .filter(([, state]) => typeof state !== 'undefined')
            )
          )
        : kind && states.getState(kind);
    }
  });

  states.subscribeAction(action => channel.put(action));

  return Object.freeze({
    channel,
    dispatch: (action: EntityAction) => states.dispatch(action),
    getState: () => view,
    // As the saga middleware of `createStore()` does.
    onError: (error: Error) => {
      console.error(error);

      states.dispatch(sagaError());
    }
  });
}
