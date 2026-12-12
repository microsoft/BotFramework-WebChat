import type { NodeIdentifier } from '../node/NodeIdentifier.ts';

/** Calls the listener, errors thrown are rethrown asynchronously so other listeners are still called. */
export default function callListener(
  listener: (affectedNodeIds: ReadonlySet<NodeIdentifier>) => void,
  affectedNodeIds: ReadonlySet<NodeIdentifier>
): void {
  try {
    listener(affectedNodeIds);
  } catch (error) {
    queueMicrotask(() => {
      throw error;
    });
  }
}
