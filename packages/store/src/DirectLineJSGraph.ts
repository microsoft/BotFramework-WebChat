import { Graph, type GraphController } from '@msinternal/botframework-webchat-store-graph';
import { function_, is, looseObject } from 'valibot';

/** Values of `ConnectionStatus` enum in DirectLineJS, other values (e.g. `Uninitialized`, `Ended`) are treated as disconnected. */
const CONNECTING = 1;
const ONLINE = 2;

const CONNECTION_STATUS_PROPERTY = 'urn:microsoft:botframework:webchat:connectionStatus';
const CONVERSATION_ID = '_:conversation';

const directLineJSConnectionSchema = looseObject({
  connectionStatus$: looseObject({ subscribe: function_() })
});

type ConnectionStatusObserver = {
  readonly complete: () => void;
  readonly error: (error: unknown) => void;
  readonly next: (connectionStatus: number) => void;
};

/** Subset of DirectLineJS connection used by `DirectLineJSGraph`, validated at runtime. */
type DirectLineJSConnection = {
  readonly connectionStatus$: {
    subscribe(observer: ConnectionStatusObserver): unknown;
  };
};

/**
 * Connection health of the conversation:
 *
 * - `false` if the connection is not established, or being disconnected
 * - `true` if the connection is healthy
 * - `"connecting"` if it is connecting or reconnecting
 */
type ConnectionStatus = boolean | 'connecting';

function toConnectionStatus(connectionStatus: number): ConnectionStatus {
  return connectionStatus === ONLINE ? true : connectionStatus === CONNECTING ? 'connecting' : false;
}

function setConnectionStatus(controller: GraphController, connectionStatus: ConnectionStatus): void {
  controller.edit(transaction =>
    transaction.upsert(CONVERSATION_ID, node => ({
      ...node,
      '@id': CONVERSATION_ID,
      '@type': node?.['@type'] ?? new Set(['Conversation']),
      [CONNECTION_STATUS_PROPERTY]: Object.freeze([connectionStatus])
    }))
  );
}

class DirectLineJSGraph extends Graph {
  constructor(connection: DirectLineJSConnection) {
    if (!is(directLineJSConnectionSchema, connection)) {
      throw new TypeError('connection must be a DirectLineJS connection with "connectionStatus$" observable');
    }

    super({
      start(controller) {
        let lastConnectionStatus: ConnectionStatus = false;

        setConnectionStatus(controller, lastConnectionStatus);

        const handleConnectionStatus = (connectionStatus: ConnectionStatus) => {
          if (connectionStatus !== lastConnectionStatus) {
            lastConnectionStatus = connectionStatus;

            setConnectionStatus(controller, connectionStatus);
          }
        };

        connection.connectionStatus$.subscribe({
          complete: () => handleConnectionStatus(false),
          error: () => handleConnectionStatus(false),
          next: (connectionStatus: number) => handleConnectionStatus(toConnectionStatus(connectionStatus))
        });
      }
    });
  }
}

export default DirectLineJSGraph;
export type { ConnectionStatus, DirectLineJSConnection };
