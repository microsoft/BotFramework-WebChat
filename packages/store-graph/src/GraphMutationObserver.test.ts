import { scenario } from '@testduet/given-when-then';
import { expect } from 'expect';
import NodeTest from 'node:test';
import Graph, { type GraphController } from './Graph.ts';
import GraphMutationObserver from './GraphMutationObserver.ts';

function createGraph() {
  let controller: GraphController | undefined;

  const graph = new Graph({
    start(nextController) {
      controller = nextController;
    }
  });

  if (!controller) {
    throw new Error('Controller should be set after start');
  }

  controller.edit(transaction => {
    transaction.upsert('_:m-1', () => ({
      '@id': '_:m-1',
      '@type': new Set(['Message']),
      identifier: new Set(['urn:x-message:1' as const]),
      text: ['Hello']
    }));

    transaction.upsert('_:m-2', () => ({ '@id': '_:m-2', '@type': new Set(['Message']), text: ['World'] }));
  });

  return { controller, graph };
}

function createObservedGraph(init?: { identifierList?: Set<string> | undefined } | undefined) {
  const { controller, graph } = createGraph();
  const calls: string[][] = [];
  const observer = new GraphMutationObserver(affectedNodeIds => calls.push(Array.from(affectedNodeIds).sort()));

  observer.observe(graph, init as Parameters<GraphMutationObserver['observe']>[1]);

  return { calls, controller, graph, observer };
}

function updateText(controller: GraphController, id: '_:m-1' | '_:m-2', text: string) {
  controller.edit(transaction => transaction.upsert(id, node => ({ ...node!, text: [text] })));
}

scenario(
  'GraphMutationObserver',
  bdd => {
    bdd
      .given('an observer observing a graph without identifierList', () => createObservedGraph())
      .when('a node is upserted', ({ controller }) => updateText(controller, '_:m-2', 'Aloha'))
      .then('should call with all affected IDs synchronously', ({ calls }) => expect(calls).toEqual([['_:m-2']]));

    bdd
      .given('an observer observing a graph with identifierList of @id', () =>
        createObservedGraph({ identifierList: new Set(['_:m-1']) })
      )
      .when('the observed node and another node are upserted separately', ({ controller }) => {
        updateText(controller, '_:m-2', 'Aloha');
        updateText(controller, '_:m-1', 'Aloha');
      })
      .then('should only call for the observed node', ({ calls }) => expect(calls).toEqual([['_:m-1']]));

    bdd
      .given('an observer observing a graph with identifierList of alternate identifier', () =>
        createObservedGraph({ identifierList: new Set(['urn:x-message:1']) })
      )
      .when('the node with the alternate identifier is upserted', ({ controller }) =>
        updateText(controller, '_:m-1', 'Aloha')
      )
      .then('should call with the alternate identifier', ({ calls }) => expect(calls).toEqual([['urn:x-message:1']]));

    bdd
      .given('an observer observing a graph with identifierList of alternate identifier', () =>
        createObservedGraph({ identifierList: new Set(['urn:x-message:1']) })
      )
      .when('the alternate identifier is removed from the node', ({ controller }) =>
        controller.edit(transaction =>
          transaction.upsert('_:m-1', node => ({ ...node!, identifier: new Set<`urn:${string}`>() }))
        )
      )
      .then('should call with the removed alternate identifier', ({ calls }) =>
        expect(calls).toEqual([['urn:x-message:1']])
      );

    bdd
      .given('an observer observing a graph with identifierList of a non-existing identifier', () =>
        createObservedGraph({ identifierList: new Set(['urn:x-message:2']) })
      )
      .when('the alternate identifier is added to a node', ({ controller }) =>
        controller.edit(transaction =>
          transaction.upsert('_:m-2', node => ({ ...node!, identifier: new Set(['urn:x-message:2' as const]) }))
        )
      )
      .then('should call with the added alternate identifier', ({ calls }) =>
        expect(calls).toEqual([['urn:x-message:2']])
      );

    bdd
      .given('an observer observing a graph with identifierList', () => {
        const identifierList = new Set(['_:m-1']);

        return { ...createObservedGraph({ identifierList }), identifierList };
      })
      .when(
        'the identifierList is modified after observe() and the added node is upserted',
        ({ controller, identifierList }) => {
          identifierList.add('_:m-2');
          updateText(controller, '_:m-2', 'Aloha');
        }
      )
      .then('should not call', ({ calls }) => expect(calls).toEqual([]));

    bdd
      .given('an observer observing a graph', () => createObservedGraph({ identifierList: new Set(['_:m-1']) }))
      .when('observe() is called again on the same graph with different options', ({ controller, graph, observer }) => {
        observer.observe(graph, { identifierList: new Set(['_:m-2']) });
        updateText(controller, '_:m-1', 'Aloha');
        updateText(controller, '_:m-2', 'Aloha');
      })
      .then('should replace the options and call once', ({ calls }) => expect(calls).toEqual([['_:m-2']]));

    bdd
      .given('an observer observing two graphs', () => {
        const { calls, controller, observer } = createObservedGraph();
        const { controller: controller2, graph: graph2 } = createGraph();

        observer.observe(graph2);

        return { calls, controller, controller2 };
      })
      .when('both graphs are changed', ({ controller, controller2 }) => {
        updateText(controller, '_:m-1', 'Aloha');
        updateText(controller2, '_:m-2', 'Aloha');
      })
      .then('should call for both graphs', ({ calls }) =>
        expect(calls).toEqual([['_:m-1', 'urn:x-message:1'], ['_:m-2']])
      );

    bdd
      .given('an observer observing a graph', () => createObservedGraph())
      .when('disconnect() is called and a node is upserted', ({ controller, observer }) => {
        observer.disconnect();
        updateText(controller, '_:m-1', 'Aloha');
      })
      .then('should not call', ({ calls }) => expect(calls).toEqual([]));

    bdd
      .given('a disconnected observer', () => {
        const result = createObservedGraph();

        result.observer.disconnect();

        return result;
      })
      .when('observe() is called again and a node is upserted', ({ controller, graph, observer }) => {
        observer.observe(graph);
        updateText(controller, '_:m-1', 'Aloha');
      })
      .then('should call', ({ calls }) => expect(calls).toEqual([['_:m-1', 'urn:x-message:1']]));

    bdd
      .given('a graph with a listener and an observer which are called in order', () => {
        const { controller, graph } = createGraph();
        const calls: string[] = [];

        new GraphMutationObserver(() => calls.push('observer')).observe(graph);
        graph.subscribe(() => calls.push('listener'));

        return { calls, controller };
      })
      .when('a node is upserted', ({ controller }) => updateText(controller, '_:m-1', 'Aloha'))
      .then('should call the observer after the listener synchronously', ({ calls }) =>
        expect(calls).toEqual(['listener', 'observer'])
      );

    bdd
      .given('an observer which observes the graph', () => {
        const { controller, graph } = createGraph();
        const received: unknown[] = [];
        const observer = new GraphMutationObserver((_, receivedObserver) => received.push(receivedObserver));

        observer.observe(graph);

        return { controller, observer, received };
      })
      .when('a node is upserted', ({ controller }) => updateText(controller, '_:m-1', 'Aloha'))
      .then('should pass the observer as the second argument', ({ observer, received }) =>
        expect(received).toEqual([observer])
      );

    bdd
      .given('two observers where the first disconnects the second during callback', () => {
        const { controller, graph } = createGraph();
        const calls: string[] = [];
        // eslint-disable-next-line prefer-const
        let second: GraphMutationObserver;

        new GraphMutationObserver(() => {
          calls.push('first');
          second.disconnect();
        }).observe(graph);

        second = new GraphMutationObserver(() => calls.push('second'));
        second.observe(graph);

        return { calls, controller };
      })
      .when('a node is upserted', ({ controller }) => updateText(controller, '_:m-1', 'Aloha'))
      .then('should not call the disconnected observer', ({ calls }) => expect(calls).toEqual(['first']));

    bdd
      .given('an observer which observes the graph again with a new observer during callback', () => {
        const { controller, graph } = createGraph();
        const calls: string[] = [];
        const late = new GraphMutationObserver(() => calls.push('late'));

        new GraphMutationObserver(() => {
          calls.push('first');
          late.observe(graph);
        }).observe(graph);

        return { calls, controller };
      })
      .when('a node is upserted', ({ controller }) => updateText(controller, '_:m-1', 'Aloha'))
      .then('should not call the observer added during notification', ({ calls }) => expect(calls).toEqual(['first']));

    bdd
      .given('an observer which edits the graph during callback', () => {
        const { controller, graph } = createGraph();
        const calls: string[][] = [];

        new GraphMutationObserver(affectedNodeIds => {
          calls.push(Array.from(affectedNodeIds).sort());
          affectedNodeIds.has('_:m-1') && updateText(controller, '_:m-2', 'Aloha');
        }).observe(graph);

        return { calls, controller };
      })
      .when('a node is upserted', ({ controller }) => updateText(controller, '_:m-1', 'Aloha'))
      .then('should call again for the nested edit', ({ calls }) =>
        expect(calls).toEqual([['_:m-1', 'urn:x-message:1'], ['_:m-2']])
      );

    bdd
      .given('an observer observing a graph with identifierList', () => {
        const { controller, graph } = createGraph();
        const received: ReadonlySet<string>[] = [];

        new GraphMutationObserver(affectedNodeIds => received.push(affectedNodeIds)).observe(graph, {
          identifierList: new Set(['_:m-1'])
        });

        return { controller, received };
      })
      .when('a node is upserted', ({ controller }) => updateText(controller, '_:m-1', 'Aloha'))
      .then('should call with read-only IDs', ({ received }) =>
        expect(() => (received[0] as Set<string>).add('_:m-2')).toThrow(TypeError)
      );

    bdd
      .given('an observer observing one node in a graph', () =>
        createObservedGraph({ identifierList: new Set(['_:m-2']) })
      )
      .when('a transaction affects more nodes than observed', ({ controller }) =>
        controller.edit(transaction => {
          for (let index = 3; index < 10; index++) {
            const id = `_:m-${index}` as const;

            transaction.upsert(id, () => ({ '@id': id, '@type': new Set(['Message']) }));
          }

          transaction.upsert('_:m-2', node => ({ ...node!, text: ['Aloha'] }));
        })
      )
      .then('should call with the observed node only', ({ calls }) => expect(calls).toEqual([['_:m-2']]));

    bdd
      .given('observers with and without identifierList registered in interleaving order', () => {
        const { controller, graph } = createGraph();
        const calls: string[] = [];

        new GraphMutationObserver(() => calls.push('1: m-1')).observe(graph, { identifierList: new Set(['_:m-1']) });
        new GraphMutationObserver(() => calls.push('2: all')).observe(graph);
        new GraphMutationObserver(() => calls.push('3: m-2')).observe(graph, { identifierList: new Set(['_:m-2']) });
        new GraphMutationObserver(() => calls.push('4: m-1')).observe(graph, {
          identifierList: new Set(['_:m-1', 'urn:x-message:1'])
        });

        return { calls, controller };
      })
      .when('a node is upserted', ({ controller }) => updateText(controller, '_:m-1', 'Aloha'))
      .then('should call interested observers in order of registration', ({ calls }) =>
        expect(calls).toEqual(['1: m-1', '2: all', '4: m-1'])
      );

    bdd
      .given('two observers observing the same identifier', () => {
        const { controller, graph } = createGraph();
        const calls: string[] = [];
        const first = new GraphMutationObserver(() => calls.push('first'));

        first.observe(graph, { identifierList: new Set(['_:m-1']) });
        new GraphMutationObserver(() => calls.push('second')).observe(graph, { identifierList: new Set(['_:m-1']) });

        return { calls, controller, first };
      })
      .when('the first observer disconnects and a node is upserted', ({ controller, first }) => {
        first.disconnect();
        first.disconnect();
        updateText(controller, '_:m-1', 'Aloha');
      })
      .then('should still call the second observer', ({ calls }) => expect(calls).toEqual(['second']));

    bdd
      .given('nothing', () => undefined)
      .when('constructed with a non-function callback', () => () => new GraphMutationObserver('abc' as never))
      .then('should throw', (_, construct) => expect(construct).toThrow(TypeError));

    bdd
      .given('an observer', () => new GraphMutationObserver(() => undefined))
      .when('observe() is called with invalid arguments', observer => [
        () => observer.observe({} as never),
        () => observer.observe(createGraph().graph, { identifierList: new Set(['not an identifier']) } as never),
        () => observer.observe(createGraph().graph, { identifierList: ['_:m-1'] } as never)
      ])
      .then('should throw', (_, observers) => {
        for (const observe of observers) {
          expect(observe).toThrow();
        }
      });
  },
  NodeTest
);
