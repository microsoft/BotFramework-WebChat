import type { DirectLineJSGraph } from '@msinternal/botframework-webchat-store';

// DirectLineJS connection status.
const CONNECTING = 1;
const ONLINE = 2;
const UNINITIALIZED = 0;

type ConnectivityStatus = 'connected' | 'error' | 'reconnected' | 'reconnecting' | 'uninitialized';

type ConnectivityStatusStore = {
  readonly getSnapshot: () => ConnectivityStatus;
  readonly subscribe: (onStoreChange: () => void) => () => void;
};

/**
 * Same as the `connectivityStatus` reducer in Redux, but from the connection status in the graph.
 *
 * Connecting is "uninitialized" until connected, then "reconnecting". Online is "connected", or "reconnected" after
 * "reconnecting". Everything else (expired token, failed to connect, and ended) is "error".
 */
function reduceConnectivityStatus(state: ConnectivityStatus, connectionStatus: number): ConnectivityStatus {
  switch (connectionStatus) {
    case UNINITIALIZED:
      return state;

    case CONNECTING:
      return state === 'uninitialized' ? state : 'reconnecting';

    case ONLINE:
      return state === 'reconnecting' ? 'reconnected' : 'connected';

    default:
      return 'error';
  }
}

function getConnectionStatus(graph: DirectLineJSGraph): number {
  return graph.getConversationNode()['urn:microsoft:botFramework:webChat:connectionStatus'][0];
}

function createConnectivityStatusStore(graph: DirectLineJSGraph): ConnectivityStatusStore {
  const listeners = new Set<() => void>();
  let state = reduceConnectivityStatus('uninitialized', getConnectionStatus(graph));

  // Connectivity status depends on history, it must be tracked from the start of the graph, not from the first subscriber.
  graph.subscribe(affectedNodeIds => {
    if (affectedNodeIds.has('_:conversation')) {
      const nextState = reduceConnectivityStatus(state, getConnectionStatus(graph));

      if (nextState !== state) {
        state = nextState;

        for (const listener of listeners) {
          listener();
        }
      }
    }
  });

  return Object.freeze({
    getSnapshot: () => state,
    subscribe: (onStoreChange: () => void) => {
      listeners.add(onStoreChange);

      return () => {
        listeners.delete(onStoreChange);
      };
    }
  });
}

const storeByGraph = new WeakMap<DirectLineJSGraph, ConnectivityStatusStore>();

function getConnectivityStatusStore(graph: DirectLineJSGraph): ConnectivityStatusStore {
  let store = storeByGraph.get(graph);

  if (!store) {
    store = createConnectivityStatusStore(graph);

    storeByGraph.set(graph, store);
  }

  return store;
}

export default getConnectivityStatusStore;
export { type ConnectivityStatus, type ConnectivityStatusStore };
