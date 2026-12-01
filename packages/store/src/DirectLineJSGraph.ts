import { Graph, type GraphController } from '@msinternal/botframework-webchat-store-graph';
import { function_, looseObject, parse, pipe, readonly } from 'valibot';

const CONVERSATION_ID = '_:conversation';
const IS_CONNECTED = 'urn:microsoft:webchat:isConnected';

// Values of `ConnectionStatus` in `botframework-directlinejs`, other values mean not connected and not going to connect:
// `Uninitialized` (0), `ExpiredToken` (3), `FailedToConnect` (4), and `Ended` (5).
const CONNECTION_STATUS_CONNECTING = 1;
const CONNECTION_STATUS_ONLINE = 2;

type IsConnected = boolean | 'connecting';

type DirectLineJSConnectionStatusObserver = {
  readonly complete?: (() => void) | undefined;
  readonly error?: ((error: unknown) => void) | undefined;
  readonly next?: ((connectionStatus: number) => void) | undefined;
};

type DirectLineJSConnection = {
  readonly connectionStatus$: {
    subscribe(observer: DirectLineJSConnectionStatusObserver): unknown;
  };
};

const directLineJSConnectionSchema = pipe(
  looseObject(
    { connectionStatus$: looseObject({ subscribe: function_() }, '"connectionStatus$" must be an observable') },
    'connection must be a DirectLineJS connection'
  ),
  readonly()
);

function toIsConnected(connectionStatus: unknown): IsConnected {
  return connectionStatus === CONNECTION_STATUS_ONLINE
    ? true
    : connectionStatus === CONNECTION_STATUS_CONNECTING
      ? 'connecting'
      : false;
}

function setIsConnected(controller: GraphController, isConnected: IsConnected): void {
  controller.edit(transaction =>
    transaction.upsert(CONVERSATION_ID, node => ({
      '@id': CONVERSATION_ID,
      '@type': new Set(['Conversation']),
      ...node,
      [IS_CONNECTED]: [isConnected]
    }))
  );
}

/**
 * A graph of a conversation over DirectLineJS connection.
 *
 * - The conversation is the `Conversation` node with `@id` of `_:conversation`
 * - `urn:microsoft:webchat:isConnected` of the conversation reflects `connectionStatus$` of the connection: `true` if
 *   connected, `"connecting"` if connecting or reconnecting, otherwise, `false` if not connected and not going to connect
 */
class DirectLineJSGraph extends Graph {
  constructor(connection: DirectLineJSConnection) {
    // The parsed output is a copy, use the original connection so `subscribe()` is called with the original `this`.
    parse(directLineJSConnectionSchema, connection);

    super({
      start(controller) {
        let lastIsConnected: IsConnected = false;

        const handleIsConnected = (isConnected: IsConnected) => {
          if (isConnected !== lastIsConnected) {
            lastIsConnected = isConnected;

            setIsConnected(controller, isConnected);
          }
        };

        setIsConnected(controller, lastIsConnected);

        connection.connectionStatus$.subscribe({
          error: () => handleIsConnected(false),
          next: connectionStatus => handleIsConnected(toIsConnected(connectionStatus))
        });
      }
    });
  }
}

export default DirectLineJSGraph;
export type { DirectLineJSConnection, DirectLineJSConnectionStatusObserver };
