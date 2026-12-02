import type { SubscriberFunction } from 'iter-fest';
import { function_, looseObject } from 'valibot';

/** Values of `ConnectionStatus` enum in DirectLineJS, other values (e.g. `Uninitialized`, `Ended`) are treated as disconnected. */
const DIRECTLINEJS_CONNECTION_STATUS_CONNECTING = 1;
const DIRECTLINEJS_CONNECTION_STATUS_ONLINE = 2;

const directLineJSConnectionSchema = looseObject({
  connectionStatus$: looseObject({ subscribe: function_() })
});

/** Subset of DirectLineJS connection used by `DirectLineJSGraph`, validated at runtime. */
type DirectLineJSConnection = {
  readonly connectionStatus$: {
    subscribe: SubscriberFunction<number>;
  };
};

export {
  DIRECTLINEJS_CONNECTION_STATUS_CONNECTING,
  DIRECTLINEJS_CONNECTION_STATUS_ONLINE,
  directLineJSConnectionSchema,
  type DirectLineJSConnection
};
