import { Graph, type GraphController } from '@msinternal/botframework-webchat-store-graph';
import { is, parse } from 'valibot';
import {
  DIRECTLINEJS_CONNECTION_STATUS_CONNECTING,
  DIRECTLINEJS_CONNECTION_STATUS_ONLINE,
  directLineJSConnectionSchema,
  type DirectLineJSConnection
} from './external/DirectLineJSConnection.ts';
import type { ConnectionStatus } from './schema/connectionStatus.ts';
import { conversationNodeSchema, defaultConversationNode, type ConversationNode } from './schema/conversationNode.ts';
import {
  CONVERSATION_CONNECTION_STATUS_PROPERTY,
  CONVERSATION_REFERENCE_GRAMMAR_ID_PROPERTY,
  CONVERSATION_SINGLETON_ID
} from './wellKnownURN.ts';

class DirectLineJSGraph extends Graph {
  constructor(connection: DirectLineJSConnection) {
    if (!is(directLineJSConnectionSchema, connection)) {
      throw new TypeError('connection must be a DirectLineJS connection with "connectionStatus$" observable');
    }

    let startController: GraphController | undefined;

    super({
      start: controller => {
        startController = controller;

        controller.edit(transaction => transaction.upsert(CONVERSATION_SINGLETON_ID, () => defaultConversationNode));

        const handleConnectionStatusChange = (connectionStatus: ConnectionStatus) =>
          this.#setConversationConnectionStatus(connectionStatus, connection.referenceGrammarId);

        connection.connectionStatus$.subscribe({
          complete: () => handleConnectionStatusChange(false),
          error: () => handleConnectionStatusChange(false),
          next: (connectionStatus: number) =>
            handleConnectionStatusChange(
              connectionStatus === DIRECTLINEJS_CONNECTION_STATUS_ONLINE
                ? true
                : connectionStatus === DIRECTLINEJS_CONNECTION_STATUS_CONNECTING
                  ? 'connecting'
                  : false
            )
        });
      }
    });

    if (!startController) {
      throw new Error('botframework-webchat: Graph must call start() before end of DirectLineJSGraph.constructor');
    }

    this.#controller = startController;
  }

  #controller: GraphController = undefined as any;

  getConversationNode(): ConversationNode {
    const conversationNode = this.queryByIdentifier(CONVERSATION_SINGLETON_ID);

    if (!conversationNode) {
      throw new Error('botframework-webchat: DirectLineJSGraph must have the default conversation node');
    }

    return conversationNode as unknown as ConversationNode;
  }

  #updateConversationNode(updater: (node: ConversationNode) => ConversationNode) {
    this.#controller.edit(transaction => {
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

  #setConversationConnectionStatus(connectionStatus: ConnectionStatus, referenceGrammarId: string | undefined): void {
    return this.#updateConversationNode(node => {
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
        [CONVERSATION_CONNECTION_STATUS_PROPERTY]: Object.freeze([connectionStatus]),
        ...(referenceGrammarId
          ? { [CONVERSATION_REFERENCE_GRAMMAR_ID_PROPERTY]: Object.freeze([referenceGrammarId]) }
          : {})
      };
    });
  }
}

export default DirectLineJSGraph;
export type { ConnectionStatus, DirectLineJSConnection };
