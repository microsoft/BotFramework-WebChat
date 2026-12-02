/** The ID of an entity (a notification ID, a user ID), or `undefined` for a kind that has a single entity. */
type EntityId = string | undefined;

type EntityAction = { readonly meta?: object | undefined; readonly payload?: any; readonly type: string };

/**
 * A reducer in use, listed as it is. Nothing arranges kinds into a tree: each entity of a kind is a state instance of its
 * own, created on demand.
 *
 * A kind lists the action types it subscribes to: its reducer receives nothing else.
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
      /**
       * The action types the kind subscribes to, each with the entity the action addresses. The action reaches that
       * entity first, and only that entity reduces it.
       */
      readonly on: Readonly<Record<string, (action: any) => string | undefined>>;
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
      /**
       * The action types the kind reduces when they reach the root. Without it, the kind reduces every action that
       * reaches the root, as a Redux reducer does.
       */
      readonly on?: readonly string[] | undefined;
      readonly reducer: (state: TEntity | undefined, action: any) => TEntity;
    };

/** What a listener can do with the action it got, as with a DOM event. */
type ActionEvent = {
  /** The action goes no further: the listeners of this node still run, the next nodes (and the root) do not. */
  readonly stopPropagation: () => void;
};

type ActionListener = (action: EntityAction, event: ActionEvent) => void;

/** An action type, a list of them, or a predicate (as `take()` accepts). */
type ActionMatch = string | readonly string[] | ((action: EntityAction) => boolean);

/**
 * A node actions are dispatched at and propagate through: the root (the conversation) or a scope under it (a surface
 * of the render tree, e.g. the send box).
 */
type ActionScope = {
  /** A scope under this one: actions dispatched at it propagate to this one. */
  readonly createScope: () => ActionScope;
  /**
   * Dispatches the action at this node. It reaches the entities it addresses first, then this node and its parents up
   * to the root, unless a listener stops it. Returns the action as dispatched.
   */
  readonly dispatch: <T extends EntityAction>(action: T) => T;
  /** Listens to the actions that reach this node and match. Returns the unsubscribe function. */
  readonly listen: (match: ActionMatch, listener: ActionListener) => () => void;
};

/** The entity states, and the root scope: the conversation. */
type EntityStates = ActionScope & {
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
  /** Calls the listener with every action that reaches the root, after the kinds reduced it (the saga channel). */
  readonly subscribeAction: (listener: (action: EntityAction) => void) => () => void;
};

export type { ActionEvent, ActionListener, ActionMatch, ActionScope, EntityAction, EntityId, EntityKind, EntityStates };
