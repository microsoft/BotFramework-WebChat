/** The ID of an entity (a notification ID, a user ID), or `undefined` for a kind that has a single entity. */
type EntityId = string | undefined;

type EntityAction = { readonly meta?: object | undefined; readonly payload?: any; readonly type: string };

/**
 * A reducer in use, listed as it is. Nothing arranges kinds into a tree: each entity of a kind is a state instance of its
 * own, created on demand.
 *
 * The reducers are typed for their own actions, but every action reaches them, as in Redux.
 */
type EntityKind<TEntity = any> =
  | {
      /**
       * The reducer keeps a record keyed by entity ID (`{ [id]: entity }`), e.g. `notifications`: each entity is an
       * instance of its own. The reducer must be entity-separable: the next state of an entity depends only on that entity
       * and the action.
       */
      readonly keyed: true;
      /** The name the sagas' selectors read the state by (`({ notifications }) => notifications`). */
      readonly name: string;
      readonly reducer: (
        state: Readonly<Record<string, TEntity>> | undefined,
        action: any
      ) => Readonly<Record<string, TEntity>>;
    }
  | {
      /** The kind has a single entity, with the ID `undefined`. */
      readonly keyed?: undefined;
      /** The name the sagas' selectors read the state by (`({ sendBoxValue }) => sendBoxValue`). */
      readonly name: string;
      readonly reducer: (state: TEntity | undefined, action: any) => TEntity;
    };

type EntityStates = {
  /**
   * Prepares the action, lets every kind reduce it, notifies the entities that changed, then the action listeners.
   * Returns the action as dispatched.
   */
  readonly dispatch: <T extends EntityAction>(action: T) => T;
  /** The IDs of the entities of a kind that exist: live, or retained because their state is not the initial one. */
  readonly getEntityIds: (kind: EntityKind) => readonly EntityId[];
  /** The kind registered under a name, if any. */
  readonly getKind: (name: string) => EntityKind | undefined;
  /** The state of an entity, or its initial state if nobody created it (`undefined` for a keyed kind). */
  readonly getState: <TEntity>(kind: EntityKind<TEntity>, id?: EntityId) => TEntity;
  /**
   * Subscribes to one entity. The first subscriber creates the instance (and registers a kind that was not listed); the
   * last unsubscribe releases it, keeping its state by entity ID unless it is the initial state.
   */
  readonly subscribe: (kind: EntityKind, id: EntityId, listener: () => void) => () => void;
  /** Calls the listener with every action as dispatched, after the kinds reduced it and the entities were notified. */
  readonly subscribeAction: (listener: (action: EntityAction) => void) => () => void;
};

export type { EntityAction, EntityId, EntityKind, EntityStates };
