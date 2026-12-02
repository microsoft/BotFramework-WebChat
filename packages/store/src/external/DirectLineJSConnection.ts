import type { SubscriberFunction } from 'iter-fest';
import { function_, looseObject, string, undefinedable } from 'valibot';

/** Values of `ConnectionStatus` enum in DirectLineJS. */
const DIRECTLINEJS_CONNECTION_STATUS_IDLE = 1;
const DIRECTLINEJS_CONNECTION_STATUS_ERROR = 4;

const directLineJSConnectionSchema = looseObject({
  connectionStatus$: looseObject({ subscribe: function_() }),
  referenceGrammarId: undefinedable(string())
});

/** Subset of DirectLineJS connection used by `DirectLineJSGraph`, validated at runtime. */
type DirectLineJSConnection = {
  readonly connectionStatus$: {
    subscribe: SubscriberFunction<number>;
  };

  get referenceGrammarId(): string | undefined;
};

export {
  DIRECTLINEJS_CONNECTION_STATUS_ERROR,
  DIRECTLINEJS_CONNECTION_STATUS_IDLE,
  directLineJSConnectionSchema,
  type DirectLineJSConnection
};
