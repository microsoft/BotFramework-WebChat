import {
  nodeIdentifierSchema,
  nodeReferenceSchema,
  nodeSchema
} from '@msinternal/botframework-webchat-store-graph/valibot.js';
import {
  exactOptional,
  literal,
  maxSize,
  minSize,
  optional,
  parse,
  pipe,
  readonly,
  set,
  strictObject,
  string,
  tuple,
  undefined_,
  type InferOutput
} from 'valibot';
import {
  CONVERSATION_CONNECTION_STATUS_PROPERTY,
  CONVERSATION_REFERENCE_GRAMMAR_ID_PROPERTY,
  CONVERSATION_SINGLETON_ID
} from '../wellKnownURN.ts';
import { connectionStatusSchema } from './connectionStatus.ts';

const conversationNodeSchema = strictObject({
  '@context': optional(undefined_('Does not support @context')),
  '@id': literal(CONVERSATION_SINGLETON_ID),
  '@type': pipe(set(literal('Conversation')), maxSize(1), minSize(1)),
  hasPart: optional(pipe(set(nodeReferenceSchema), readonly())),
  identifier: optional(pipe(set(nodeIdentifierSchema), readonly())),
  isPartOf: optional(pipe(set(nodeReferenceSchema), readonly())),
  /**
   * Connection health of the conversation:
   *
   * - `false` if the connection is not established, or being disconnected
   * - `true` if the connection is healthy
   * - `"connecting"` if it is connecting or reconnecting
   */
  [CONVERSATION_CONNECTION_STATUS_PROPERTY]: pipe(tuple([connectionStatusSchema]), readonly()),
  [CONVERSATION_REFERENCE_GRAMMAR_ID_PROPERTY]: pipe(exactOptional(pipe(tuple([string()]), readonly())), readonly())
});

const defaultConversationNode = parse(
  conversationNodeSchema,
  parse(nodeSchema, {
    '@id': CONVERSATION_SINGLETON_ID,
    '@type': new Set(['Conversation']),
    [CONVERSATION_CONNECTION_STATUS_PROPERTY]: [false]
  })
) satisfies ConversationNode;

type ConversationNode = InferOutput<typeof conversationNodeSchema>;

export { conversationNodeSchema, defaultConversationNode, type ConversationNode };
