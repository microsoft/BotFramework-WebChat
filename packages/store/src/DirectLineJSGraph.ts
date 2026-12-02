import { Graph, type GraphController } from '@msinternal/botframework-webchat-store-graph';
import type { Subscription } from 'iter-fest';
import { is, parse } from 'valibot';
import {
  DIRECTLINEJS_CONNECTION_STATUS_ENDED,
  DIRECTLINEJS_CONNECTION_STATUS_FAILED_TO_CONNECT,
  directLineJSConnectionSchema,
  type DirectLineJSConnection
} from './external/DirectLineJSConnection.ts';
import { connectionStatusSchema, type ConnectionStatus } from './schema/connectionStatus.ts';
import { conversationNodeSchema, defaultConversationNode, type ConversationNode } from './schema/conversationNode.ts';
import {
  CONVERSATION_CONNECTION_STATUS_PROPERTY,
  CONVERSATION_REFERENCE_GRAMMAR_ID_PROPERTY,
  CONVERSATION_SINGLETON_ID
} from './wellKnownURN.ts';

function updateConversationNode(
  controller: GraphController,
  updater: (node: ConversationNode) => ConversationNode
): void {
  controller.edit(transaction => {
    transaction.upsert(CONVERSATION_SINGLETON_ID, node => {
      if (!node) {
        throw new Error('botframework-webchat: DirectLineJSGraph must have the default conversation node');
      }

      const conversationNode = node as unknown as ConversationNode;
      const nextNode: ConversationNode = updater(conversationNode);

      return nextNode === conversationNode ? conversationNode : parse(conversationNodeSchema, nextNode);
    });
  });
}

function setConversationConnectionStatus(
  controller: GraphController,
  connectionStatus: ConnectionStatus,
  referenceGrammarId: string | undefined
): void {
  return updateConversationNode(controller, node => {
    // eslint-disable-next-line security/detect-object-injection
    const [prevConnectionStatus] = node[CONVERSATION_CONNECTION_STATUS_PROPERTY];
    // eslint-disable-next-line security/detect-object-injection
    const prevReferenceGrammarId = node[CONVERSATION_REFERENCE_GRAMMAR_ID_PROPERTY]?.[0];

    if (prevConnectionStatus === connectionStatus && prevReferenceGrammarId === referenceGrammarId) {
      return node;
    }

    const { [CONVERSATION_REFERENCE_GRAMMAR_ID_PROPERTY]: _, ...nodeWithoutReferenceGrammarId } = node;

    return {
      ...nodeWithoutReferenceGrammarId,
      [CONVERSATION_CONNECTION_STATUS_PROPERTY]:
        prevConnectionStatus === connectionStatus
          ? // eslint-disable-next-line security/detect-object-injection
            node[CONVERSATION_CONNECTION_STATUS_PROPERTY]
          : Object.freeze([connectionStatus]),
      ...(referenceGrammarId
        ? {
            [CONVERSATION_REFERENCE_GRAMMAR_ID_PROPERTY]:
              prevReferenceGrammarId === referenceGrammarId
                ? // eslint-disable-next-line security/detect-object-injection
                  node[CONVERSATION_REFERENCE_GRAMMAR_ID_PROPERTY]
                : Object.freeze([referenceGrammarId])
          }
        : {})
    };
  });
}

class DirectLineJSGraph extends Graph {
  constructor(connection: DirectLineJSConnection) {
    if (!is(directLineJSConnectionSchema, connection)) {
      throw new TypeError('connection must be a DirectLineJS connection with "connectionStatus$" observable');
    }

    let startController: GraphController | undefined;
    let startSubscription: Subscription | undefined;

    super({
      start: controller => {
        startController = controller;

        controller.edit(transaction => transaction.upsert(CONVERSATION_SINGLETON_ID, () => defaultConversationNode));

        // DirectLineJS may emit synchronously on subscribe, which is before super() returns, so "this" is not accessible.
        const handleConnectionStatusChange = (connectionStatus: ConnectionStatus) =>
          setConversationConnectionStatus(controller, connectionStatus, connection.referenceGrammarId);

        startSubscription = connection.connectionStatus$.subscribe({
          complete: () => handleConnectionStatusChange(DIRECTLINEJS_CONNECTION_STATUS_ENDED),
          error: () => handleConnectionStatusChange(DIRECTLINEJS_CONNECTION_STATUS_FAILED_TO_CONNECT),
          // Unknown connection status are ignored.
          next: (connectionStatus: number) =>
            is(connectionStatusSchema, connectionStatus) && handleConnectionStatusChange(connectionStatus)
        });
      }
    });

    if (!startController) {
      throw new Error('botframework-webchat: Graph must call start() before end of DirectLineJSGraph.constructor');
    }

    this.#subscription = startSubscription;
  }

  #subscription: Subscription | undefined;

  /** Unsubscribes from `connectionStatus$` of the connection. The graph will no longer be updated. */
  close(): void {
    this.#subscription?.unsubscribe();
    this.#subscription = undefined;
  }

  getConversationNode(): ConversationNode {
    const conversationNode = this.queryByIdentifier(CONVERSATION_SINGLETON_ID);

    if (!conversationNode) {
      throw new Error('botframework-webchat: DirectLineJSGraph must have the default conversation node');
    }

    return conversationNode as unknown as ConversationNode;
  }
}

export default DirectLineJSGraph;
export type { ConnectionStatus, DirectLineJSConnection };
