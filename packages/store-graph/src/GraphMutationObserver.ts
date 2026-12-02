import { instance, object, optional, parse, pipe, readonly, set, type InferInput } from 'valibot';
import Graph, { observeGraph } from './Graph.ts';
import { identifierSchema, type NodeIdentifier } from './node/NodeIdentifier.ts';
import FrozenSet from './structure/FrozenSet.ts';

type GraphMutationCallback = (affectedNodeIds: ReadonlySet<NodeIdentifier>, observer: GraphMutationObserver) => void;

const graphSchema = instance(Graph, 'graph must be an instance of Graph');

const graphMutationObserverInitSchema = pipe(
  object({
    identifierList: optional(pipe(set(identifierSchema, 'identifierList must be a Set of identifiers'), readonly()))
  }),
  readonly()
);

type GraphMutationObserverInit = InferInput<typeof graphMutationObserverInitSchema>;

/** Returns IDs in both sets, iterates the smaller set. */
function intersect(
  affectedNodeIds: ReadonlySet<NodeIdentifier>,
  observedIds: ReadonlySet<NodeIdentifier>
): FrozenSet<NodeIdentifier> {
  const [smaller, larger] =
    affectedNodeIds.size <= observedIds.size ? [affectedNodeIds, observedIds] : [observedIds, affectedNodeIds];

  return new FrozenSet(Array.from(smaller).filter(id => larger.has(id)));
}

/**
 * Observes changes of one or more graphs, modeled after `MutationObserver`.
 *
 * The callback is called synchronously on every successful commit, after all listeners added via `Graph.subscribe()`.
 */
class GraphMutationObserver {
  constructor(callback: GraphMutationCallback) {
    if (typeof callback !== 'function') {
      throw new TypeError('callback must be a function');
    }

    this.#callback = callback;

    Object.freeze(this);
  }

  readonly #callback: GraphMutationCallback;
  /** Key is the graph being observed, value is the function to stop observing it. */
  readonly #unobserveByGraph: Map<Graph, () => void> = new Map();

  /**
   * Stops observing all graphs. The callback will not be called until `observe()` is called again.
   */
  disconnect(): void {
    for (const unobserve of this.#unobserveByGraph.values()) {
      unobserve();
    }

    this.#unobserveByGraph.clear();
  }

  /**
   * Starts observing the graph. If the graph is already being observed, options are replaced.
   *
   * When `init.identifierList` is set, the callback is only called if any of the identifiers are affected, with IDs
   * which are both affected and in the list. Identifiers can be `@id` or alternate identifiers (`identifier`
   * property) of nodes. Otherwise, the callback is called with all affected IDs.
   *
   * The `identifierList` is copied, changes to it after `observe()` returns are not observed.
   */
  observe(graph: Graph, init?: GraphMutationObserverInit | undefined): void {
    const safeGraph = parse(graphSchema, graph);

    const { identifierList } = parse(graphMutationObserverInitSchema, init ?? {});

    const observedIds = identifierList && new FrozenSet(identifierList);

    this.#unobserveByGraph.get(safeGraph)?.();

    this.#unobserveByGraph.set(
      safeGraph,
      observeGraph(safeGraph, affectedNodeIds => {
        const ids = observedIds ? intersect(affectedNodeIds, observedIds) : affectedNodeIds;

        ids.size && this.#callback(ids, this);
      })
    );
  }
}

export default GraphMutationObserver;
export type { GraphMutationCallback, GraphMutationObserverInit };
