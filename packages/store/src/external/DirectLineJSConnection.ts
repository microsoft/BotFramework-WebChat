import type { Observer, Subscription } from 'iter-fest';
import { function_, looseObject, optional, string } from 'valibot';

/** Values of `ConnectionStatus` enum in DirectLineJS. */
const DIRECTLINEJS_CONNECTION_STATUS_FAILED_TO_CONNECT = 4;
const DIRECTLINEJS_CONNECTION_STATUS_ENDED = 5;

const directLineJSConnectionSchema = looseObject({
  connectionStatus$: looseObject({ subscribe: function_() }),
  referenceGrammarId: optional(string())
});

/** Subset of DirectLineJS connection used by `DirectLineJSGraph`, validated at runtime. */
type DirectLineJSConnection = {
  readonly connectionStatus$: {
    subscribe(observer: Observer<number>): Subscription;
  };

  readonly referenceGrammarId?: string | undefined;
};

export {
  DIRECTLINEJS_CONNECTION_STATUS_ENDED,
  DIRECTLINEJS_CONNECTION_STATUS_FAILED_TO_CONNECT,
  directLineJSConnectionSchema,
  type DirectLineJSConnection
};
