import { picklist, type InferOutput } from 'valibot';

/**
 * Values of `ConnectionStatus` enum in DirectLineJS:
 *
 * - `0` Uninitialized
 * - `1` Connecting
 * - `2` Online
 * - `3` ExpiredToken
 * - `4` FailedToConnect
 * - `5` Ended
 */
// eslint-disable-next-line no-magic-numbers
const connectionStatusSchema = picklist([0, 1, 2, 3, 4, 5]);

type ConnectionStatus = InferOutput<typeof connectionStatusSchema>;

export { connectionStatusSchema, type ConnectionStatus };
