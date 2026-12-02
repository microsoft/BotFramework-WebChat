import { v4 } from 'uuid';

import prepareAction from '../prepare/prepareAction';
import type { GlobalScopePonyfill } from '../types/GlobalScopePonyfill';
import type {
  ActionListener,
  ActionMatch,
  ActionScope,
  EntityAction,
  EntityId,
  EntityKind,
  EntityStates
} from './types';

type Entity = { readonly listeners: Set<() => void>; state: unknown };
type Listening = { readonly listener: ActionListener; readonly matches: (action: EntityAction) => boolean };
/** A node of the propagation path: the root, or a scope and its parent. */
type ScopeNode = { readonly listenings: Set<Listening>; readonly parent: ScopeNode | undefined };
/** A keyed kind subscribed to an action type, and the entity that type addresses. */
type Target = { readonly idOf: (action: EntityAction) => string | undefined; readonly kind: EntityKind };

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

function toPredicate(match: ActionMatch): (action: EntityAction) => boolean {
  return typeof match === 'function'
    ? match
    : typeof match === 'string'
      ? ({ type }) => type === match
      : ({ type }) => match.includes(type);
}

/** Runs the listeners of one node that match the action. Returns whether one of them stopped its propagation. */
function runListeners(node: ScopeNode, action: EntityAction): boolean {
  let stopped = false;
  const event = Object.freeze({
    stopPropagation: () => {
      stopped = true;
    }
  });

  // As in DOM: a listener added while the node runs waits for the next action, and a removed one is not called.
  for (const listening of Array.from(node.listenings)) {
    node.listenings.has(listening) && listening.matches(action) && listening.listener(action, event);
  }

  return stopped;
}

/**
 * Creates the state of Web Chat as entities, without a tree: every listed reducer (a kind) has its own instances, keyed
 * by entity ID, created on demand.
 *
 * Actions are events. One dispatched at a scope reaches the entities it addresses, then bubbles through the scope and
 * its parents up to the root (the conversation), where the other kinds reduce it and the sagas get it. A listener can
 * stop it on the way.
 */
export default function createEntityStates({
  kinds,
  ponyfill
}: {
  readonly kinds: readonly EntityKind[];
  readonly ponyfill: Pick<GlobalScopePonyfill, 'Date'>;
}): EntityStates {
  const deps = Object.freeze({ newId: v4, now: () => ponyfill.Date.now() });
  // An index, not a shape: per kind, the entities that exist. Nothing reads it as a whole.
  const entitiesByKind = new Map<EntityKind, Map<EntityId, Entity>>();
  const kindsByName = new Map<string, EntityKind>();
  const root: ScopeNode = { listenings: new Set(), parent: undefined };
  // Who reduces what: a keyed kind at the entity the action addresses, the other kinds at the root.
  const rootKindsByType = new Map<string, EntityKind[]>();
  const targetsByType = new Map<string, Target[]>();
  const unlistedKinds: EntityKind[] = [];
  let reducing = false;

  const register = (kind: EntityKind): Map<EntityId, Entity> => {
    const registered = kindsByName.get(kind.name);

    if (registered && registered !== kind) {
      throw new Error(`botframework-webchat: two entity kinds are named "${kind.name}"`);
    }

    if (!registered) {
      kindsByName.set(kind.name, kind);
      entitiesByKind.set(kind, new Map());

      kind.keyed
        ? Object.entries(kind.on).forEach(([type, idOf]) =>
            targetsByType.set(type, [...(targetsByType.get(type) ?? []), { idOf, kind }])
          )
        : kind.on
          ? kind.on.forEach(type => rootKindsByType.set(type, [...(rootKindsByType.get(type) ?? []), kind]))
          : unlistedKinds.push(kind);
    }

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

  /** Reduces the action on one entity. An action that changes an entity nobody created creates it. */
  const reduceAt = (kind: EntityKind, id: EntityId, action: EntityAction, changed: Set<Entity>): void => {
    const entities = entitiesByKind.get(kind);
    const entity = entities.get(id);
    const state = entity ? entity.state : getInitialEntityState(kind);
    const nextState = reduceEntity(kind, id, state, action);

    if (Object.is(nextState, state)) {
      return;
    }

    if (entity) {
      entity.state = nextState;
      changed.add(entity);
      releaseIfUnused(kind, id, entity);
    } else {
      entities.set(id, { listeners: new Set(), state: nextState });
    }
  };

  const reduce = (fn: () => void): void => {
    reducing = true;

    try {
      fn();
    } finally {
      reducing = false;
    }
  };

  const dispatchAt = <T extends EntityAction>(node: ScopeNode, action: T): T => {
    if (reducing) {
      throw new Error('botframework-webchat: reducers may not dispatch actions');
    }

    // The reducers get the prepared action; listeners and the caller get it as dispatched.
    const prepared = prepareAction(action, deps);
    const changed = new Set<Entity>();
    let stopped = false;

    // At the target: the entity that each subscribed keyed kind says the action addresses, and no other.
    reduce(() =>
      targetsByType.get(prepared.type)?.forEach(({ idOf, kind }) => {
        const id = idOf(prepared);

        typeof id === 'string' && reduceAt(kind, id, prepared, changed);
      })
    );

    // Bubbling: from the scope it was dispatched at up to the root, unless a listener stops it.
    for (let scope = node; scope !== root && !stopped; scope = scope.parent) {
      stopped = runListeners(scope, action);
    }

    // At the root: the kinds subscribed to the type, and the ones that subscribe to everything.
    stopped ||
      reduce(() =>
        [...(rootKindsByType.get(prepared.type) ?? []), ...unlistedKinds].forEach(kind =>
          reduceAt(kind, undefined, prepared, changed)
        )
      );

    // After every reducer, so a listener reading another kind sees it after this action too. Entities that changed at
    // the target are notified even if a scope stopped the action.
    changed.forEach(({ listeners }) => listeners.forEach(listener => listener()));
    stopped || runListeners(root, action);

    return action;
  };

  const toScope = (node: ScopeNode): ActionScope =>
    Object.freeze({
      createScope: () => toScope({ listenings: new Set(), parent: node }),
      dispatch: <T extends EntityAction>(action: T): T => dispatchAt(node, action),
      listen: (match: ActionMatch, listener: ActionListener) => {
        const listening = Object.freeze({ listener, matches: toPredicate(match) });

        node.listenings.add(listening);

        return () => {
          node.listenings.delete(listening);
        };
      }
    });

  const rootScope = toScope(root);

  kinds.forEach(register);

  return Object.freeze({
    ...rootScope,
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
    subscribeAction: listener =>
      rootScope.listen(
        () => true,
        action => listener(action)
      )
  });
}
