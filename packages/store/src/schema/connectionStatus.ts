import { picklist, type InferOutput } from 'valibot';

// eslint-disable-next-line no-magic-numbers
const connectionStatusSchema = picklist([0, 1, 2, 3, 4]);

type ConnectionStatus = InferOutput<typeof connectionStatusSchema>;

export { connectionStatusSchema, type ConnectionStatus };
