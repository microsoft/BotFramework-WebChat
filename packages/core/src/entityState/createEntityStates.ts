import { v4 } from 'uuid';

import prepareAction from '../prepare/prepareAction';
import type { GlobalScopePonyfill } from '../types/GlobalScopePonyfill';
import type { EntityAction, EntityId, EntityKind, EntityStates } from './types';

type Entity = { readonly listeners: Set<() => void>; state: unknown };

// Asks a reducer for its initial state, as Redux's `@@redux/INIT` does.
const INIT: EntityAction = Object.freeze({ type: 'WEB_CHAT/ENTITY_STATES/INIT' });

const initialStates = new WeakMap<EntityKind, unknown>();

/** The state of a kind that nobody wrote: of its single entity, or of a keyed kind's record. */
function getInitialState(kind: EntityKind): unknown {
  initialStates.has(kind) || initialStates.set(kind, kind.reducer(undefined, INIT));

  return initialStates.get(kind);
}

/** The state of an entity nobody created. */
function getInitialEntityState(kind: EntityKind): unknown {
  return kind.keyed ? undefined : getInitialState(kind);
}

function reduceEntity(kind: EntityKind, id: EntityId, state: unknown, action: EntityAction): unknown {
  if (!kind.keyed) {
    return kind.reducer(state, action);
  }

  // A keyed reducer is entity-separable, so it can run on the record of this entity alone.
  const record = kind.reducer(typeof state === 'undefined' ? getInitialState(kind) : { [id]: state }, action);

  // Own properties only: an ID such as `__proto__` must not read the prototype.
  return Object.entries(record).find(([key]) => key === id)?.[1];
}

/** The entities the action creates: the ones it changes from their initial state that do not exist yet. */
function createdBy(kind: EntityKind, entities: Map<EntityId, Entity>, action: EntityAction): [EntityId, unknown][] {
  if (!kind.keyed) {
    return entities.has(undefined) ? [] : [[undefined, kind.reducer(getInitialState(kind), action)]];
  }

  const initialState = getInitialState(kind);
  const record = kind.reducer(initialState, action);

  return record === initialState ? [] : Object.entries(record).filter(([id]) => !entities.has(id));
}

/**
 * Creates the state of Web Chat as entities, without a tree: every listed reducer (a kind) has its own instances, keyed
 * by entity ID, created on demand.
 */
export default function createEntityStates({
  kinds,
  ponyfill
}: {
  readonly kinds: readonly EntityKind[];
  readonly ponyfill: Pick<GlobalScopePonyfill, 'Date'>;
}): EntityStates {
  const actionListeners = new Set<(action: EntityAction) => void>();
  const deps = Object.freeze({ newId: v4, now: () => ponyfill.Date.now() });
  // An index, not a shape: per kind, the entities that exist. Nothing reads it as a whole.
  const entitiesByKind = new Map<EntityKind, Map<EntityId, Entity>>();
  const kindsByName = new Map<string, EntityKind>();
  let reducing = false;

  const register = (kind: EntityKind): Map<EntityId, Entity> => {
    const registered = kindsByName.get(kind.name);

    if (registered && registered !== kind) {
      throw new Error(`botframework-webchat: two entity kinds are named "${kind.name}"`);
    }

    registered || (kindsByName.set(kind.name, kind), entitiesByKind.set(kind, new Map()));

    return entitiesByKind.get(kind);
  };

  // Dropped when nobody subscribes and nothing differs from the initial state: absent means initial.
  const releaseIfUnused = (kind: EntityKind, id: EntityId, entity: Entity): void => {
    const entities = entitiesByKind.get(kind);

    !entity.listeners.size &&
      Object.is(entity.state, getInitialEntityState(kind)) &&
      entities.get(id) === entity &&
      entities.delete(id);
  };

  kinds.forEach(register);

  return Object.freeze({
    dispatch: <T extends EntityAction>(action: T): T => {
      if (reducing) {
        throw new Error('botframework-webchat: reducers may not dispatch actions');
      }

      // The reducers get the prepared action; listeners, the action listeners and the caller get it as dispatched.
      const prepared = prepareAction(action, deps);
      const changed: Entity[] = [];

      reducing = true;

      try {
        for (const [kind, entities] of entitiesByKind) {
          for (const [id, entity] of entities) {
            const state = reduceEntity(kind, id, entity.state, prepared);

            if (!Object.is(state, entity.state)) {
              entity.state = state;
              changed.push(entity);
              releaseIfUnused(kind, id, entity);
            }
          }

          for (const [id, state] of createdBy(kind, entities, prepared)) {
            Object.is(state, getInitialEntityState(kind)) || entities.set(id, { listeners: new Set(), state });
          }
        }
      } finally {
        reducing = false;
      }

      // After every kind reduced the action, so a listener reading another kind sees it after this action too.
      changed.forEach(({ listeners }) => listeners.forEach(listener => listener()));
      actionListeners.forEach(listener => listener(action));

      return action;
    },
    getEntityIds: kind => Object.freeze(Array.from(entitiesByKind.get(kind)?.keys() ?? [])),
    getKind: name => kindsByName.get(name),
    getState: <TEntity>(kind: EntityKind<TEntity>, id?: EntityId): TEntity => {
      const entity = entitiesByKind.get(kind)?.get(id);

      return (entity ? entity.state : getInitialEntityState(kind)) as TEntity;
    },
    subscribe: (kind, id, listener) => {
      const entities = register(kind);

      // The instance comes into being here, from the state retained by entity ID or from the initial state.
      entities.has(id) || entities.set(id, { listeners: new Set(), state: getInitialEntityState(kind) });

      const entity = entities.get(id);

      entity.listeners.add(listener);

      return () => {
        entity.listeners.delete(listener);
        releaseIfUnused(kind, id, entity);
      };
    },
    subscribeAction: listener => {
      actionListeners.add(listener);

      return () => {
        actionListeners.delete(listener);
      };
    }
  });
}
