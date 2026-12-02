import { boolean, literal, union, type InferOutput } from 'valibot';

const connectionStatusSchema = union([boolean(), literal('connecting')]);

type ConnectionStatus = InferOutput<typeof connectionStatusSchema>;

export { connectionStatusSchema, type ConnectionStatus };
