import assert from 'node:assert';
import { mock, type Mock } from 'node:test';
import { Graph, type GraphController, type GraphListener } from '../index.ts';

function createGraphAndController(): {
  readonly controller: GraphController;
  readonly graph: Graph;
  readonly onUpdate: Mock<GraphListener>;
} {
  let controller: GraphController | undefined;
  const graph = new Graph({
    start(c) {
      controller = c;
    }
  });

  assert(controller);

  const onUpdate = mock.fn<GraphListener>();

  graph.subscribe(onUpdate);

  return Object.freeze({ controller: controller as GraphController, onUpdate, graph });
}

export default createGraphAndController;
