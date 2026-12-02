import { reactNode, validateProps, type InferReactProps } from '@msinternal/botframework-webchat-react-valibot';
import { DirectLineJSGraph } from '@msinternal/botframework-webchat-store';
import React, { memo, useEffect, useMemo } from 'react';
import { is, object, optional, pipe, readonly, unknown } from 'valibot';
import Graph2Context from './Graph2Context.ts';
import getConnectivityStatusStore from './private/getConnectivityStatusStore.ts';

const graph2ProviderPropsSchema = pipe(
  object({
    children: optional(reactNode()),
    directLineJSConnection: unknown()
  }),
  readonly()
);

type Graph2ProviderProps = InferReactProps<typeof graph2ProviderPropsSchema>;

/**
 * Graphs are shared per connection and closed when no longer mounted.
 *
 * Strict Mode renders twice and unmounts and mounts again right after the first mount, synchronously. Constructing a graph
 * subscribes to the connection, so rendering again reuses the graph of the same connection. Closing the graph cannot be
 * undone, so unmounting closes in a microtask, and mounting again with the same graph cancels it.
 */
const graphByConnection = new WeakMap<object, DirectLineJSGraph>();
const numMountedByGraph = new Map<DirectLineJSGraph, number>();

function getOrCreateGraph(connection: unknown): DirectLineJSGraph {
  const existingGraph = is(object({}), connection) ? graphByConnection.get(connection) : undefined;

  if (existingGraph) {
    return existingGraph;
  }

  const graph = new DirectLineJSGraph(connection as any);

  graphByConnection.set(connection as object, graph);

  // Connectivity status depends on history, start tracking as soon as the graph is created.
  getConnectivityStatusStore(graph);

  return graph;
}

function mountGraph(connection: unknown, graph: DirectLineJSGraph): () => void {
  numMountedByGraph.set(graph, (numMountedByGraph.get(graph) || 0) + 1);

  return () => {
    numMountedByGraph.set(graph, (numMountedByGraph.get(graph) || 1) - 1);

    queueMicrotask(() => {
      if (numMountedByGraph.get(graph) === 0) {
        numMountedByGraph.delete(graph);
        is(object({}), connection) &&
          graphByConnection.get(connection) === graph &&
          graphByConnection.delete(connection);
        graph.close();
      }
    });
  };
}

const Graph2Provider = (props: Graph2ProviderProps) => {
  const { children, directLineJSConnection } = validateProps(graph2ProviderPropsSchema, props);

  const graph = useMemo(() => getOrCreateGraph(directLineJSConnection), [directLineJSConnection]);
  const context = useMemo(() => Object.freeze({ graph }), [graph]);

  useEffect(() => mountGraph(directLineJSConnection, graph), [directLineJSConnection, graph]);

  return <Graph2Context.Provider value={context}>{children}</Graph2Context.Provider>;
};

Graph2Provider.displayName = 'Graph2Provider';

export default memo(Graph2Provider);
export { type Graph2ProviderProps };
