import { useSyncExternalStore } from '@msinternal/botframework-webchat-react-hooks';
import type { EntityId, EntityKind } from 'botframework-webchat-core/internal.js';
import { useCallback, useContext, useMemo } from 'react';

import EntityStatesContext from './EntityStatesContext';

/**
 * Returns the state of one entity, as `useReducer()` would hold it. The first component that reads an entity creates its
 * instance, and the last one to unmount releases it. A released state that is not the initial one stays by entity ID,
 * outside the render tree, and comes back on the next mount.
 */
export default function useEntityState<TEntity>(kind: EntityKind<TEntity>, id?: EntityId): readonly [TEntity] {
  const states = useContext(EntityStatesContext);

  if (!states) {
    throw new Error('botframework-webchat: useEntityState() must be used under <EntityStatesContext.Provider>');
  }

  const state = useSyncExternalStore(
    useCallback(listener => states.subscribe(kind, id, listener), [id, kind, states]),
    useCallback(() => states.getState(kind, id), [id, kind, states])
  );

  return useMemo(() => Object.freeze([state]) as readonly [TEntity], [state]);
}
