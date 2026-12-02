import { scenario } from '@testduet/given-when-then';
import { expect } from 'expect';
import NodeTest from 'node:test';
import type { VettedNode } from './node/Node.ts';
import type { NodeIdentifier } from './node/NodeIdentifier.ts';
import Graph, { type GetSortedPartsInit, type GraphController, type GraphTransaction } from './Graph.ts';

function catchError(fn: () => void): unknown {
  try {
    fn();
  } catch (error) {
    return error;
  }

  return undefined;
}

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

  return { controller, graph };
}

/**
 * Returns sorted IDs of nodes which exist in both snapshots but are different objects.
 */
/**
 * Gets a deeply nested value by following the path of keys, returns `undefined` if not found.
 */
function getPath(value: unknown, ...keys: readonly (number | string)[]): unknown {
  return keys.reduce<unknown>(
    (current, key) => (current && typeof current === 'object' ? Reflect.get(current, key) : undefined),
    value
  );
}

function getChangedNodeIds(before: ReadonlyMap<string, unknown>, after: ReadonlyMap<string, unknown>): string[] {
  return Array.from(after)
    .filter(([id, node]) => before.has(id) && before.get(id) !== node)
    .map(([id]) => id)
    .sort();
}

function createGraphWithNodes() {
  const { controller, graph } = createGraph();

  controller.edit(transaction => {
    transaction.upsert('_:conversation', () => ({
      '@id': '_:conversation',
      '@type': new Set(['Conversation']),
      hasPart: new Set([{ '@id': '_:m-1' }, { '@id': '_:m-2' }])
    }));

    transaction.upsert('_:m-1', () => ({
      '@id': '_:m-1',
      '@type': new Set(['Message']),
      isPartOf: new Set([{ '@id': '_:conversation' }]),
      text: ['Hello']
    }));

    transaction.upsert('_:m-2', () => ({
      '@id': '_:m-2',
      '@type': new Set(['Message']),
      citation: [{ '@id': '_:m-1' }, 'https://example.com/'],
      isPartOf: new Set([{ '@id': '_:conversation' }]),
      mentions: [{ '@id': '_:m-1' }],
      text: ['World']
    }));
  });

  return { controller, graph };
}

scenario(
  'upsert',
  bdd => {
    bdd
      .given('an empty graph', () => createGraph())
      .when('a node is upserted', ({ controller }) => {
        const nodesPassedToUpdater: unknown[] = [];

        controller.edit(transaction =>
          transaction.upsert('_:m-1', node => {
            nodesPassedToUpdater.push(node);

            return { '@id': '_:m-1', '@type': new Set(['Message']), text: ['Hello'] };
          })
        );

        return nodesPassedToUpdater;
      })
      .then('updater should receive undefined', (_, nodesPassedToUpdater) =>
        expect(nodesPassedToUpdater).toEqual([undefined])
      )
      .and('should add the node', ({ graph }) =>
        expect(graph.getSnapshot().get('_:m-1')).toEqual({
          '@id': '_:m-1',
          '@type': new Set(['Message']),
          text: ['Hello']
        })
      );

    bdd
      .given('a graph with a node', () => createGraphWithNodes())
      .when('the node is updated', ({ controller }) => {
        const nodesPassedToUpdater: unknown[] = [];

        controller.edit(transaction =>
          transaction.upsert('_:m-1', node => {
            nodesPassedToUpdater.push(node);

            return { ...node!, text: ['Aloha'] };
          })
        );

        return nodesPassedToUpdater;
      })
      .then('updater should receive the existing node', (_, nodesPassedToUpdater) =>
        expect(nodesPassedToUpdater).toEqual([expect.objectContaining({ '@id': '_:m-1', text: ['Hello'] })])
      )
      .and('should update the node', ({ graph }) =>
        expect(graph.getSnapshot().get('_:m-1')).toHaveProperty('text', ['Aloha'])
      );

    bdd
      .given('a graph with a node', () => createGraphWithNodes())
      .when('the updater changes the @id', ({ controller }) => {
        try {
          controller.edit(transaction => transaction.upsert('_:m-1', node => ({ ...node!, '@id': '_:m-999' })));
        } catch (error) {
          return error;
        }

        return undefined;
      })
      .then('should throw', (_, error) => expect(error).toEqual(expect.any(Error)))
      .and('should not add the node with new @id', ({ graph }) =>
        expect(graph.getSnapshot().has('_:m-999')).toBe(false)
      )
      .and('should keep the original node', ({ graph }) =>
        expect(graph.getSnapshot().get('_:m-1')).toHaveProperty('text', ['Hello'])
      );

    bdd
      .given('a graph with a node and a listener', () => {
        const { controller, graph } = createGraphWithNodes();
        const affectedNodeIdsList: string[][] = [];

        graph.subscribe(affectedNodeIds => affectedNodeIdsList.push(Array.from(affectedNodeIds)));

        return { affectedNodeIdsList, controller, graph };
      })
      .when('the updater returns the same instance of the node', ({ controller, graph }) => {
        const snapshot = graph.getSnapshot();

        controller.edit(transaction => transaction.upsert('_:m-1', node => node!));

        return snapshot;
      })
      .then('should not modify any nodes', ({ graph }, snapshot) =>
        expect(getChangedNodeIds(snapshot, graph.getSnapshot())).toEqual([])
      )
      .and('should keep the same snapshot', ({ graph }, snapshot) => expect(graph.getSnapshot()).toBe(snapshot))
      .and('should not notify listeners', ({ affectedNodeIdsList }) => expect(affectedNodeIdsList).toEqual([]));

    bdd
      .given('a graph with a node', () => createGraphWithNodes())
      .when('the updater returns the same instance of the node, then the parent drops it', ({ controller }) =>
        controller.edit(transaction => {
          transaction.upsert('_:m-1', node => node!);
          transaction.upsert('_:conversation', node => ({ ...node!, hasPart: new Set([{ '@id': '_:m-2' }]) }));
        })
      )
      .then('should auto-fix isPartOf of the untouched node', ({ graph }) =>
        expect(graph.getSnapshot().get('_:m-1')).not.toHaveProperty('isPartOf')
      );

    bdd
      .given('an empty graph', () => createGraph())
      .when('the updater returns undefined on insert', ({ controller }) =>
        catchError(() =>
          // `node!` makes TypeScript happy, at runtime, the updater returns `undefined`.
          controller.edit(transaction => transaction.upsert('_:m-1', node => node!))
        )
      )
      .then('should throw', (_, error) => expect(error).toEqual(expect.any(Error)))
      .and('should not add the node', ({ graph }) => expect(graph.getSnapshot().has('_:m-1')).toBe(false));
  },
  NodeTest
);

scenario(
  'delete',
  bdd => {
    bdd
      .given('a graph with cross-referencing nodes', () => createGraphWithNodes())
      .when('a node is deleted', ({ controller, graph }) => {
        const snapshot = graph.getSnapshot();

        controller.edit(transaction => transaction.delete('_:m-1'));

        return snapshot;
      })
      .then('should only modify nodes which referenced the deleted node', ({ graph }, snapshot) =>
        expect(getChangedNodeIds(snapshot, graph.getSnapshot())).toEqual(['_:conversation', '_:m-2'])
      )
      .and('should remove the node', ({ graph }) => expect(graph.getSnapshot().has('_:m-1')).toBe(false))
      .and('should remove the reference from hasPart', ({ graph }) =>
        expect(graph.getSnapshot().get('_:conversation')).toHaveProperty('hasPart', new Set([{ '@id': '_:m-2' }]))
      )
      .and('should remove the reference from other property but keep other values', ({ graph }) =>
        expect(graph.getSnapshot().get('_:m-2')).toHaveProperty('citation', ['https://example.com/'])
      )
      .and('should remove the property if it become empty', ({ graph }) =>
        expect(graph.getSnapshot().get('_:m-2')).not.toHaveProperty('mentions')
      )
      .and('should keep unrelated properties', ({ graph }) =>
        expect(graph.getSnapshot().get('_:m-2')).toHaveProperty('text', ['World'])
      );

    bdd
      .given('a graph with cross-referencing nodes', () => createGraphWithNodes())
      .when('a node referenced by other nodes is deleted', ({ controller }) =>
        controller.edit(transaction => transaction.delete('_:conversation'))
      )
      .then('should remove isPartOf property', ({ graph }) => {
        expect(graph.getSnapshot().get('_:m-1')).not.toHaveProperty('isPartOf');
        expect(graph.getSnapshot().get('_:m-2')).not.toHaveProperty('isPartOf');
      });

    bdd
      .given('a graph with cross-referencing nodes', () => createGraphWithNodes())
      .when('a node is deleted and upserted in the same transaction', ({ controller }) => {
        const nodesPassedToUpdater: unknown[] = [];

        controller.edit(transaction => {
          transaction.delete('_:m-1');
          transaction.upsert('_:m-1', node => {
            nodesPassedToUpdater.push(node);

            return { '@id': '_:m-1', '@type': new Set(['Message']), text: ['Again'] };
          });
        });

        return nodesPassedToUpdater;
      })
      .then('updater should receive undefined', (_, nodesPassedToUpdater) =>
        expect(nodesPassedToUpdater).toEqual([undefined])
      )
      .and('should have the new node', ({ graph }) =>
        expect(graph.getSnapshot().get('_:m-1')).toHaveProperty('text', ['Again'])
      );
  },
  NodeTest
);

scenario(
  'transaction',
  bdd => {
    bdd
      .given('a graph with cross-referencing nodes and a listener', () => {
        const { controller, graph } = createGraphWithNodes();
        const numCalls = { value: 0 };

        graph.subscribe(() => numCalls.value++);

        return { controller, numCalls, graph, snapshot: graph.getSnapshot() };
      })
      .when('the transactor throws after edits', ({ controller }) => {
        try {
          controller.edit(transaction => {
            transaction.upsert('_:m-1', node => ({ ...node!, text: ['Aloha'] }));
            transaction.upsert('_:m-3', () => ({ '@id': '_:m-3', '@type': new Set(['Message']) }));
            transaction.delete('_:m-2');

            throw new Error('Artificial');
          });
        } catch (error) {
          return error;
        }

        return undefined;
      })
      .then('should rethrow the error', (_, error) => expect(error).toHaveProperty('message', 'Artificial'))
      .and('should keep the same snapshot', ({ snapshot, graph }) => expect(graph.getSnapshot()).toBe(snapshot))
      .and('should not update the node', ({ graph }) =>
        expect(graph.getSnapshot().get('_:m-1')).toHaveProperty('text', ['Hello'])
      )
      .and('should not add the node', ({ graph }) => expect(graph.getSnapshot().has('_:m-3')).toBe(false))
      .and('should not delete the node', ({ graph }) => expect(graph.getSnapshot().has('_:m-2')).toBe(true))
      .and('should not remove references', ({ graph }) =>
        expect(graph.getSnapshot().get('_:conversation')).toHaveProperty(
          'hasPart',
          new Set([{ '@id': '_:m-1' }, { '@id': '_:m-2' }])
        )
      )
      .and('should not notify', ({ numCalls }) => expect(numCalls.value).toBe(0));

    bdd
      .given('a graph with cross-referencing nodes and a listener', () => {
        const { controller, graph } = createGraphWithNodes();
        const numCalls = { value: 0 };

        graph.subscribe(() => numCalls.value++);

        return { controller, numCalls, graph, snapshot: graph.getSnapshot() };
      })
      .when('the transaction succeed', ({ controller }) =>
        controller.edit(transaction => transaction.upsert('_:m-1', node => ({ ...node!, text: ['Aloha'] })))
      )
      .then('should have a new snapshot', ({ snapshot, graph }) => expect(graph.getSnapshot()).not.toBe(snapshot))
      .and('should notify once', ({ numCalls }) => expect(numCalls.value).toBe(1));
  },
  NodeTest
);

scenario(
  'upsert with node reference',
  bdd => {
    bdd
      .given('an empty graph', () => createGraph())
      .when('a node with a full node in a property is upserted', ({ controller }) => {
        try {
          controller.edit(transaction =>
            transaction.upsert('_:m-1', () => ({
              '@id': '_:m-1',
              '@type': new Set(['Message']),
              mentions: [{ '@id': '_:p-1', '@type': ['Person'], name: ['John'] }]
            }))
          );
        } catch (error) {
          return error;
        }

        return undefined;
      })
      .then('should throw', (_, error) => expect(error).toEqual(expect.any(Error)))
      .and('should not add the node', ({ graph }) => expect(graph.getSnapshot().has('_:m-1')).toBe(false));

    bdd
      .given('an empty graph', () => createGraph())
      .when('a node with a full node in hasPart is upserted', ({ controller }) => {
        try {
          controller.edit(transaction =>
            transaction.upsert('_:conversation', () => ({
              '@id': '_:conversation',
              '@type': new Set(['Conversation']),
              hasPart: new Set([{ '@id': '_:m-1', '@type': ['Message'] }])
            }))
          );
        } catch (error) {
          return error;
        }

        return undefined;
      })
      .then('should throw', (_, error) => expect(error).toEqual(expect.any(Error)))
      .and('should not add the node', ({ graph }) => expect(graph.getSnapshot().has('_:conversation')).toBe(false));

    bdd
      .given('an empty graph', () => createGraph())
      .when('a node with a node reference is upserted', ({ controller }) =>
        controller.edit(transaction => {
          transaction.upsert('https://example.com/p-1', () => ({
            '@id': 'https://example.com/p-1',
            '@type': new Set(['Person'])
          }));

          transaction.upsert('_:m-1', () => ({
            '@id': '_:m-1',
            '@type': new Set(['Message']),
            mentions: [{ '@id': 'https://example.com/p-1' }]
          }));
        })
      )
      .then('should add the node', ({ graph }) =>
        expect(graph.getSnapshot().get('_:m-1')).toHaveProperty('mentions', [{ '@id': 'https://example.com/p-1' }])
      );
  },
  NodeTest
);

scenario(
  'reference tracking',
  bdd => {
    bdd
      .given('a graph with cross-referencing nodes', () => createGraphWithNodes())
      .when('a reference is removed by upsert, then the referenced node is deleted', ({ controller, graph }) => {
        controller.edit(transaction => {
          transaction.upsert('_:m-2', node => {
            const { citation: _citation, mentions: _mentions, ...rest } = node!;

            return rest;
          });
        });

        const snapshot = graph.getSnapshot();

        controller.edit(transaction => transaction.delete('_:m-1'));

        return snapshot;
      })
      .then('should only modify nodes which still reference it', ({ graph }, snapshot) =>
        expect(getChangedNodeIds(snapshot, graph.getSnapshot())).toEqual(['_:conversation'])
      );

    bdd
      .given('a graph with cross-referencing nodes', () => createGraphWithNodes())
      .when('a reference is added by upsert, then the referenced node is deleted', ({ controller, graph }) => {
        controller.edit(transaction => {
          transaction.upsert('_:m-3', () => ({
            '@id': '_:m-3',
            '@type': new Set(['Message']),
            mentions: [{ '@id': '_:m-2' }]
          }));
        });

        const snapshot = graph.getSnapshot();

        controller.edit(transaction => transaction.delete('_:m-2'));

        return snapshot;
      })
      .then('should modify the newly referencing node', ({ graph }, snapshot) =>
        expect(getChangedNodeIds(snapshot, graph.getSnapshot())).toEqual(['_:conversation', '_:m-3'])
      )
      .and('should remove the reference from the new node', ({ graph }) =>
        expect(graph.getSnapshot().get('_:m-3')).not.toHaveProperty('mentions')
      );

    bdd
      .given('a graph with cross-referencing nodes', () => createGraphWithNodes())
      .when('a failed transaction added a reference, then the referenced node is deleted', ({ controller, graph }) => {
        try {
          controller.edit(transaction => {
            transaction.upsert('_:m-3', () => ({
              '@id': '_:m-3',
              '@type': new Set(['Message']),
              mentions: [{ '@id': '_:m-1' }]
            }));

            throw new Error('Artificial');
          });
        } catch {
          // Intentionally left blank.
        }

        const snapshot = graph.getSnapshot();

        controller.edit(transaction => transaction.delete('_:m-1'));

        return snapshot;
      })
      .then('should not have the node from the failed transaction', ({ graph }) =>
        expect(graph.getSnapshot().has('_:m-3')).toBe(false)
      )
      .and('should only modify nodes which referenced it', ({ graph }, snapshot) =>
        expect(getChangedNodeIds(snapshot, graph.getSnapshot())).toEqual(['_:conversation', '_:m-2'])
      );

    bdd
      .given('a graph with a self-referencing node', () => {
        const { controller, graph } = createGraph();

        controller.edit(transaction =>
          transaction.upsert('_:m-1', () => ({
            '@id': '_:m-1',
            '@type': new Set(['Message']),
            mentions: [{ '@id': '_:m-1' }]
          }))
        );

        return { controller, graph };
      })
      .when('the node is deleted', ({ controller }) => controller.edit(transaction => transaction.delete('_:m-1')))
      .then('should remove the node', ({ graph }) => expect(graph.getSnapshot().size).toBe(0));
  },
  NodeTest
);

scenario(
  'deep freeze',
  bdd => {
    bdd
      .given('a graph with cross-referencing nodes', () => createGraphWithNodes())
      .when('a Set in a node is modified', ({ graph }) => {
        const types = graph.getSnapshot().get('_:m-2')?.['@type'];

        return [
          () => (types as Set<string>).add('Thing'),
          () => Set.prototype.add.call(types, 'Thing'),
          () => Set.prototype.clear.call(types)
        ];
      })
      .then('should throw', (_, modifiers) => {
        for (const modify of modifiers) {
          expect(modify).toThrow(TypeError);
        }
      })
      .and('should not be modified', ({ graph }) =>
        expect(graph.getSnapshot().get('_:m-2')?.['@type']).toEqual(new Set(['Message']))
      );

    bdd
      .given('a mutable Set', () => new Set(['Message']))
      .when('a node with the Set is upserted and the Set is modified afterward', types => {
        const { controller, graph } = createGraph();

        controller.edit(transaction => transaction.upsert('_:m-1', () => ({ '@id': '_:m-1', '@type': types })));

        types.add('Thing');

        return graph;
      })
      .then('should not affect the node', (_, graph) =>
        expect(graph.getSnapshot().get('_:m-1')?.['@type']).toEqual(new Set(['Message']))
      );

    bdd
      .given('a graph with cross-referencing nodes', () => createGraphWithNodes())
      .when('a node is retrieved', ({ graph }) => graph.getSnapshot().get('_:m-2'))
      .then('should freeze the node', (_, node) => expect(Object.isFrozen(node)).toBe(true))
      .and('should freeze property values', (_, node) => {
        expect(Object.isFrozen(getPath(node, '@type'))).toBe(true);
        expect(Object.isFrozen(getPath(node, 'citation'))).toBe(true);
        expect(Object.isFrozen(getPath(node, 'isPartOf'))).toBe(true);
      })
      .and('should freeze node references', (_, node) => {
        expect(Object.isFrozen(getPath(node, 'citation', 0))).toBe(true);
        expect(Object.isFrozen(getPath(Array.from(node?.isPartOf ?? []), 0))).toBe(true);
      });

    bdd
      .given('a graph with cross-referencing nodes', () => createGraphWithNodes())
      .when('a referenced node is deleted', ({ controller, graph }) => {
        controller.edit(transaction => transaction.delete('_:m-1'));

        return graph.getSnapshot().get('_:m-2');
      })
      .then('should freeze the node with reference removed', (_, node) => {
        expect(Object.isFrozen(node)).toBe(true);
        expect(Object.isFrozen(getPath(node, 'citation'))).toBe(true);
      });

    bdd
      .given('a JSON literal', () => ({ '@type': '@json' as const, '@value': { nested: { value: [1, 2, 3] } } }))
      .when('a node with the JSON literal is upserted', jsonLiteral => {
        const { controller, graph } = createGraph();

        controller.edit(transaction =>
          transaction.upsert('_:m-1', () => ({ '@id': '_:m-1', '@type': new Set(['Message']), data: [jsonLiteral] }))
        );

        return getPath(graph.getSnapshot().get('_:m-1'), 'data', 0);
      })
      .then('should freeze deeply into the JSON literal', (_, jsonLiteral) => {
        expect(Object.isFrozen(jsonLiteral)).toBe(true);
        expect(jsonLiteral).toEqual({ '@type': '@json', '@value': { nested: { value: [1, 2, 3] } } });

        expect(Object.isFrozen(getPath(jsonLiteral, '@value'))).toBe(true);
        expect(Object.isFrozen(getPath(jsonLiteral, '@value', 'nested'))).toBe(true);
        expect(Object.isFrozen(getPath(jsonLiteral, '@value', 'nested', 'value'))).toBe(true);
      });

    bdd
      .given('a graph and a recursive JSON value', () => {
        const value: { self?: unknown } = {};

        value.self = value;

        return { ...createGraph(), value };
      })
      .when('a node with the recursive JSON value is upserted', ({ controller, value }) =>
        catchError(() =>
          controller.edit(transaction =>
            transaction.upsert('_:m-1', () => ({
              '@id': '_:m-1',
              '@type': new Set(['Message']),
              // @ts-expect-error Recursive value is not a valid JSON value.
              data: [{ '@type': '@json', '@value': value }]
            }))
          )
        )
      )
      .then('should throw', (_, error) => expect(error).toEqual(expect.any(Error)))
      .and('should not change the graph', ({ graph }) => expect(graph.getSnapshot().size).toBe(0));

    bdd
      .given('a graph and a JSON value with the same object appearing twice but not recursive', () => {
        const shared = { value: 1 };

        return { ...createGraph(), value: { array: [shared, shared], one: shared, two: shared } };
      })
      .when('a node with the JSON value is upserted', ({ controller, graph, value }) => {
        controller.edit(transaction =>
          transaction.upsert('_:m-1', () => ({
            '@id': '_:m-1',
            '@type': new Set(['Message']),
            data: [{ '@type': '@json', '@value': value }]
          }))
        );

        return getPath(graph.getSnapshot().get('_:m-1'), 'data', 0, '@value');
      })
      .then('should keep every occurrence', (_, value) =>
        expect(value).toEqual({ array: [{ value: 1 }, { value: 1 }], one: { value: 1 }, two: { value: 1 } })
      )
      .and('should freeze every occurrence', (_, value) => {
        expect(Object.isFrozen(getPath(value, 'one'))).toBe(true);
        expect(Object.isFrozen(getPath(value, 'two'))).toBe(true);
        expect(Object.isFrozen(getPath(value, 'array', 1))).toBe(true);
      });

    bdd
      .given('a graph and a JSON value with dangerous properties', () => ({
        ...createGraph(),
        value: JSON.parse(
          '{"__proto__":{"polluted":true},"constructor":{"polluted":true},"nested":{"prototype":{"polluted":true},"value":1}}'
        )
      }))
      .when('a node with the JSON value is upserted', ({ controller, graph, value }) => {
        controller.edit(transaction =>
          transaction.upsert('_:m-1', () => ({
            '@id': '_:m-1',
            '@type': new Set(['Message']),
            data: [{ '@type': '@json', '@value': value }]
          }))
        );

        return getPath(graph.getSnapshot().get('_:m-1'), 'data', 0, '@value');
      })
      .then('should skip dangerous properties', (_, value) => expect(value).toEqual({ nested: { value: 1 } }))
      .and('should be plain objects', (_, value) => {
        expect(Object.getPrototypeOf(value)).toBe(Object.prototype);
        expect(Object.getOwnPropertyNames(value)).toEqual(['nested']);
        expect(Object.getPrototypeOf(getPath(value, 'nested'))).toBe(Object.prototype);
      })
      .and('should not pollute Object.prototype', () => expect({}).not.toHaveProperty('polluted'));

    bdd
      .given('a graph', () => createGraph())
      .when('a node with dangerous properties is upserted', ({ controller, graph }) => {
        controller.edit(transaction =>
          transaction.upsert('_:m-1', () =>
            Object.assign(
              JSON.parse('{"__proto__":["polluted"],"constructor":["polluted"],"prototype":["polluted"]}'),
              {
                '@id': '_:m-1',
                '@type': new Set(['Message']),
                text: ['Hello']
              }
            )
          )
        );

        return graph.getSnapshot().get('_:m-1');
      })
      .then('should skip dangerous properties', (_, node) => {
        expect(Object.hasOwn(node ?? {}, '__proto__')).toBe(false);
        expect(Object.hasOwn(node ?? {}, 'constructor')).toBe(false);
        expect(Object.hasOwn(node ?? {}, 'prototype')).toBe(false);
        expect(getPath(node, 'text')).toEqual(['Hello']);
      })
      .and('should be a plain object', (_, node) => expect(Object.getPrototypeOf(node)).toBe(Object.prototype))
      .and('should not pollute Object.prototype', () => expect({}).not.toHaveProperty('polluted'));
  },
  NodeTest
);

scenario(
  'reference integrity',
  bdd => {
    bdd
      .given('a graph with cross-referencing nodes', () => {
        const { controller, graph } = createGraphWithNodes();

        return { controller, snapshot: graph.getSnapshot(), graph };
      })
      .when('a node referencing a non-existing blank node is upserted', ({ controller }) => {
        try {
          controller.edit(transaction =>
            transaction.upsert('_:m-3', () => ({
              '@id': '_:m-3',
              '@type': new Set(['Message']),
              mentions: [{ '@id': '_:p-1' }]
            }))
          );
        } catch (error) {
          return error;
        }

        return undefined;
      })
      .then('should throw', (_, error) => expect(error).toEqual(expect.any(Error)))
      .and('should not change the snapshot', ({ snapshot, graph }) => expect(graph.getSnapshot()).toBe(snapshot));

    bdd
      .given('an empty graph', () => createGraph())
      .when('nodes referencing each other are upserted over multiple calls in the same transaction', ({ controller }) =>
        controller.edit(transaction => {
          transaction.upsert('_:m-1', () => ({
            '@id': '_:m-1',
            '@type': new Set(['Message']),
            mentions: [{ '@id': '_:p-1' }]
          }));

          transaction.upsert('_:p-1', () => ({
            '@id': '_:p-1',
            '@type': new Set(['Person']),
            subjectOf: [{ '@id': '_:m-1' }]
          }));
        })
      )
      .then('should add both nodes', ({ graph }) =>
        expect(Array.from(graph.getSnapshot().keys()).sort()).toEqual(['_:m-1', '_:p-1'])
      );

    bdd
      .given('an empty graph', () => createGraph())
      .when('a node referencing a non-existing IRI node is upserted', ({ controller }) => {
        try {
          controller.edit(transaction =>
            transaction.upsert('_:m-1', () => ({
              '@id': '_:m-1',
              '@type': new Set(['Message']),
              mentions: [{ '@id': 'https://example.com/p-1' }]
            }))
          );
        } catch (error) {
          return error;
        }

        return undefined;
      })
      .then('should throw', (_, error) => expect(error).toEqual(expect.any(Error)))
      .and('should not add the node', ({ graph }) => expect(graph.getSnapshot().has('_:m-1')).toBe(false));

    bdd
      .given('an empty graph', () => createGraph())
      .when('a referenced IRI node is upserted in the same transaction', ({ controller }) =>
        controller.edit(transaction => {
          transaction.upsert('_:m-1', () => ({
            '@id': '_:m-1',
            '@type': new Set(['Message']),
            mentions: [{ '@id': 'https://example.com/p-1' }]
          }));

          transaction.upsert('https://example.com/p-1', () => ({
            '@id': 'https://example.com/p-1',
            '@type': new Set(['Person'])
          }));
        })
      )
      .then('should add both nodes', ({ graph }) =>
        expect(Array.from(graph.getSnapshot().keys()).sort()).toEqual(['_:m-1', 'https://example.com/p-1'])
      );

    bdd
      .given('an empty graph', () => createGraph())
      .when('a referenced blank node is upserted then deleted in the same transaction', ({ controller }) =>
        controller.edit(transaction => {
          transaction.upsert('_:p-1', () => ({ '@id': '_:p-1', '@type': new Set(['Person']) }));
          transaction.upsert('_:m-1', () => ({
            '@id': '_:m-1',
            '@type': new Set(['Message']),
            mentions: [{ '@id': '_:p-1' }]
          }));
          transaction.delete('_:p-1');
        })
      )
      .then('should remove the reference', ({ graph }) =>
        expect(graph.getSnapshot().get('_:m-1')).not.toHaveProperty('mentions')
      );
  },
  NodeTest
);

function getPartIdsOf(
  storeOrSnapshot: Graph | ReadonlyMap<string, VettedNode>,
  id: string,
  property: 'hasPart' | 'isPartOf'
): string[] {
  const node = (storeOrSnapshot instanceof Graph ? storeOrSnapshot.getSnapshot() : storeOrSnapshot).get(id);

  return Array.from((property === 'hasPart' ? node?.hasPart : node?.isPartOf) ?? [], ({ '@id': id }) => id).sort();
}

scenario(
  'part membership',
  bdd => {
    bdd
      .given('a graph with a conversation', () => {
        const { controller, graph } = createGraph();

        controller.edit(transaction =>
          transaction.upsert('_:conversation', () => ({ '@id': '_:conversation', '@type': new Set(['Conversation']) }))
        );

        return { controller, graph };
      })
      .when('a child node with isPartOf is upserted', ({ controller }) =>
        controller.edit(transaction =>
          transaction.upsert('_:m-1', () => ({
            '@id': '_:m-1',
            '@type': new Set(['Message']),
            isPartOf: new Set([{ '@id': '_:conversation' }])
          }))
        )
      )
      .then('should add the child to hasPart of the parent', ({ graph }) =>
        expect(getPartIdsOf(graph, '_:conversation', 'hasPart')).toEqual(['_:m-1'])
      )
      .and('should keep hasPart as an immutable Set', ({ graph }) => {
        const hasPart = graph.getSnapshot().get('_:conversation')?.hasPart;

        expect(hasPart).toBeInstanceOf(Set);
        expect(() => Set.prototype.clear.call(hasPart)).toThrow(TypeError);
      });

    bdd
      .given('a graph with a message', () => {
        const { controller, graph } = createGraph();

        controller.edit(transaction =>
          transaction.upsert('_:m-1', () => ({ '@id': '_:m-1', '@type': new Set(['Message']) }))
        );

        return { controller, graph };
      })
      .when('a parent node with hasPart is upserted', ({ controller }) =>
        controller.edit(transaction =>
          transaction.upsert('_:conversation', () => ({
            '@id': '_:conversation',
            '@type': new Set(['Conversation']),
            hasPart: new Set([{ '@id': '_:m-1' }])
          }))
        )
      )
      .then('should add the parent to isPartOf of the child', ({ graph }) =>
        expect(getPartIdsOf(graph, '_:m-1', 'isPartOf')).toEqual(['_:conversation'])
      );

    bdd
      .given('an empty graph', () => createGraph())
      .when(
        'a child joins a new parent via isPartOf, then the parent is upserted with hasPart without the child',
        ({ controller }) =>
          catchError(() =>
            controller.edit(transaction => {
              transaction.upsert('_:m-1', () => ({
                '@id': '_:m-1',
                '@type': new Set(['Message']),
                isPartOf: new Set([{ '@id': '_:conversation' }])
              }));

              transaction.upsert('_:conversation', () => ({
                '@id': '_:conversation',
                '@type': new Set(['Conversation']),
                hasPart: new Set([{ '@id': '_:m-2' }])
              }));

              transaction.upsert('_:m-2', () => ({ '@id': '_:m-2', '@type': new Set(['Message']) }));
            })
          )
      )
      .then('should throw a conflict', (_, error) =>
        expect(error).toEqual(
          expect.objectContaining({ message: expect.stringContaining('must have part "_:m-1" in hasPart') })
        )
      )
      .and('should not commit', ({ graph }) => expect(graph.getSnapshot().size).toBe(0));

    bdd
      .given('an empty graph', () => createGraph())
      .when(
        'a parent has a new child via hasPart, then the child is upserted with isPartOf without the parent',
        ({ controller }) =>
          catchError(() =>
            controller.edit(transaction => {
              transaction.upsert('_:conversation', () => ({
                '@id': '_:conversation',
                '@type': new Set(['Conversation']),
                hasPart: new Set([{ '@id': '_:m-1' }])
              }));

              transaction.upsert('_:other', () => ({ '@id': '_:other', '@type': new Set(['Conversation']) }));

              transaction.upsert('_:m-1', () => ({
                '@id': '_:m-1',
                '@type': new Set(['Message']),
                isPartOf: new Set([{ '@id': '_:other' }])
              }));
            })
          )
      )
      .then('should throw a conflict', (_, error) =>
        expect(error).toEqual(
          expect.objectContaining({ message: expect.stringContaining('must be part of "_:conversation" in isPartOf') })
        )
      )
      .and('should not commit', ({ graph }) => expect(graph.getSnapshot().size).toBe(0));

    bdd
      .given('an empty graph', () => createGraph())
      .when(
        'a child joins a new parent via isPartOf, then the parent is upserted with hasPart including the child',
        ({ controller }) =>
          controller.edit(transaction => {
            transaction.upsert('_:m-1', () => ({
              '@id': '_:m-1',
              '@type': new Set(['Message']),
              isPartOf: new Set([{ '@id': '_:conversation' }])
            }));

            transaction.upsert('_:conversation', () => ({
              '@id': '_:conversation',
              '@type': new Set(['Conversation']),
              hasPart: new Set([{ '@id': '_:m-1' }, { '@id': '_:m-2' }])
            }));

            transaction.upsert('_:m-2', () => ({
              '@id': '_:m-2',
              '@type': new Set(['Message']),
              isPartOf: new Set([{ '@id': '_:conversation' }])
            }));
          })
      )
      .then('should have both children in hasPart of the parent', ({ graph }) =>
        expect(getPartIdsOf(graph, '_:conversation', 'hasPart')).toEqual(['_:m-1', '_:m-2'])
      )
      .and('should mirror hasPart to isPartOf of children', ({ graph }) => {
        expect(getPartIdsOf(graph, '_:m-1', 'isPartOf')).toEqual(['_:conversation']);
        expect(getPartIdsOf(graph, '_:m-2', 'isPartOf')).toEqual(['_:conversation']);
      });

    bdd
      .given('a graph with a parent', () => {
        const { controller, graph } = createGraph();

        controller.edit(transaction =>
          transaction.upsert('_:conversation', () => ({ '@id': '_:conversation', '@type': new Set(['Conversation']) }))
        );

        return { controller, graph };
      })
      .when(
        'a child joins the parent via isPartOf, then the parent is upserted with hasPart without the child',
        ({ controller }) =>
          catchError(() =>
            controller.edit(transaction => {
              transaction.upsert('_:m-1', () => ({
                '@id': '_:m-1',
                '@type': new Set(['Message']),
                isPartOf: new Set([{ '@id': '_:conversation' }])
              }));

              // The link made by the child in this transaction is pending, dropping it is a conflict.
              transaction.upsert('_:conversation', () => ({
                '@id': '_:conversation',
                '@type': new Set(['Conversation']),
                hasPart: new Set()
              }));
            })
          )
      )
      .then('should throw a conflict', (_, error) =>
        expect(error).toHaveProperty(
          'message',
          'Node "_:conversation" must have part "_:m-1" in hasPart, as "_:m-1" is part of it in the same transaction'
        )
      )
      .and('should not commit the child', ({ graph }) => expect(graph.getSnapshot().has('_:m-1')).toBe(false));

    bdd
      .given('an empty graph', () => createGraph())
      .when('nested parts are upserted', ({ controller }) =>
        controller.edit(transaction => {
          transaction.upsert('_:conversation', () => ({
            '@id': '_:conversation',
            '@type': new Set(['Conversation']),
            hasPart: new Set([{ '@id': '_:thread' }])
          }));

          transaction.upsert('_:thread', () => ({
            '@id': '_:thread',
            '@type': new Set(['Conversation']),
            hasPart: new Set([{ '@id': '_:m-1' }]),
            isPartOf: new Set([{ '@id': '_:conversation' }])
          }));

          transaction.upsert('_:m-1', () => ({
            '@id': '_:m-1',
            '@type': new Set(['Message']),
            isPartOf: new Set([{ '@id': '_:thread' }])
          }));
        })
      )
      .then('should allow a node to be both parent and child', ({ graph }) => {
        expect(getPartIdsOf(graph, '_:conversation', 'hasPart')).toEqual(['_:thread']);
        expect(getPartIdsOf(graph, '_:thread', 'isPartOf')).toEqual(['_:conversation']);
        expect(getPartIdsOf(graph, '_:thread', 'hasPart')).toEqual(['_:m-1']);
        expect(getPartIdsOf(graph, '_:m-1', 'isPartOf')).toEqual(['_:thread']);
      });

    bdd
      .given('a graph with cross-referencing nodes', () => createGraphWithNodes())
      .when('a child removes isPartOf', ({ controller }) =>
        controller.edit(transaction =>
          transaction.upsert('_:m-1', node => {
            const { isPartOf: _, ...rest } = node!;

            return rest;
          })
        )
      )
      .then('should remove the child from hasPart of the parent', ({ graph }) =>
        expect(getPartIdsOf(graph, '_:conversation', 'hasPart')).toEqual(['_:m-2'])
      );

    bdd
      .given('a graph with cross-referencing nodes', () => createGraphWithNodes())
      .when('a parent removes all hasPart', ({ controller }) =>
        controller.edit(transaction =>
          transaction.upsert('_:conversation', node => {
            const { hasPart: _, ...rest } = node!;

            return rest;
          })
        )
      )
      .then('should remove isPartOf from all children', ({ graph }) => {
        expect(graph.getSnapshot().get('_:m-1')).not.toHaveProperty('isPartOf');
        expect(graph.getSnapshot().get('_:m-2')).not.toHaveProperty('isPartOf');
      });

    bdd
      .given('a graph with cross-referencing nodes', () => createGraphWithNodes())
      .when('parent removes a child while the child re-declares the parent in the same transaction', ({ controller }) =>
        catchError(() =>
          controller.edit(transaction => {
            transaction.upsert('_:conversation', node => ({ ...node!, hasPart: new Set([{ '@id': '_:m-2' }]) }));

            transaction.upsert('_:m-1', node => ({
              ...node!,
              isPartOf: new Set([{ '@id': '_:conversation' }]),
              text: ['Updated']
            }));
          })
        )
      )
      .then('should throw a conflict', (_, error) =>
        expect(error).toHaveProperty(
          'message',
          'Node "_:conversation" must have part "_:m-1" in hasPart, as "_:m-1" is part of it in the same transaction'
        )
      )
      .and('should not commit', ({ graph }) => {
        expect(getPartIdsOf(graph, '_:conversation', 'hasPart')).toEqual(['_:m-1', '_:m-2']);
        expect(graph.getSnapshot().get('_:m-1')).toHaveProperty('text', ['Hello']);
      });

    bdd
      .given('a graph with a conversation and an orphan message', () => {
        const { controller, graph } = createGraph();

        controller.edit(transaction => {
          transaction.upsert('_:conversation', () => ({ '@id': '_:conversation', '@type': new Set(['Conversation']) }));
          transaction.upsert('_:m-1', () => ({ '@id': '_:m-1', '@type': new Set(['Message']) }));
        });

        return { controller, graph };
      })
      .when('the child adds isPartOf while the parent removes hasPart in the same transaction', ({ controller }) =>
        catchError(() =>
          controller.edit(transaction => {
            transaction.upsert('_:conversation', () => ({
              '@id': '_:conversation',
              '@type': new Set(['Conversation']),
              hasPart: new Set([{ '@id': '_:m-1' }])
            }));

            transaction.upsert('_:conversation', node => {
              const { hasPart: _, ...rest } = node!;

              return rest;
            });

            transaction.upsert('_:m-1', node => ({ ...node!, isPartOf: new Set([{ '@id': '_:conversation' }]) }));
          })
        )
      )
      .then('should throw a conflict', (_, error) =>
        expect(error).toHaveProperty(
          'message',
          'Node "_:conversation" must have part "_:m-1" in hasPart, as "_:m-1" is part of it in the same transaction'
        )
      )
      .and('should not commit', ({ graph }) =>
        expect(graph.getSnapshot().get('_:conversation')).not.toHaveProperty('hasPart')
      );

    bdd
      .given('a graph with cross-referencing nodes', () => createGraphWithNodes())
      .when('the parent is deleted', ({ controller }) =>
        controller.edit(transaction => transaction.delete('_:conversation'))
      )
      .then('should remove isPartOf from all children', ({ graph }) => {
        expect(graph.getSnapshot().get('_:m-1')).not.toHaveProperty('isPartOf');
        expect(graph.getSnapshot().get('_:m-2')).not.toHaveProperty('isPartOf');
      });

    bdd
      .given('a graph with cross-referencing nodes', () => createGraphWithNodes())
      .when('a child is deleted', ({ controller }) => controller.edit(transaction => transaction.delete('_:m-1')))
      .then('should remove the child from hasPart of the parent', ({ graph }) =>
        expect(getPartIdsOf(graph, '_:conversation', 'hasPart')).toEqual(['_:m-2'])
      );

    bdd
      .given('a graph with nested parts', () => {
        const { controller, graph } = createGraph();

        controller.edit(transaction => {
          transaction.upsert('_:conversation', () => ({
            '@id': '_:conversation',
            '@type': new Set(['Conversation']),
            hasPart: new Set([{ '@id': '_:thread' }])
          }));
          transaction.upsert('_:thread', () => ({
            '@id': '_:thread',
            '@type': new Set(['Conversation']),
            hasPart: new Set([{ '@id': '_:m-1' }]),
            isPartOf: new Set([{ '@id': '_:conversation' }])
          }));
          transaction.upsert('_:m-1', () => ({
            '@id': '_:m-1',
            '@type': new Set(['Message']),
            isPartOf: new Set([{ '@id': '_:thread' }])
          }));
        });

        return { controller, graph };
      })
      .when('the middle node is deleted', ({ controller }) =>
        controller.edit(transaction => transaction.delete('_:thread'))
      )
      .then('should remove hasPart from the parent', ({ graph }) =>
        expect(graph.getSnapshot().get('_:conversation')).not.toHaveProperty('hasPart')
      )
      .and('should remove isPartOf from the child', ({ graph }) =>
        expect(graph.getSnapshot().get('_:m-1')).not.toHaveProperty('isPartOf')
      );
  },
  NodeTest
);

scenario(
  'self part',
  bdd => {
    bdd
      .given('an empty graph', () => createGraph())
      .when('a node with itself in isPartOf is upserted', ({ controller }) =>
        catchError(() =>
          controller.edit(transaction =>
            transaction.upsert('_:m-1', () => ({
              '@id': '_:m-1',
              '@type': new Set(['Message']),
              isPartOf: new Set([{ '@id': '_:m-1' }])
            }))
          )
        )
      )
      .then('should throw', (_, error) => expect(error).toEqual(expect.any(Error)))
      .and('should not add the node', ({ graph }) => expect(graph.getSnapshot().size).toBe(0));

    bdd
      .given('an empty graph', () => createGraph())
      .when('a node with itself in hasPart is upserted', ({ controller }) =>
        catchError(() =>
          controller.edit(transaction =>
            transaction.upsert('_:m-1', () => ({
              '@id': '_:m-1',
              '@type': new Set(['Message']),
              hasPart: new Set([{ '@id': '_:m-1' }])
            }))
          )
        )
      )
      .then('should throw', (_, error) => expect(error).toEqual(expect.any(Error)))
      .and('should not add the node', ({ graph }) => expect(graph.getSnapshot().size).toBe(0));
  },
  NodeTest
);

scenario(
  'position',
  bdd => {
    bdd
      .given('a graph with cross-referencing nodes', () => createGraphWithNodes())
      .when('members of the same part have the same position as a regular property', ({ controller }) =>
        controller.edit(transaction => {
          transaction.upsert('_:m-1', node => ({ ...node!, position: [1] }));
          transaction.upsert('_:m-2', node => ({ ...node!, position: [1] }));
        })
      )
      .then('should store as-is', ({ graph }) => {
        expect(graph.getSnapshot().get('_:m-1')).toHaveProperty('position', [1]);
        expect(graph.getSnapshot().get('_:m-2')).toHaveProperty('position', [1]);
      });

    bdd
      .given('a graph with cross-referencing nodes', () => {
        const { controller, graph } = createGraphWithNodes();

        return { controller, snapshot: graph.getSnapshot(), graph };
      })
      .when('a node with position of a single number is upserted', ({ controller }) =>
        catchError(() =>
          controller.edit(transaction =>
            // @ts-expect-error Other than named properties, property value must be an array.
            transaction.upsert('_:m-1', node => ({ ...node!, position: 1 }))
          )
        )
      )
      .then('should throw as any other property value must be an array', (_, error) =>
        expect(error).toEqual(expect.any(Error))
      )
      .and('should not change the snapshot', ({ snapshot, graph }) => expect(graph.getSnapshot()).toBe(snapshot));

    bdd
      .given('an empty graph', () => {
        const { controller, graph } = createGraph();

        return { controller, snapshot: graph.getSnapshot(), graph };
      })
      .when('a new node with text of a single string is upserted', ({ controller }) =>
        catchError(() =>
          controller.edit(transaction =>
            transaction.upsert('_:m-1', () => ({
              '@id': '_:m-1',
              '@type': new Set(['Message']),
              // @ts-expect-error Other than named properties, property value must be an array.
              text: 'Hello, World!'
            }))
          )
        )
      )
      .then('should throw as any other property value must be an array', (_, error) =>
        expect(error).toEqual(expect.any(Error))
      )
      .and('should not change the snapshot', ({ snapshot, graph }) => expect(graph.getSnapshot()).toBe(snapshot));
  },
  NodeTest
);

scenario(
  'part membership in a single transaction',
  bdd => {
    bdd
      .given('a graph with a conversation', () => {
        const { controller, graph } = createGraph();

        controller.edit(transaction =>
          transaction.upsert('_:conversation', () => ({ '@id': '_:conversation', '@type': new Set(['Conversation']) }))
        );

        return { controller, graph };
      })
      .when('a child is upserted and the parent is read in the same transaction', ({ controller }) => {
        let parentInTransaction: unknown;

        controller.edit(transaction => {
          transaction.upsert('_:m-1', () => ({
            '@id': '_:m-1',
            '@type': new Set(['Message']),
            isPartOf: new Set([{ '@id': '_:conversation' }])
          }));

          transaction.upsert('_:conversation', node => {
            parentInTransaction = node;

            return { ...node!, hasPart: new Set([{ '@id': '_:m-1' }]) };
          });
        });

        return parentInTransaction;
      })
      .then('should not show the pending child inside the transaction', (_, parentInTransaction) =>
        expect(parentInTransaction).not.toHaveProperty('hasPart')
      )
      .and('should commit', ({ graph }) => expect(getPartIdsOf(graph, '_:conversation', 'hasPart')).toEqual(['_:m-1']));

    bdd
      .given('a graph with a conversation and a listener', () => {
        const { controller, graph } = createGraph();
        const changedNodeIds: string[][] = [];

        controller.edit(transaction =>
          transaction.upsert('_:conversation', () => ({ '@id': '_:conversation', '@type': new Set(['Conversation']) }))
        );

        graph.subscribe(affectedNodeIds => changedNodeIds.push(Array.from(affectedNodeIds).sort()));

        return { changedNodeIds, controller, graph };
      })
      .when('many children are upserted in a single transaction', ({ controller }) =>
        controller.edit(transaction => {
          for (let index = 1; index <= 3; index++) {
            transaction.upsert(`_:m-${index}`, () => ({
              '@id': `_:m-${index}`,
              '@type': new Set(['Message']),
              isPartOf: new Set([{ '@id': '_:conversation' }])
            }));
          }
        })
      )
      .then('should add all children to the parent', ({ graph }) =>
        expect(getPartIdsOf(graph, '_:conversation', 'hasPart')).toEqual(['_:m-1', '_:m-2', '_:m-3'])
      )
      .and('should notify once with all affected nodes', ({ changedNodeIds }) =>
        expect(changedNodeIds).toEqual([['_:conversation', '_:m-1', '_:m-2', '_:m-3']])
      );

    bdd
      .given('a graph with cross-referencing nodes', () => {
        const { controller, graph } = createGraphWithNodes();

        return { controller, graph };
      })
      .when('a child is moved to a new parent in a single transaction', ({ controller }) =>
        controller.edit(transaction => {
          transaction.upsert('_:thread', () => ({
            '@id': '_:thread',
            '@type': new Set(['Thread']),
            hasPart: new Set([{ '@id': '_:m-1' }, { '@id': '_:m-2' }])
          }));
          transaction.upsert('_:m-1', node => ({ ...node!, isPartOf: new Set([{ '@id': '_:thread' }]) }));
          transaction.upsert('_:m-2', node => ({ ...node!, isPartOf: new Set([{ '@id': '_:thread' }]) }));
        })
      )
      .then('should remove all children from the old parent', ({ graph }) =>
        expect(graph.getSnapshot().get('_:conversation')).not.toHaveProperty('hasPart')
      )
      .and('should add all children to the new parent', ({ graph }) =>
        expect(getPartIdsOf(graph, '_:thread', 'hasPart')).toEqual(['_:m-1', '_:m-2'])
      );
  },
  NodeTest
);

function upsertMessage(transaction: GraphTransaction, id: `_:${string}`, parentId?: `_:${string}` | undefined): void {
  transaction.upsert(id, () => ({
    '@id': id,
    '@type': new Set(['Message']),
    ...(parentId ? { isPartOf: new Set([{ '@id': parentId }]) } : {})
  }));
}

scenario(
  'part membership mirroring',
  bdd => {
    bdd
      .given('a graph with a conversation', () => {
        const { controller, graph } = createGraph();

        controller.edit(transaction =>
          transaction.upsert('_:conversation', () => ({ '@id': '_:conversation', '@type': new Set(['Conversation']) }))
        );

        return { controller, snapshot: graph.getSnapshot(), graph };
      })
      .when('a child node with isPartOf only is upserted', ({ controller }) =>
        controller.edit(transaction => upsertMessage(transaction, '_:m-1', '_:conversation'))
      )
      .then('should generate hasPart of the parent', ({ graph }) =>
        expect(getPartIdsOf(graph, '_:conversation', 'hasPart')).toEqual(['_:m-1'])
      )
      .and('should keep the parent in the previous snapshot unchanged', ({ snapshot }) =>
        expect(snapshot.get('_:conversation')).not.toHaveProperty('hasPart')
      );

    bdd
      .given('a graph with a message', () => {
        const { controller, graph } = createGraph();

        controller.edit(transaction => upsertMessage(transaction, '_:m-1'));

        return { controller, snapshot: graph.getSnapshot(), graph };
      })
      .when('a parent node with hasPart only is upserted', ({ controller }) =>
        controller.edit(transaction =>
          transaction.upsert('_:conversation', () => ({
            '@id': '_:conversation',
            '@type': new Set(['Conversation']),
            hasPart: new Set([{ '@id': '_:m-1' }])
          }))
        )
      )
      .then('should mirror hasPart to isPartOf of the child', ({ graph }) =>
        expect(getPartIdsOf(graph, '_:m-1', 'isPartOf')).toEqual(['_:conversation'])
      )
      .and('should keep hasPart of the parent', ({ graph }) =>
        expect(getPartIdsOf(graph, '_:conversation', 'hasPart')).toEqual(['_:m-1'])
      )
      .and('should keep the child in the previous snapshot unchanged', ({ snapshot }) =>
        expect(snapshot.get('_:m-1')).not.toHaveProperty('isPartOf')
      );

    bdd
      .given('an empty graph', () => createGraph())
      .when(
        'a parent with hasPart is upserted before its child in the same transaction, and the child agrees in isPartOf',
        ({ controller }) =>
          controller.edit(transaction => {
            transaction.upsert('_:conversation', () => ({
              '@id': '_:conversation',
              '@type': new Set(['Conversation']),
              hasPart: new Set([{ '@id': '_:m-1' }])
            }));

            upsertMessage(transaction, '_:m-1', '_:conversation');
          })
      )
      .then('should have the membership on both sides', ({ graph }) => {
        expect(getPartIdsOf(graph, '_:conversation', 'hasPart')).toEqual(['_:m-1']);
        expect(getPartIdsOf(graph, '_:m-1', 'isPartOf')).toEqual(['_:conversation']);
      });

    bdd
      .given('an empty graph', () => createGraph())
      .when('a parent with hasPart is upserted before its child, and the child omits isPartOf', ({ controller }) =>
        catchError(() =>
          controller.edit(transaction => {
            transaction.upsert('_:conversation', () => ({
              '@id': '_:conversation',
              '@type': new Set(['Conversation']),
              hasPart: new Set([{ '@id': '_:m-1' }])
            }));

            upsertMessage(transaction, '_:m-1');
          })
        )
      )
      .then('should throw a conflict', (_, error) =>
        expect(error).toEqual(
          expect.objectContaining({ message: expect.stringContaining('must be part of "_:conversation" in isPartOf') })
        )
      )
      .and('should not commit', ({ graph }) => expect(graph.getSnapshot().size).toBe(0));

    bdd
      .given('an empty graph', () => createGraph())
      .when('a child with empty isPartOf is upserted before its parent with hasPart', ({ controller }) =>
        catchError(() =>
          controller.edit(transaction => {
            upsertMessage(transaction, '_:m-1');

            transaction.upsert('_:conversation', () => ({
              '@id': '_:conversation',
              '@type': new Set(['Conversation']),
              hasPart: new Set([{ '@id': '_:m-1' }])
            }));
          })
        )
      )
      .then('should throw a conflict', (_, error) =>
        expect(error).toHaveProperty(
          'message',
          'Node "_:m-1" must be part of "_:conversation" in isPartOf, as "_:conversation" has part of it in the same transaction'
        )
      )
      .and('should not commit', ({ graph }) => expect(graph.getSnapshot().size).toBe(0));

    bdd
      .given('a graph with a conversation', () => {
        const { controller, graph } = createGraph();

        controller.edit(transaction =>
          transaction.upsert('_:conversation', () => ({ '@id': '_:conversation', '@type': new Set(['Conversation']) }))
        );

        return { controller, snapshot: graph.getSnapshot(), graph };
      })
      .when('a parent has a child which is never upserted', ({ controller }) =>
        catchError(() =>
          controller.edit(transaction =>
            transaction.upsert('_:conversation', node => ({ ...node!, hasPart: new Set([{ '@id': '_:m-1' }]) }))
          )
        )
      )
      .then('should throw', (_, error) =>
        expect(error).toHaveProperty('message', 'Node "_:conversation" has part "_:m-1" which is not in the graph')
      )
      .and('should not change the snapshot', ({ snapshot, graph }) => expect(graph.getSnapshot()).toBe(snapshot));

    bdd
      .given('a graph with a conversation', () => {
        const { controller, graph } = createGraph();

        controller.edit(transaction =>
          transaction.upsert('_:conversation', () => ({ '@id': '_:conversation', '@type': new Set(['Conversation']) }))
        );

        return { controller, graph };
      })
      .when('a parent has a child which is never upserted, then deleted', ({ controller }) =>
        controller.edit(transaction => {
          transaction.upsert('_:conversation', node => ({ ...node!, hasPart: new Set([{ '@id': '_:m-1' }]) }));
          transaction.delete('_:m-1');
        })
      )
      .then('should remove the child from hasPart', ({ graph }) =>
        expect(graph.getSnapshot().get('_:conversation')).not.toHaveProperty('hasPart')
      );

    bdd
      .given('a graph with cross-referencing nodes', () => {
        const { controller, graph } = createGraphWithNodes();

        return { controller, snapshot: graph.getSnapshot(), graph };
      })
      .when('a parent removes a child from hasPart', ({ controller }) =>
        controller.edit(transaction =>
          transaction.upsert('_:conversation', node => ({ ...node!, hasPart: new Set([{ '@id': '_:m-2' }]) }))
        )
      )
      .then('should remove isPartOf from the child', ({ graph }) => {
        expect(getPartIdsOf(graph, '_:conversation', 'hasPart')).toEqual(['_:m-2']);
        expect(graph.getSnapshot().get('_:m-1')).not.toHaveProperty('isPartOf');
      })
      .and('should keep the previous snapshot unchanged', ({ snapshot }) => {
        expect(getPartIdsOf(snapshot, '_:conversation', 'hasPart')).toEqual(['_:m-1', '_:m-2']);
        expect(getPartIdsOf(snapshot, '_:m-1', 'isPartOf')).toEqual(['_:conversation']);
      });

    bdd
      .given('a graph with cross-referencing nodes', () => createGraphWithNodes())
      .when('a child removes isPartOf', ({ controller }) =>
        controller.edit(transaction =>
          transaction.upsert('_:m-1', node => {
            const { isPartOf: _, ...rest } = node!;

            return rest;
          })
        )
      )
      .then('should remove the child from hasPart of the parent', ({ graph }) =>
        expect(getPartIdsOf(graph, '_:conversation', 'hasPart')).toEqual(['_:m-2'])
      );

    bdd
      .given('a graph with cross-referencing nodes', () => createGraphWithNodes())
      .when('a child is moved to another parent', ({ controller }) =>
        controller.edit(transaction => {
          transaction.upsert('_:thread', () => ({
            '@id': '_:thread',
            '@type': new Set(['Thread']),
            hasPart: new Set([{ '@id': '_:m-1' }])
          }));
          transaction.upsert('_:m-1', node => ({ ...node!, isPartOf: new Set([{ '@id': '_:thread' }]) }));
        })
      )
      .then('should move the child', ({ graph }) => {
        expect(getPartIdsOf(graph, '_:conversation', 'hasPart')).toEqual(['_:m-2']);
        expect(getPartIdsOf(graph, '_:thread', 'hasPart')).toEqual(['_:m-1']);
        expect(getPartIdsOf(graph, '_:m-1', 'isPartOf')).toEqual(['_:thread']);
      });

    bdd
      .given('a graph with cross-referencing nodes', () => createGraphWithNodes())
      .when('a child is part of two parents', ({ controller }) =>
        controller.edit(transaction => {
          transaction.upsert('_:thread', () => ({
            '@id': '_:thread',
            '@type': new Set(['Thread']),
            hasPart: new Set([{ '@id': '_:m-1' }])
          }));
          transaction.upsert('_:m-1', node => ({
            ...node!,
            isPartOf: new Set([{ '@id': '_:conversation' }, { '@id': '_:thread' }])
          }));
        })
      )
      .then('should be in hasPart of both parents', ({ graph }) => {
        expect(getPartIdsOf(graph, '_:conversation', 'hasPart')).toEqual(['_:m-1', '_:m-2']);
        expect(getPartIdsOf(graph, '_:thread', 'hasPart')).toEqual(['_:m-1']);
      });

    bdd
      .given('a graph with cross-referencing nodes', () => {
        const { controller, graph } = createGraphWithNodes();

        return { controller, snapshot: graph.getSnapshot(), graph };
      })
      .when('a parent is updated with spread', ({ controller }) =>
        controller.edit(transaction =>
          transaction.upsert('_:conversation', node => ({ ...node!, name: ['Conversation'] }))
        )
      )
      .then('should keep hasPart', ({ graph }) =>
        expect(getPartIdsOf(graph, '_:conversation', 'hasPart')).toEqual(['_:m-1', '_:m-2'])
      )
      .and('should not change children', ({ snapshot, graph }) =>
        expect(getChangedNodeIds(snapshot, graph.getSnapshot())).toEqual(['_:conversation'])
      );

    bdd
      .given('a graph with cross-referencing nodes', () => {
        const { controller, graph } = createGraphWithNodes();

        return { controller, snapshot: graph.getSnapshot(), graph };
      })
      .when('a child is updated without touching part relationships', ({ controller }) =>
        controller.edit(transaction => transaction.upsert('_:m-2', node => ({ ...node!, text: ['Updated'] })))
      )
      .then('should update the child', ({ graph }) =>
        expect(graph.getSnapshot().get('_:m-2')).toHaveProperty('text', ['Updated'])
      )
      .and('should keep part membership', ({ graph }) => {
        expect(getPartIdsOf(graph, '_:conversation', 'hasPart')).toEqual(['_:m-1', '_:m-2']);
        expect(getPartIdsOf(graph, '_:m-2', 'isPartOf')).toEqual(['_:conversation']);
      })
      .and('should not change the parent', ({ snapshot, graph }) =>
        expect(getChangedNodeIds(snapshot, graph.getSnapshot())).toEqual(['_:m-2'])
      );

    bdd
      .given('a graph with cross-referencing nodes', () => createGraphWithNodes())
      .when('the parent is deleted', ({ controller }) =>
        controller.edit(transaction => transaction.delete('_:conversation'))
      )
      .then('should remove isPartOf from all children', ({ graph }) => {
        expect(graph.getSnapshot().get('_:m-1')).not.toHaveProperty('isPartOf');
        expect(graph.getSnapshot().get('_:m-2')).not.toHaveProperty('isPartOf');
      });

    bdd
      .given('a graph with cross-referencing nodes', () => createGraphWithNodes())
      .when('a child is deleted', ({ controller }) => controller.edit(transaction => transaction.delete('_:m-1')))
      .then('should remove the child from hasPart of the parent', ({ graph }) =>
        expect(getPartIdsOf(graph, '_:conversation', 'hasPart')).toEqual(['_:m-2'])
      );

    bdd
      .given('an empty graph', () => createGraph())
      .when('edit is called with a transactor which is not a function', ({ controller }) =>
        catchError(() => controller.edit('transactor' as unknown as Parameters<GraphController['edit']>[0]))
      )
      .then('should throw', (_, error) => expect(error).toEqual(expect.any(TypeError)))
      .and('should not change the graph', ({ graph }) => expect(graph.getSnapshot().size).toBe(0));

    bdd
      .given('a graph with a message and a listener', () => {
        const { controller, graph } = createGraph();
        const numCalls = { value: 0 };

        controller.edit(transaction => upsertMessage(transaction, '_:m-1'));
        graph.subscribe(() => numCalls.value++);

        return { controller, numCalls, snapshot: graph.getSnapshot(), graph };
      })
      .when.oneOf<{ readonly error: unknown; readonly pending: Promise<unknown> | undefined }>([
        [
          'edit is called with an async transactor',
          ({ controller }) => {
            let pending: Promise<unknown> | undefined;

            const error = catchError(() =>
              controller.edit(
                transaction =>
                  (pending = (async () => {
                    upsertMessage(transaction, '_:m-2');

                    await undefined;

                    upsertMessage(transaction, '_:m-3');
                  })().catch(error => error)) as unknown as void
              )
            );

            return { error, pending };
          }
        ],
        [
          'edit is called with a transactor which returns a then-able',
          ({ controller }) => ({
            error: catchError(() =>
              controller.edit(transaction => {
                upsertMessage(transaction, '_:m-2');

                return { then: () => undefined } as unknown as void;
              })
            ),
            pending: undefined
          })
        ]
      ])
      .then('should throw', (_, { error }) =>
        expect(error).toEqual(expect.objectContaining({ message: expect.stringContaining('then-able') }))
      )
      .and('should throw TypeError', (_, { error }) => expect(error).toEqual(expect.any(TypeError)))
      .and('should not change the graph', ({ snapshot, graph }) => expect(graph.getSnapshot()).toBe(snapshot))
      .and('should not notify', ({ numCalls }) => expect(numCalls.value).toBe(0))
      .and('should fail the asynchronous part', async (_, { pending }) => {
        pending &&
          expect(await pending).toEqual(expect.objectContaining({ message: expect.stringContaining('has ended') }));
      });

    bdd
      .given('an empty graph', () => createGraph())
      .when('the transaction is used after edit() returns', ({ controller }) => {
        let leakedTransaction: GraphTransaction | undefined;

        controller.edit(transaction => {
          leakedTransaction = transaction;
          upsertMessage(transaction, '_:m-1');
        });

        return [() => leakedTransaction!.delete('_:m-1'), () => upsertMessage(leakedTransaction!, '_:m-2')];
      })
      .then('should throw', (_, calls) => {
        for (const call of calls) {
          expect(call).toThrow('Transaction has ended');
        }
      })
      .and('should not change the graph', ({ graph }) =>
        expect(Array.from(graph.getSnapshot().keys())).toEqual(['_:m-1'])
      );

    bdd
      .given('a graph with a message', () => {
        const { controller, graph } = createGraph();

        controller.edit(transaction => upsertMessage(transaction, '_:m-1'));

        return { controller, snapshot: graph.getSnapshot(), graph };
      })
      .when.oneOf<unknown>([
        [
          'edit() is called inside the transactor',
          ({ controller }) =>
            catchError(() =>
              controller.edit(transaction => {
                upsertMessage(transaction, '_:m-2');
                controller.edit(transaction => upsertMessage(transaction, '_:m-3'));
              })
            )
        ],
        [
          'edit() is called inside the updater',
          ({ controller }) =>
            catchError(() =>
              controller.edit(transaction =>
                transaction.upsert('_:m-1', node => {
                  controller.edit(transaction => upsertMessage(transaction, '_:m-3'));

                  return { ...node!, text: ['Hello'] };
                })
              )
            )
        ]
      ])
      .then('should throw', (_, error) =>
        expect(error).toEqual(expect.objectContaining({ message: 'edit() cannot be called inside another edit()' }))
      )
      .and('should not change the graph', ({ snapshot, graph }) => expect(graph.getSnapshot()).toBe(snapshot));

    bdd
      .given('a graph with a message', () => {
        const { controller, graph } = createGraph();

        controller.edit(transaction => upsertMessage(transaction, '_:m-1'));

        return { controller, graph };
      })
      .when('edit() is called inside the transactor and the error is caught', ({ controller }) =>
        controller.edit(transaction => {
          catchError(() => controller.edit(transaction => upsertMessage(transaction, '_:m-3')));
          upsertMessage(transaction, '_:m-2');
        })
      )
      .then('should commit the outer edit only', ({ graph }) =>
        expect(Array.from(graph.getSnapshot().keys()).sort()).toEqual(['_:m-1', '_:m-2'])
      );

    bdd
      .given('a graph with a listener which edits once', () => {
        const { controller, graph } = createGraph();
        const calls: string[][] = [];

        graph.subscribe(affectedNodeIds => {
          calls.push(Array.from(affectedNodeIds).sort());
          calls.length === 1 && controller.edit(transaction => upsertMessage(transaction, '_:m-2'));
        });

        return { calls, controller, graph };
      })
      .when('a message is upserted', ({ controller }) =>
        controller.edit(transaction => upsertMessage(transaction, '_:m-1'))
      )
      .then('should allow edit() inside the listener', ({ graph }) =>
        expect(Array.from(graph.getSnapshot().keys()).sort()).toEqual(['_:m-1', '_:m-2'])
      )
      .and('should notify both edits', ({ calls }) => expect(calls).toEqual([['_:m-1'], ['_:m-2']]));
  },
  NodeTest
);

scenario(
  'dirty read',
  bdd => {
    bdd
      .given('a graph with a conversation and a message', () => {
        const { controller, graph } = createGraph();

        controller.edit(transaction => {
          transaction.upsert('_:conversation', () => ({
            '@id': '_:conversation',
            '@type': new Set(['Conversation']),
            hasPart: new Set([{ '@id': '_:m-1' }])
          }));
          upsertMessage(transaction, '_:m-1', '_:conversation');
        });

        return { controller, graph };
      })
      .when('the message is upserted for the first time in a transaction', ({ controller, graph }) => {
        let received: VettedNode | undefined;

        controller.edit(transaction =>
          transaction.upsert('_:m-1', node => {
            received = node;

            return { ...node!, text: ['Hello'] };
          })
        );

        return { prevNode: graph.getSnapshot().get('_:m-1'), received };
      })
      .then('should receive a frozen node', (_, { received }) => expect(Object.isFrozen(received)).toBe(true))
      .and('should receive the node with hasPart and isPartOf', (_, { received }) =>
        expect(received).toHaveProperty('isPartOf', new Set([{ '@id': '_:conversation' }]))
      );

    bdd
      .given('a graph with a conversation and a message', () => {
        const { controller, graph } = createGraph();

        controller.edit(transaction => {
          transaction.upsert('_:conversation', () => ({
            '@id': '_:conversation',
            '@type': new Set(['Conversation']),
            hasPart: new Set([{ '@id': '_:m-1' }])
          }));
          upsertMessage(transaction, '_:m-1', '_:conversation');
          upsertMessage(transaction, '_:m-2');
        });

        return { controller, graph };
      })
      .when(
        'the message is upserted twice in a transaction, and the second updater modifies the node in place',
        ({ controller }) => {
          const result: {
            isFrozenInsideUpdater?: boolean;
            isFrozenInsideTransactor?: boolean;
            received?: VettedNode | undefined;
            receivedText?: unknown;
          } = {};

          controller.edit(transaction => {
            transaction.upsert('_:m-1', node => ({ ...node!, text: ['Hello'] }));
            transaction.upsert('_:m-1', node => {
              result.isFrozenInsideUpdater = Object.isFrozen(node);
              result.received = node;
              result.receivedText = Reflect.get(node!, 'text');

              const writableNode = node as { -readonly [K in keyof VettedNode]: VettedNode[K] };

              writableNode.isPartOf = new Set(node!.isPartOf).add({ '@id': '_:m-2' });

              return writableNode;
            });

            result.isFrozenInsideTransactor = Object.isFrozen(result.received);
          });

          return result;
        }
      )
      .then('should receive changes made by the first updater', (_, { receivedText }) =>
        expect(receivedText).toEqual(['Hello'])
      )
      .and('should receive a writable node inside the updater', (_, { isFrozenInsideUpdater }) =>
        expect(isFrozenInsideUpdater).toBe(false)
      )
      .and('should keep property values deeply frozen', (_, { receivedText }) =>
        expect(Object.isFrozen(receivedText)).toBe(true)
      )
      .and('should freeze the node after the updater returns', (_, { isFrozenInsideTransactor }) =>
        expect(isFrozenInsideTransactor).toBe(true)
      )
      .and('should keep the node frozen after the edit', (_, { received }) => {
        expect(Object.isFrozen(received)).toBe(true);
        expect(() => {
          Reflect.set(received!, 'text', ['Aloha']) ||
            (() => {
              throw new TypeError('Cannot set');
            })();
        }).toThrow(TypeError);
      })
      .and('should commit changes made in place', ({ graph }) =>
        expect(graph.getSnapshot().get('_:m-1')).toHaveProperty(
          'isPartOf',
          new Set([{ '@id': '_:conversation' }, { '@id': '_:m-2' }])
        )
      )
      .and('should mirror to hasPart of the new parent', ({ graph }) =>
        expect(graph.getSnapshot().get('_:m-2')).toHaveProperty('hasPart', new Set([{ '@id': '_:m-1' }]))
      );

    bdd
      .given('a graph with a conversation', () => {
        const { controller, graph } = createGraph();

        controller.edit(transaction =>
          transaction.upsert('_:conversation', () => ({ '@id': '_:conversation', '@type': new Set(['Conversation']) }))
        );

        return { controller, graph };
      })
      .when('a child is added, then the conversation is upserted in the same transaction', ({ controller }) => {
        let received: VettedNode | undefined;

        controller.edit(transaction => {
          upsertMessage(transaction, '_:m-1', '_:conversation');
          transaction.upsert('_:conversation', node => {
            received = node;

            return { ...node!, hasPart: new Set([{ '@id': '_:m-1' }]) };
          });
        });

        return received;
      })
      .then('should not receive the pending child in hasPart', (_, received) =>
        expect(received).not.toHaveProperty('hasPart')
      )
      .and('should keep the child', ({ graph }) =>
        expect(graph.getSnapshot().get('_:conversation')).toHaveProperty('hasPart', new Set([{ '@id': '_:m-1' }]))
      );

    bdd
      .given('a graph with a conversation and a message without parent', () => {
        const { controller, graph } = createGraph();

        controller.edit(transaction => {
          transaction.upsert('_:conversation', () => ({ '@id': '_:conversation', '@type': new Set(['Conversation']) }));
          upsertMessage(transaction, '_:m-1');
        });

        return { controller, graph };
      })
      .when('the message is adopted via hasPart, then upserted in the same transaction', ({ controller }) => {
        let isFrozenInsideUpdater: boolean | undefined;
        let received: VettedNode | undefined;

        controller.edit(transaction => {
          transaction.upsert('_:conversation', node => ({ ...node!, hasPart: new Set([{ '@id': '_:m-1' }]) }));
          transaction.upsert('_:m-1', node => {
            isFrozenInsideUpdater = Object.isFrozen(node);
            received = node;

            return { ...node!, isPartOf: new Set([{ '@id': '_:conversation' }]), text: ['Hello'] };
          });
        });

        return { isFrozenInsideUpdater, received };
      })
      .then('should not receive the pending parent in isPartOf', (_, { received }) =>
        expect(received).not.toHaveProperty('isPartOf')
      )
      .and('should receive a writable node inside the updater', (_, { isFrozenInsideUpdater }) =>
        expect(isFrozenInsideUpdater).toBe(false)
      )
      .and('should freeze the node after the updater returns', (_, { received }) =>
        expect(Object.isFrozen(received)).toBe(true)
      )
      .and('should commit the message with the parent', ({ graph }) =>
        expect(graph.getSnapshot().get('_:m-1')).toEqual({
          '@id': '_:m-1',
          '@type': new Set(['Message']),
          isPartOf: new Set([{ '@id': '_:conversation' }]),
          text: ['Hello']
        })
      );

    bdd
      .given('a graph with a conversation and a message without parent', () => {
        const { controller, graph } = createGraph();

        controller.edit(transaction => {
          transaction.upsert('_:conversation', () => ({ '@id': '_:conversation', '@type': new Set(['Conversation']) }));
          upsertMessage(transaction, '_:m-1');
        });

        return { controller, graph };
      })
      .when(
        'the message is adopted via hasPart, confirmed, then upserted again in the same transaction',
        ({ controller }) => {
          let received: VettedNode | undefined;

          controller.edit(transaction => {
            transaction.upsert('_:conversation', node => ({ ...node!, hasPart: new Set([{ '@id': '_:m-1' }]) }));
            transaction.upsert('_:m-1', node => ({ ...node!, isPartOf: new Set([{ '@id': '_:conversation' }]) }));
            transaction.upsert('_:m-1', node => {
              received = node;

              return { ...node!, text: ['Hello'] };
            });
          });

          return received;
        }
      )
      .then('should receive the confirmed parent in isPartOf', (_, received) =>
        expect(received).toHaveProperty('isPartOf', new Set([{ '@id': '_:conversation' }]))
      )
      .and('should commit the message with the parent', ({ graph }) =>
        expect(graph.getSnapshot().get('_:m-1')).toHaveProperty('isPartOf', new Set([{ '@id': '_:conversation' }]))
      );

    bdd
      .given('a graph with a message', () => {
        const { controller, graph } = createGraph();

        controller.edit(transaction => upsertMessage(transaction, '_:m-1'));

        return { controller, graph };
      })
      .when('the message is upserted twice in a transaction, and the second updater throws', ({ controller }) => {
        let received: VettedNode | undefined;

        controller.edit(transaction => {
          transaction.upsert('_:m-1', node => ({ ...node!, text: ['Hello'] }));

          catchError(() =>
            transaction.upsert('_:m-1', node => {
              received = node;

              throw new Error('Artificial');
            })
          );
        });

        return received;
      })
      .then('should freeze the node received by the updater', (_, received) =>
        expect(Object.isFrozen(received)).toBe(true)
      )
      .and('should commit changes made by the first updater', ({ graph }) =>
        expect(graph.getSnapshot().get('_:m-1')).toHaveProperty('text', ['Hello'])
      );

    bdd
      .given('a graph with a message', () => {
        const { controller, graph } = createGraph();

        controller.edit(transaction => upsertMessage(transaction, '_:m-1'));

        return { controller, graph };
      })
      .when('the node received by the updater is cloned by JSON.parse(JSON.stringify())', ({ controller }) =>
        controller.edit(transaction => {
          transaction.upsert('_:m-1', node => ({ ...node!, text: ['Hello'] }));
          transaction.upsert('_:m-1', node => ({
            ...JSON.parse(JSON.stringify(node)),
            '@type': new Set(['Message']),
            text: ['World']
          }));
        })
      )
      .then('should commit the node', ({ graph }) =>
        expect(graph.getSnapshot().get('_:m-1')).toEqual({
          '@id': '_:m-1',
          '@type': new Set(['Message']),
          text: ['World']
        })
      );
  },
  NodeTest
);

scenario(
  'toJSON() on nodes',
  bdd => {
    bdd
      .given('a graph', () => createGraph())
      .when.oneOf<unknown>([
        [
          'the node has toJSON()',
          ({ controller }) =>
            catchError(() =>
              controller.edit(transaction =>
                transaction.upsert('_:m-1', () => ({
                  '@id': '_:m-1',
                  '@type': new Set(['Message']),
                  // @ts-expect-error toJSON() is not a valid property value.
                  toJSON: () => ({})
                }))
              )
            )
        ],
        [
          'the node inherits toJSON()',
          ({ controller }) =>
            catchError(() =>
              controller.edit(transaction =>
                transaction.upsert('_:m-1', () =>
                  Object.assign(Object.create({ toJSON: () => ({}) }), {
                    '@id': '_:m-1',
                    '@type': new Set(['Message'])
                  })
                )
              )
            )
        ],
        [
          'a node reference in a property value has toJSON()',
          ({ controller }) =>
            catchError(() =>
              controller.edit(transaction => {
                upsertMessage(transaction, '_:m-2');
                transaction.upsert('_:m-1', () => ({
                  '@id': '_:m-1',
                  '@type': new Set(['Message']),
                  citation: [Object.assign(Object.create({ toJSON: () => ({}) }), { '@id': '_:m-2' })]
                }));
              })
            )
        ],
        [
          'a property value array has toJSON()',
          ({ controller }) =>
            catchError(() =>
              controller.edit(transaction =>
                transaction.upsert('_:m-1', () => ({
                  '@id': '_:m-1',
                  '@type': new Set(['Message']),
                  text: Object.assign(['Hello, World!'], { toJSON: () => ['Aloha!'] })
                }))
              )
            )
        ],
        [
          'a node reference in isPartOf has toJSON()',
          ({ controller }) =>
            catchError(() =>
              controller.edit(transaction => {
                upsertMessage(transaction, '_:m-2');
                transaction.upsert('_:m-1', () => ({
                  '@id': '_:m-1',
                  '@type': new Set(['Message']),
                  isPartOf: new Set([Object.assign(Object.create({ toJSON: () => ({}) }), { '@id': '_:m-2' })])
                }));
              })
            )
        ]
      ])
      .then('should throw', (_, error) =>
        expect(error).toEqual(
          expect.objectContaining({ message: expect.stringMatching(/toJSON\(\) is not supported/u) })
        )
      )
      .and('should not change the graph', ({ graph }) => expect(graph.getSnapshot().size).toBe(0));

    bdd
      .given('a graph', () => createGraph())
      .when('a JSON literal has toJSON()', ({ controller }) =>
        controller.edit(transaction =>
          transaction.upsert('_:m-1', () => ({
            '@id': '_:m-1',
            '@type': new Set(['Message']),
            // @ts-expect-error Date is not a JSON value, but toJSON() is called inside JSON literal.
            data: [{ '@type': '@json', '@value': { date: new Date(Date.UTC(2026, 0, 1)) } }]
          }))
        )
      )
      .then('should call toJSON()', ({ graph }) =>
        expect(graph.getSnapshot().get('_:m-1')).toHaveProperty('data', [
          { '@type': '@json', '@value': { date: '2026-01-01T00:00:00.000Z' } }
        ])
      );
  },
  NodeTest
);

scenario(
  'non-plain objects on nodes',
  bdd => {
    class MessageNode {
      readonly '@id' = '_:m-1' as const;
      readonly '@type' = new Set(['Message']);
    }

    class NodeReference {
      readonly '@id' = '_:m-2' as const;
    }

    bdd
      .given('a graph', () => createGraph())
      .when.oneOf<unknown>([
        [
          'the node is a class instance',
          ({ controller }) =>
            catchError(() => controller.edit(transaction => transaction.upsert('_:m-1', () => new MessageNode())))
        ],
        [
          'the node inherits from a plain object',
          ({ controller }) =>
            catchError(() =>
              controller.edit(transaction =>
                transaction.upsert('_:m-1', () =>
                  Object.assign(Object.create({}), { '@id': '_:m-1', '@type': new Set(['Message']) })
                )
              )
            )
        ],
        [
          'a node reference in a property value is a class instance',
          ({ controller }) =>
            catchError(() =>
              controller.edit(transaction => {
                upsertMessage(transaction, '_:m-2');
                transaction.upsert('_:m-1', () => ({
                  '@id': '_:m-1',
                  '@type': new Set(['Message']),
                  citation: [new NodeReference()]
                }));
              })
            )
        ],
        [
          'a node reference in isPartOf is a class instance',
          ({ controller }) =>
            catchError(() =>
              controller.edit(transaction => {
                upsertMessage(transaction, '_:m-2');
                transaction.upsert('_:m-1', () => ({
                  '@id': '_:m-1',
                  '@type': new Set(['Message']),
                  isPartOf: new Set([new NodeReference()])
                }));
              })
            )
        ]
      ])
      .then('should throw', (_, error) =>
        expect(error).toEqual(expect.objectContaining({ message: expect.stringMatching(/must be plain objects/u) }))
      )
      .and('should not change the graph', ({ graph }) => expect(graph.getSnapshot().size).toBe(0));

    bdd
      .given('a graph', () => createGraph())
      .when('a property value array is a subclass of Array', ({ controller }) =>
        catchError(() =>
          controller.edit(transaction =>
            transaction.upsert('_:m-1', () => ({
              '@id': '_:m-1',
              '@type': new Set(['Message']),
              text: Object.setPrototypeOf(['Hello, World!'], Object.create(Array.prototype))
            }))
          )
        )
      )
      .then('should throw', (_, error) =>
        expect(error).toEqual(expect.objectContaining({ message: expect.stringMatching(/must be plain arrays/u) }))
      )
      .and('should not change the graph', ({ graph }) => expect(graph.getSnapshot().size).toBe(0));

    bdd
      .given('a graph', () => createGraph())
      .when('upserting a node and a node reference with null prototype', ({ controller }) =>
        controller.edit(transaction => {
          upsertMessage(transaction, '_:m-2');
          transaction.upsert('_:m-1', () =>
            Object.assign(Object.create(null), {
              '@id': '_:m-1',
              '@type': new Set(['Message']),
              citation: [Object.assign(Object.create(null), { '@id': '_:m-2' })]
            })
          );
        })
      )
      .then('should store the node as a plain object', ({ graph }) => {
        const node = graph.getSnapshot().get('_:m-1');

        expect(Object.getPrototypeOf(node)).toBe(Object.prototype);
        expect(node).toHaveProperty('citation', [{ '@id': '_:m-2' }]);
      });
  },
  NodeTest
);

scenario(
  'transaction methods inside an updater',
  bdd => {
    bdd
      .given('a graph with 2 messages and a listener', () => {
        const { controller, graph } = createGraph();
        const numCalls = { value: 0 };

        controller.edit(transaction => {
          upsertMessage(transaction, '_:m-1');
          upsertMessage(transaction, '_:m-2');
        });

        graph.subscribe(() => numCalls.value++);

        return { controller, numCalls, snapshot: graph.getSnapshot(), graph };
      })
      .when.oneOf<unknown>([
        [
          'upsert() is called inside the updater',
          ({ controller }) =>
            catchError(() =>
              controller.edit(transaction =>
                transaction.upsert('_:m-1', node => {
                  upsertMessage(transaction, '_:m-3');

                  return { ...node!, text: ['Hello'] };
                })
              )
            )
        ],
        [
          'delete() is called inside the updater',
          ({ controller }) =>
            catchError(() =>
              controller.edit(transaction =>
                transaction.upsert('_:m-1', node => {
                  transaction.delete('_:m-2');

                  return { ...node!, text: ['Hello'] };
                })
              )
            )
        ],
        [
          'upsert() is called inside a getter of the node returned by the updater',
          ({ controller }) =>
            catchError(() =>
              controller.edit(transaction =>
                transaction.upsert('_:m-1', node => ({
                  ...node!,
                  get text() {
                    upsertMessage(transaction, '_:m-3');

                    return ['Hello'];
                  }
                }))
              )
            )
        ]
      ])
      .then('should throw', (_, error) =>
        expect(error).toEqual(
          expect.objectContaining({
            message: expect.stringMatching(/^(delete|upsert)\(\) cannot be called inside an updater$/u)
          })
        )
      )
      .and('should not change the graph', ({ snapshot, graph }) => expect(graph.getSnapshot()).toBe(snapshot))
      .and('should not notify', ({ numCalls }) => expect(numCalls.value).toBe(0));

    bdd
      .given('a graph with 2 messages', () => {
        const { controller, graph } = createGraph();

        controller.edit(transaction => {
          upsertMessage(transaction, '_:m-1');
          upsertMessage(transaction, '_:m-2');
        });

        return { controller, m2: graph.getSnapshot().get('_:m-2'), graph };
      })
      .when.oneOf<{ readonly errors: readonly unknown[] }>([
        [
          'upsert() is called inside the updater and the error is caught',
          ({ controller }) => {
            const errors: unknown[] = [];

            controller.edit(transaction =>
              transaction.upsert('_:m-1', node => {
                errors.push(catchError(() => upsertMessage(transaction, '_:m-3')));
                errors.push(catchError(() => upsertMessage(transaction, '_:m-2', '_:m-1')));

                return { ...node!, text: ['Hello'] };
              })
            );

            return { errors };
          }
        ],
        [
          'delete() is called inside the updater and the error is caught',
          ({ controller }) => {
            const errors: unknown[] = [];

            controller.edit(transaction =>
              transaction.upsert('_:m-1', node => {
                errors.push(catchError(() => transaction.delete('_:m-2')));

                return { ...node!, text: ['Hello'] };
              })
            );

            return { errors };
          }
        ]
      ])
      .then('should throw inside the updater', (_, { errors }) => {
        expect(errors.length).toBeGreaterThan(0);

        for (const error of errors) {
          expect(error).toEqual(
            expect.objectContaining({ message: expect.stringMatching(/cannot be called inside an updater$/u) })
          );
        }
      })
      .and('should commit the outer upsert', ({ graph }) =>
        expect(graph.getSnapshot().get('_:m-1')).toEqual({
          '@id': '_:m-1',
          '@type': new Set(['Message']),
          text: ['Hello']
        })
      )
      .and('should not add the node of the nested upsert', ({ graph }) =>
        expect(graph.getSnapshot().has('_:m-3')).toBe(false)
      )
      .and('should not change the node of the nested call', ({ m2, graph }) =>
        expect(graph.getSnapshot().get('_:m-2')).toBe(m2)
      );

    bdd
      .given('a graph with 2 messages', () => {
        const { controller, graph } = createGraph();

        controller.edit(transaction => {
          upsertMessage(transaction, '_:m-1');
          upsertMessage(transaction, '_:m-2');
        });

        return { controller, graph };
      })
      .when.oneOf([
        [
          'upsert() and delete() are called after an updater returns',
          ({ controller }) =>
            controller.edit(transaction => {
              transaction.upsert('_:m-1', node => ({ ...node!, text: ['Hello'] }));
              upsertMessage(transaction, '_:m-3');
              transaction.delete('_:m-2');
            })
        ],
        [
          'upsert() and delete() are called after an updater throws and the error is caught',
          ({ controller }) =>
            controller.edit(transaction => {
              catchError(() =>
                transaction.upsert('_:m-1', () => {
                  throw new Error('artificial');
                })
              );
              transaction.upsert('_:m-1', node => ({ ...node!, text: ['Hello'] }));
              upsertMessage(transaction, '_:m-3');
              transaction.delete('_:m-2');
            })
        ]
      ])
      .then('should upsert', ({ graph }) => {
        expect(graph.getSnapshot().get('_:m-1')).toHaveProperty('text', ['Hello']);
        expect(graph.getSnapshot().has('_:m-3')).toBe(true);
      })
      .and('should delete', ({ graph }) => expect(graph.getSnapshot().has('_:m-2')).toBe(false));
  },
  NodeTest
);

scenario(
  'generated hasPart',
  bdd => {
    bdd
      .given('a graph with cross-referencing nodes', () => createGraphWithNodes())
      .when('the parent is read', ({ graph }) => graph.getSnapshot().get('_:conversation'))
      .then('should have an enumerable hasPart', (_, parent) =>
        expect(Object.keys(parent!)).toEqual(expect.arrayContaining(['hasPart']))
      )
      .and('should appear in spread', (_, parent) =>
        expect({ ...parent }).toHaveProperty('hasPart', new Set([{ '@id': '_:m-1' }, { '@id': '_:m-2' }]))
      )
      .and('should appear in JSON', (_, parent) =>
        expect(
          JSON.parse(JSON.stringify(parent, (_, value) => (value instanceof Set ? Array.from(value) : value)))
        ).toEqual({
          '@id': '_:conversation',
          '@type': ['Conversation'],
          hasPart: [{ '@id': '_:m-1' }, { '@id': '_:m-2' }]
        })
      )
      .and('should return the same Set on every access', (_, parent) => expect(parent!.hasPart).toBe(parent!.hasPart))
      .and('should be immutable', (_, parent) => {
        expect(Object.isFrozen(parent)).toBe(true);
        expect(() => Set.prototype.clear.call(parent!.hasPart)).toThrow(TypeError);
      });
  },
  NodeTest
);

scenario(
  'subscribe',
  bdd => {
    bdd
      .given('a graph with cross-referencing nodes and a listener', () => {
        const { controller, graph } = createGraphWithNodes();
        const calls: ReadonlySet<string>[] = [];

        graph.subscribe(affectedNodeIds => calls.push(affectedNodeIds));

        return { calls, controller, graph };
      })
      .when('a node is upserted', ({ controller }) =>
        controller.edit(transaction => transaction.upsert('_:m-1', node => ({ ...node!, text: ['Aloha'] })))
      )
      .then('should notify once with the upserted node ID', ({ calls }) =>
        expect(calls.map(ids => Array.from(ids))).toEqual([['_:m-1']])
      );

    bdd
      .given('a graph with cross-referencing nodes and a listener', () => {
        const { controller, graph } = createGraphWithNodes();
        const calls: ReadonlySet<string>[] = [];

        graph.subscribe(affectedNodeIds => calls.push(affectedNodeIds));

        return { calls, controller, graph };
      })
      .when('a referenced node is deleted', ({ controller }) =>
        controller.edit(transaction => transaction.delete('_:m-1'))
      )
      .then('should notify with the deleted node and nodes which references are removed', ({ calls }) =>
        expect(calls.map(ids => Array.from(ids).sort())).toEqual([['_:conversation', '_:m-1', '_:m-2']])
      );

    bdd
      .given('a graph with a conversation and a listener', () => {
        const { controller, graph } = createGraph();
        const calls: ReadonlySet<string>[] = [];

        controller.edit(transaction =>
          transaction.upsert('_:conversation', () => ({ '@id': '_:conversation', '@type': new Set(['Conversation']) }))
        );

        graph.subscribe(affectedNodeIds => calls.push(affectedNodeIds));

        return { calls, controller, graph };
      })
      .when('a child is upserted', ({ controller }) =>
        controller.edit(transaction =>
          transaction.upsert('_:m-1', () => ({
            '@id': '_:m-1',
            '@type': new Set(['Message']),
            isPartOf: new Set([{ '@id': '_:conversation' }])
          }))
        )
      )
      .then('should include the parent with generated hasPart', ({ calls }) =>
        expect(calls.map(ids => Array.from(ids).sort())).toEqual([['_:conversation', '_:m-1']])
      );

    bdd
      .given('a graph with cross-referencing nodes and a listener', () => {
        const { controller, graph } = createGraphWithNodes();
        const calls: ReadonlySet<string>[] = [];

        graph.subscribe(affectedNodeIds => calls.push(affectedNodeIds));

        controller.edit(transaction => transaction.upsert('_:m-1', node => ({ ...node!, text: ['Aloha'] })));

        return calls[0];
      })
      .when('the affected node IDs are modified', affectedNodeIds => [
        () => (affectedNodeIds as Set<string>).add('_:m-2'),
        () => Set.prototype.clear.call(affectedNodeIds)
      ])
      .then('should throw', (_, modifiers) => {
        for (const modify of modifiers) {
          expect(modify).toThrow(TypeError);
        }
      })
      .and('should not be modified', affectedNodeIds => expect(Array.from(affectedNodeIds ?? [])).toEqual(['_:m-1']));

    bdd
      .given('a graph with cross-referencing nodes and two listeners', () => {
        const { controller, graph } = createGraphWithNodes();
        const calls: ReadonlySet<string>[] = [];

        graph.subscribe(affectedNodeIds => calls.push(affectedNodeIds));
        graph.subscribe(affectedNodeIds => calls.push(affectedNodeIds));

        return { calls, controller, graph };
      })
      .when('a node is upserted', ({ controller }) =>
        controller.edit(transaction => transaction.upsert('_:m-1', node => ({ ...node!, text: ['Aloha'] })))
      )
      .then('should notify both listeners', ({ calls }) => expect(calls).toHaveLength(2));

    bdd
      .given('a graph with cross-referencing nodes and an unsubscribed listener', () => {
        const { controller, graph } = createGraphWithNodes();
        const calls: ReadonlySet<string>[] = [];

        graph.subscribe(affectedNodeIds => calls.push(affectedNodeIds))();

        return { calls, controller, graph };
      })
      .when('a node is upserted', ({ controller }) =>
        controller.edit(transaction => transaction.upsert('_:m-1', node => ({ ...node!, text: ['Aloha'] })))
      )
      .then('should not notify', ({ calls }) => expect(calls).toHaveLength(0));

    bdd
      .given('an empty graph', () => createGraph())
      .when('subscribe is called with a non-function', ({ graph }) =>
        catchError(() => graph.subscribe('not a function' as unknown as () => void))
      )
      .then('should throw', (_, error) => expect(error).toEqual(expect.any(TypeError)));
  },
  NodeTest
);

scenario(
  'snapshot',
  bdd => {
    bdd
      .given('a graph with cross-referencing nodes', () => {
        const { controller, graph } = createGraphWithNodes();

        return { controller, snapshots: [graph.getSnapshot()], graph };
      })
      .when('multiple transactions succeed', ({ controller, snapshots, graph }) => {
        controller.edit(transaction => transaction.upsert('_:m-1', node => ({ ...node!, text: ['Aloha'] })));
        snapshots.push(graph.getSnapshot());

        controller.edit(transaction => transaction.delete('_:m-2'));
        snapshots.push(graph.getSnapshot());

        controller.edit(transaction => {
          transaction.upsert('_:m-3', () => ({
            '@id': '_:m-3',
            '@type': new Set(['Message']),
            isPartOf: new Set([{ '@id': '_:conversation' }])
          }));
        });
        snapshots.push(graph.getSnapshot());

        return snapshots;
      })
      .then('every snapshot should keep its own nodes', (_, snapshots) =>
        expect(snapshots.map(snapshot => Array.from(snapshot.keys()).sort())).toEqual([
          ['_:conversation', '_:m-1', '_:m-2'],
          ['_:conversation', '_:m-1', '_:m-2'],
          ['_:conversation', '_:m-1'],
          ['_:conversation', '_:m-1', '_:m-3']
        ])
      )
      .and('every snapshot should keep its own node values', (_, snapshots) => {
        expect(snapshots.map(snapshot => snapshot.get('_:m-1'))).toEqual([
          expect.objectContaining({ text: ['Hello'] }),
          expect.objectContaining({ text: ['Aloha'] }),
          expect.objectContaining({ text: ['Aloha'] }),
          expect.objectContaining({ text: ['Aloha'] })
        ]);
        expect(snapshots.map(snapshot => getPartIdsOf(snapshot, '_:conversation', 'hasPart'))).toEqual([
          ['_:m-1', '_:m-2'],
          ['_:m-1', '_:m-2'],
          ['_:m-1'],
          ['_:m-1', '_:m-3']
        ]);
      })
      .and('every snapshot should have the size of its own', (_, snapshots) =>
        expect(snapshots.map(snapshot => snapshot.size)).toEqual([3, 3, 2, 3])
      )
      .and('snapshot should be read-only', (_, snapshots) =>
        expect(() => (snapshots[0] as Map<string, unknown>).set('_:m-9', {})).toThrow(TypeError)
      );

    bdd
      .given('a graph with cross-referencing nodes', () => createGraphWithNodes())
      .when(
        'a node referenced by another node is deleted in a failed transaction, then in a successful one',
        ({ controller, graph }) => {
          catchError(() =>
            controller.edit(transaction => {
              transaction.delete('_:m-1');

              throw new Error('Artificial');
            })
          );

          controller.edit(transaction => transaction.delete('_:m-1'));

          return graph.getSnapshot();
        }
      )
      .then('should remove references to the deleted node', (_, snapshot) => {
        expect(getPartIdsOf(snapshot, '_:conversation', 'hasPart')).toEqual(['_:m-2']);
        expect(snapshot.get('_:m-2')).not.toHaveProperty('citation', expect.arrayContaining([{ '@id': '_:m-1' }]));
        expect(snapshot.get('_:m-2')).not.toHaveProperty('mentions');
      });
  },
  NodeTest
);

function upsertDatedMessage(
  transaction: GraphTransaction,
  id: `_:${string}`,
  parentIds: readonly `_:${string}`[],
  dateCreated?: number | string | undefined
): void {
  transaction.upsert(id, () => ({
    '@id': id,
    '@type': new Set(['Message']),
    // Number is seconds since 2026-01-01T00:00:00Z.
    ...(typeof dateCreated === 'number'
      ? { dateCreated: new Date(Date.UTC(2026, 0, 1) + dateCreated * 1_000).toISOString() }
      : typeof dateCreated === 'string'
        ? { dateCreated }
        : {}),
    isPartOf: new Set(parentIds.map(parentId => ({ '@id': parentId })))
  }));
}

function createGraphWithConversations() {
  const { controller, graph } = createGraph();

  controller.edit(transaction => {
    transaction.upsert('_:c-1', () => ({ '@id': '_:c-1', '@type': new Set(['Conversation']) }));
    transaction.upsert('_:c-2', () => ({ '@id': '_:c-2', '@type': new Set(['Conversation']) }));
  });

  return { controller, graph };
}

function getSortedPartIdsOf(
  graph: Graph,
  parentId: `_:${string}`,
  order?: GetSortedPartsInit['order'] | undefined
): string[] {
  return Array.from(graph.getSortedParts(parentId, { by: 'dateCreated', order }), child => child['@id']);
}

scenario(
  'getSortedParts',
  bdd => {
    bdd
      .given('a graph with conversations', () => createGraphWithConversations())
      .when('children are added out of order', ({ controller }) =>
        controller.edit(transaction => {
          upsertDatedMessage(transaction, '_:m-3', ['_:c-1'], 3);
          upsertDatedMessage(transaction, '_:m-1', ['_:c-1'], 1);
          upsertDatedMessage(transaction, '_:m-2', ['_:c-1'], 2);
        })
      )
      .then('should sort by dateCreated', ({ graph }) =>
        expect(getSortedPartIdsOf(graph, '_:c-1')).toEqual(['_:m-1', '_:m-2', '_:m-3'])
      )
      .and('should return the children nodes', ({ graph }) => {
        const snapshot = graph.getSnapshot();

        expect(Array.from(graph.getSortedParts('_:c-1', { by: 'dateCreated' }))).toEqual([
          snapshot.get('_:m-1'),
          snapshot.get('_:m-2'),
          snapshot.get('_:m-3')
        ]);
      })
      .and('should not affect other parent', ({ graph }) => expect(getSortedPartIdsOf(graph, '_:c-2')).toEqual([]));

    bdd
      .given('a graph with conversations', () => createGraphWithConversations())
      .when('children are added in multiple transactions out of order', ({ controller }) => {
        for (const dateCreated of [5, 1, 4, 2, 3]) {
          controller.edit(transaction => upsertDatedMessage(transaction, `_:m-${dateCreated}`, ['_:c-1'], dateCreated));
        }
      })
      .then('should sort by dateCreated', ({ graph }) =>
        expect(getSortedPartIdsOf(graph, '_:c-1')).toEqual(['_:m-1', '_:m-2', '_:m-3', '_:m-4', '_:m-5'])
      );

    bdd
      .given('a graph with conversations', () => createGraphWithConversations())
      .when('children without dateCreated are added', ({ controller }) =>
        controller.edit(transaction => {
          upsertDatedMessage(transaction, '_:m-b', ['_:c-1']);
          upsertDatedMessage(transaction, '_:m-2', ['_:c-1'], 2);
          upsertDatedMessage(transaction, '_:m-a', ['_:c-1']);
          upsertDatedMessage(transaction, '_:m-1', ['_:c-1'], 1);
        })
      )
      .then('should put them at the end, sorted by @id', ({ graph }) =>
        expect(getSortedPartIdsOf(graph, '_:c-1')).toEqual(['_:m-1', '_:m-2', '_:m-a', '_:m-b'])
      );

    bdd
      .given('a graph with conversations', () => createGraphWithConversations())
      .when('children sharing same dateCreated are added', ({ controller }) => {
        controller.edit(transaction => upsertDatedMessage(transaction, '_:m-c', ['_:c-1'], 1));
        controller.edit(transaction => upsertDatedMessage(transaction, '_:m-a', ['_:c-1'], 1));
        controller.edit(transaction => upsertDatedMessage(transaction, '_:m-0', ['_:c-1'], 2));
        controller.edit(transaction => upsertDatedMessage(transaction, '_:m-b', ['_:c-1'], 1));
      })
      .then('should sort them by @id', ({ graph }) =>
        expect(getSortedPartIdsOf(graph, '_:c-1')).toEqual(['_:m-a', '_:m-b', '_:m-c', '_:m-0'])
      );

    bdd
      .given('a graph with 3 sorted children', () => {
        const { controller, graph } = createGraphWithConversations();

        controller.edit(transaction => {
          upsertDatedMessage(transaction, '_:m-1', ['_:c-1'], 1);
          upsertDatedMessage(transaction, '_:m-2', ['_:c-1'], 2);
          upsertDatedMessage(transaction, '_:m-3', ['_:c-1'], 3);
        });

        return { controller, graph };
      })
      .when('dateCreated of a child is changed', ({ controller }) =>
        controller.edit(transaction => upsertDatedMessage(transaction, '_:m-1', ['_:c-1'], 4))
      )
      .then('should re-sort', ({ graph }) =>
        expect(getSortedPartIdsOf(graph, '_:c-1')).toEqual(['_:m-2', '_:m-3', '_:m-1'])
      );

    bdd
      .given('a graph with 3 sorted children and a result of getSortedParts()', () => {
        const { controller, graph } = createGraphWithConversations();

        controller.edit(transaction => {
          upsertDatedMessage(transaction, '_:m-1', ['_:c-1'], 1);
          upsertDatedMessage(transaction, '_:m-2', ['_:c-1'], 2);
          upsertDatedMessage(transaction, '_:m-3', ['_:c-1'], 3);
        });

        const snapshot = graph.getSnapshot();

        return { children: graph.getSortedParts('_:c-1', { by: 'dateCreated' }), controller, snapshot, graph };
      })
      .when('a child is removed, a child is deleted, and a child is added', ({ controller }) =>
        controller.edit(transaction => {
          upsertDatedMessage(transaction, '_:m-1', [], 1);
          transaction.delete('_:m-2');
          upsertDatedMessage(transaction, '_:m-0', ['_:c-1'], 0);
        })
      )
      .then('should update the sorted children', ({ graph }) =>
        expect(getSortedPartIdsOf(graph, '_:c-1')).toEqual(['_:m-0', '_:m-3'])
      )
      .and('should keep the earlier result unchanged', ({ children, snapshot }) =>
        expect(Array.from(children)).toEqual([snapshot.get('_:m-1'), snapshot.get('_:m-2'), snapshot.get('_:m-3')])
      );

    bdd
      .given('a graph with a child in a conversation', () => {
        const { controller, graph } = createGraphWithConversations();

        controller.edit(transaction => upsertDatedMessage(transaction, '_:m-1', ['_:c-1'], 1));

        return { controller, graph };
      })
      .when('the child is moved to another conversation', ({ controller }) =>
        controller.edit(transaction => upsertDatedMessage(transaction, '_:m-1', ['_:c-2'], 1))
      )
      .then('should remove from the previous parent', ({ graph }) =>
        expect(getSortedPartIdsOf(graph, '_:c-1')).toEqual([])
      )
      .and('should add to the new parent', ({ graph }) =>
        expect(getSortedPartIdsOf(graph, '_:c-2')).toEqual(['_:m-1'])
      );

    bdd
      .given('a graph with conversations', () => createGraphWithConversations())
      .when('a child is part of 2 parents', ({ controller }) =>
        controller.edit(transaction => {
          upsertDatedMessage(transaction, '_:m-2', ['_:c-1', '_:c-2'], 2);
          upsertDatedMessage(transaction, '_:m-1', ['_:c-1'], 1);
          upsertDatedMessage(transaction, '_:m-3', ['_:c-2'], 3);
        })
      )
      .then('should appear in both parents', ({ graph }) => {
        expect(getSortedPartIdsOf(graph, '_:c-1')).toEqual(['_:m-1', '_:m-2']);
        expect(getSortedPartIdsOf(graph, '_:c-2')).toEqual(['_:m-2', '_:m-3']);
      });

    bdd
      .given('a graph with a child shared by 2 parents, first in one and last in another', () => {
        const { controller, graph } = createGraphWithConversations();

        controller.edit(transaction => {
          upsertDatedMessage(transaction, '_:m-1', ['_:c-1'], 1);
          upsertDatedMessage(transaction, '_:m-shared', ['_:c-1', '_:c-2'], 2);
          upsertDatedMessage(transaction, '_:m-3', ['_:c-1'], 3);
          upsertDatedMessage(transaction, '_:m-0', ['_:c-2'], 0);
          upsertDatedMessage(transaction, '_:m-x', ['_:c-2'], 1);
        });

        return { controller, graph };
      })
      .when.oneOf<readonly [readonly string[], readonly string[]]>([
        [
          'nothing is changed',
          () => [
            ['_:m-1', '_:m-shared', '_:m-3'],
            ['_:m-0', '_:m-x', '_:m-shared']
          ]
        ],
        [
          'dateCreated of the shared child is changed',
          ({ controller }) => {
            controller.edit(transaction => upsertDatedMessage(transaction, '_:m-shared', ['_:c-1', '_:c-2'], 0.5));

            return [
              ['_:m-shared', '_:m-1', '_:m-3'],
              ['_:m-0', '_:m-shared', '_:m-x']
            ];
          }
        ],
        [
          'the shared child leaves 1 parent',
          ({ controller }) => {
            controller.edit(transaction => upsertDatedMessage(transaction, '_:m-shared', ['_:c-2'], 2));

            return [
              ['_:m-1', '_:m-3'],
              ['_:m-0', '_:m-x', '_:m-shared']
            ];
          }
        ],
        [
          'the shared child is deleted',
          ({ controller }) => {
            controller.edit(transaction => transaction.delete('_:m-shared'));

            return [
              ['_:m-1', '_:m-3'],
              ['_:m-0', '_:m-x']
            ];
          }
        ],
        [
          'a parent is deleted',
          ({ controller }) => {
            controller.edit(transaction => transaction.delete('_:c-1'));

            return [[], ['_:m-0', '_:m-x', '_:m-shared']];
          }
        ]
      ])
      .then('should sort the first parent properly', ({ graph }, [expected]) =>
        expect(getSortedPartIdsOf(graph, '_:c-1')).toEqual(expected)
      )
      .and('should sort the second parent properly', ({ graph }, [, expected]) =>
        expect(getSortedPartIdsOf(graph, '_:c-2')).toEqual(expected)
      );

    bdd
      .given('a graph with a child in a conversation', () => {
        const { controller, graph } = createGraphWithConversations();

        controller.edit(transaction => upsertDatedMessage(transaction, '_:m-1', ['_:c-1'], 1));

        return { controller, parent: graph.getSnapshot().get('_:c-1'), graph };
      })
      .when('the child is updated without changing dateCreated and isPartOf', ({ controller }) =>
        controller.edit(transaction =>
          transaction.upsert('_:m-1', node => ({ ...node!, '@id': '_:m-1', text: ['Hello, World!'] }))
        )
      )
      .then('should not change the parent', ({ parent, graph }) =>
        expect(graph.getSnapshot().get('_:c-1')).toBe(parent)
      )
      .and('should return the updated child', ({ graph }) =>
        expect(Array.from(graph.getSortedParts('_:c-1', { by: 'dateCreated' }))[0]).toBe(
          graph.getSnapshot().get('_:m-1')
        )
      );

    bdd
      .given('a graph with a child in a conversation', () => {
        const { controller, graph } = createGraphWithConversations();

        controller.edit(transaction => upsertDatedMessage(transaction, '_:m-1', ['_:c-1'], 1));

        return { controller, graph };
      })
      .when('the parent is updated', ({ controller }) =>
        controller.edit(transaction =>
          transaction.upsert('_:c-1', node => ({ ...node!, '@id': '_:c-1', name: ['Conversation 1'] }))
        )
      )
      .then('should keep sorted children', ({ graph }) =>
        expect(getSortedPartIdsOf(graph, '_:c-1')).toEqual(['_:m-1'])
      );

    bdd
      .given('a graph with a child in a conversation', () => {
        const { controller, graph } = createGraphWithConversations();

        controller.edit(transaction => upsertDatedMessage(transaction, '_:m-1', ['_:c-1'], 1));

        return { controller, graph };
      })
      .when('a transaction adding a child failed', ({ controller }) =>
        catchError(() =>
          controller.edit(transaction => {
            upsertDatedMessage(transaction, '_:m-0', ['_:c-1'], 0);

            throw new Error('Artificial');
          })
        )
      )
      .then('should keep sorted children', ({ graph }) =>
        expect(getSortedPartIdsOf(graph, '_:c-1')).toEqual(['_:m-1'])
      );

    bdd
      .given('a graph with a child in a conversation', () => {
        const { controller, graph } = createGraphWithConversations();

        controller.edit(transaction => upsertDatedMessage(transaction, '_:m-1', ['_:c-1'], 1));

        return { controller, graph };
      })
      .when('the parent is deleted and re-created in same transaction', ({ controller }) =>
        controller.edit(transaction => {
          transaction.delete('_:c-1');
          transaction.upsert('_:c-1', () => ({
            '@id': '_:c-1',
            '@type': new Set(['Conversation']),
            hasPart: new Set([{ '@id': '_:m-2' }])
          }));
          upsertDatedMessage(transaction, '_:m-2', ['_:c-1'], 2);
        })
      )
      .then('should only have the new child', ({ graph }) =>
        expect(getSortedPartIdsOf(graph, '_:c-1')).toEqual(['_:m-2'])
      );

    bdd
      .given('a graph with a parent with children', () => {
        const { controller, graph } = createGraphWithConversations();

        controller.edit(transaction => upsertDatedMessage(transaction, '_:m-1', ['_:c-1'], 1));

        return graph;
      })
      .when('getSortedParts() is called', graph => graph.getSortedParts('_:c-1', { by: 'dateCreated' }))
      .then('should be iterable multiple times', (_, children) => {
        expect(Array.from(children, child => child['@id'])).toEqual(['_:m-1']);
        expect(Array.from(children, child => child['@id'])).toEqual(['_:m-1']);
      })
      .and('should be frozen', (_, children) => expect(Object.isFrozen(children)).toBe(true));

    bdd
      .given('a graph with 3 sorted children and a started iteration', () => {
        const { controller, graph } = createGraphWithConversations();

        controller.edit(transaction => {
          upsertDatedMessage(transaction, '_:m-1', ['_:c-1'], 1);
          upsertDatedMessage(transaction, '_:m-2', ['_:c-1'], 2);
          upsertDatedMessage(transaction, '_:m-3', ['_:c-1'], 3);
        });

        const iterator = graph.getSortedParts('_:c-1', { by: 'dateCreated' })[Symbol.iterator]();

        return { controller, firstChild: iterator.next().value, iterator };
      })
      .when('children are changed while iterating', ({ controller }) =>
        controller.edit(transaction => {
          transaction.delete('_:m-2');
          upsertDatedMessage(transaction, '_:m-1.5', ['_:c-1'], 1.5);
          upsertDatedMessage(transaction, '_:m-4', ['_:c-1'], 4);
        })
      )
      .then('should continue the iteration without the changes', ({ firstChild, iterator }) => {
        expect(firstChild?.['@id']).toBe('_:m-1');
        expect(Array.from({ [Symbol.iterator]: () => iterator }, child => child['@id'])).toEqual(['_:m-2', '_:m-3']);
      });

    bdd
      .given('a graph with conversations', () => createGraphWithConversations())
      .when('getSortedParts() is called on a node without children', ({ graph }) =>
        graph.getSortedParts('_:c-1', { by: 'dateCreated' })
      )
      .then('should return an empty iterable', (_, children) => expect(Array.from(children)).toEqual([]));

    bdd
      .given('a graph with conversations', () => createGraphWithConversations())
      .when('getSortedParts() is called on a node not in the graph', ({ graph }) =>
        graph.getSortedParts('_:unknown', { by: 'dateCreated' })
      )
      .then('should return an empty iterable', (_, children) => expect(Array.from(children)).toEqual([]));

    bdd
      .given('a graph with conversations', () => createGraphWithConversations())
      .when.oneOf<unknown>([
        [
          'getSortedParts() is called with a non-string',
          ({ graph }) => catchError(() => graph.getSortedParts({} as NodeIdentifier, { by: 'dateCreated' }))
        ],
        [
          'getSortedParts() is called with an invalid ID',
          ({ graph }) => catchError(() => graph.getSortedParts('m-1' as NodeIdentifier, { by: 'dateCreated' }))
        ],
        [
          'getSortedParts() is called without init',
          ({ graph }) =>
            catchError(() =>
              (graph.getSortedParts as (id: NodeIdentifier) => Iterable<VettedNode>).call(graph, '_:c-1')
            )
        ],
        [
          'getSortedParts() is called with unsupported by',
          ({ graph }) =>
            catchError(() => graph.getSortedParts('_:c-1', { by: 'position' } as unknown as GetSortedPartsInit))
        ],
        [
          'getSortedParts() is called with sortBy instead of by',
          ({ graph }) =>
            catchError(() => graph.getSortedParts('_:c-1', { sortBy: 'dateCreated' } as unknown as GetSortedPartsInit))
        ],
        [
          'getSortedParts() is called with unsupported order',
          ({ graph }) =>
            catchError(() =>
              graph.getSortedParts('_:c-1', { by: 'dateCreated', order: 'random' } as unknown as GetSortedPartsInit)
            )
        ]
      ])
      .then('should throw', (_, error) => expect(error).toBeTruthy());
  },
  NodeTest
);

scenario(
  'getSortedParts with order',
  bdd => {
    bdd
      .given('a graph with sorted children, some without dateCreated', () => {
        const { controller, graph } = createGraphWithConversations();

        controller.edit(transaction => {
          upsertDatedMessage(transaction, '_:m-3', ['_:c-1'], 3);
          upsertDatedMessage(transaction, '_:m-b', ['_:c-1']);
          upsertDatedMessage(transaction, '_:m-1', ['_:c-1'], 1);
          upsertDatedMessage(transaction, '_:m-a', ['_:c-1']);
          upsertDatedMessage(transaction, '_:m-2', ['_:c-1'], 2);
        });

        return { controller, graph };
      })
      .when.oneOf<readonly string[]>([
        ['getSortedParts() is called without order', ({ graph }) => getSortedPartIdsOf(graph, '_:c-1')],
        [
          'getSortedParts() is called with order of undefined',
          ({ graph }) => getSortedPartIdsOf(graph, '_:c-1', undefined)
        ],
        ['getSortedParts() is called with order of "asc"', ({ graph }) => getSortedPartIdsOf(graph, '_:c-1', 'asc')]
      ])
      .then('should sort in ascending order', (_, ids) =>
        expect(ids).toEqual(['_:m-1', '_:m-2', '_:m-3', '_:m-a', '_:m-b'])
      );

    bdd
      .given('a graph with sorted children, some without dateCreated', () => {
        const { controller, graph } = createGraphWithConversations();

        controller.edit(transaction => {
          upsertDatedMessage(transaction, '_:m-3', ['_:c-1'], 3);
          upsertDatedMessage(transaction, '_:m-b', ['_:c-1']);
          upsertDatedMessage(transaction, '_:m-1', ['_:c-1'], 1);
          upsertDatedMessage(transaction, '_:m-a', ['_:c-1']);
          upsertDatedMessage(transaction, '_:m-2', ['_:c-1'], 2);
        });

        return { controller, graph };
      })
      .when('getSortedParts() is called with order of "desc"', ({ graph }) =>
        graph.getSortedParts('_:c-1', { by: 'dateCreated', order: 'desc' })
      )
      .then('should sort in descending order, the exact reverse of ascending order', (_, children) =>
        expect(Array.from(children, child => child['@id'])).toEqual(['_:m-b', '_:m-a', '_:m-3', '_:m-2', '_:m-1'])
      )
      .and('should return the children nodes', ({ graph }, children) => {
        const snapshot = graph.getSnapshot();

        expect(Array.from(children)).toEqual(['_:m-b', '_:m-a', '_:m-3', '_:m-2', '_:m-1'].map(id => snapshot.get(id)));
      })
      .and('should be iterable multiple times', (_, children) =>
        expect(Array.from(children)).toEqual(Array.from(children))
      );

    bdd
      .given('a graph with 3 sorted children and a result of getSortedParts() in descending order', () => {
        const { controller, graph } = createGraphWithConversations();

        controller.edit(transaction => {
          upsertDatedMessage(transaction, '_:m-1', ['_:c-1'], 1);
          upsertDatedMessage(transaction, '_:m-2', ['_:c-1'], 2);
          upsertDatedMessage(transaction, '_:m-3', ['_:c-1'], 3);
        });

        return { children: graph.getSortedParts('_:c-1', { by: 'dateCreated', order: 'desc' }), controller, graph };
      })
      .when('a child is deleted and a child is added', ({ controller }) =>
        controller.edit(transaction => {
          transaction.delete('_:m-2');
          upsertDatedMessage(transaction, '_:m-4', ['_:c-1'], 4);
        })
      )
      .then('the previous result should not be affected', ({ children }) =>
        expect(Array.from(children, child => child['@id'])).toEqual(['_:m-3', '_:m-2', '_:m-1'])
      )
      .and('should return the changes in descending order', ({ graph }) =>
        expect(getSortedPartIdsOf(graph, '_:c-1', 'desc')).toEqual(['_:m-4', '_:m-3', '_:m-1'])
      );

    bdd
      .given('a graph with conversations', () => createGraphWithConversations())
      .when('getSortedParts() is called with order of "desc" on a parent without children', ({ graph }) =>
        getSortedPartIdsOf(graph, '_:c-1', 'desc')
      )
      .then('should return an empty iterable', (_, ids) => expect(ids).toEqual([]));
  },
  NodeTest
);

scenario(
  'dateCreated',
  bdd => {
    for (const [name, dateCreated] of [
      ['a number', 1_700_000_000_000],
      ['a date-only string', '2026-01-01'],
      ['a timestamp without time zone', '2026-01-01T00:00:00'],
      ['an invalid month', '2026-13-01T00:00:00Z'],
      ['a non-timestamp string', 'yesterday'],
      ['a Date', new Date(0)],
      ['a set of strings', new Set(['2026-01-01T00:00:00Z'])]
    ] satisfies [string, unknown][]) {
      bdd
        .given('a graph with conversations', () => createGraphWithConversations())
        .when(`a node with dateCreated of ${name} is upserted`, ({ controller }) =>
          catchError(() =>
            controller.edit(transaction =>
              transaction.upsert(
                '_:m-1',
                () => ({ '@id': '_:m-1', '@type': new Set(['Message']), dateCreated }) as unknown as VettedNode
              )
            )
          )
        )
        .then('should throw', (_, error) => expect(error).toBeTruthy())
        .and('should not add the node', ({ graph }) => expect(graph.getSnapshot().has('_:m-1')).toBe(false));
    }

    for (const dateCreated of ['2026-01-01T00:00:00Z', '2026-01-01T00:00:00.123Z', '2026-01-01T08:00:00+08:00']) {
      bdd
        .given('a graph with conversations', () => createGraphWithConversations())
        .when(`a node with dateCreated of "${dateCreated}" is upserted`, ({ controller }) =>
          controller.edit(transaction => upsertDatedMessage(transaction, '_:m-1', [], dateCreated))
        )
        .then('should add the node as-is', ({ graph }) =>
          expect(graph.getSnapshot().get('_:m-1')).toHaveProperty('dateCreated', dateCreated)
        );
    }

    bdd
      .given('a graph with conversations', () => createGraphWithConversations())
      .when('children with dateCreated in different time zones are added', ({ controller }) =>
        controller.edit(transaction => {
          // 2026-01-01T00:00:00Z
          upsertDatedMessage(transaction, '_:m-a', ['_:c-1'], '2026-01-01T00:00:00Z');
          // 2025-12-31T23:30:00Z, earlier than "_:m-a", but sorted after it if compared as string.
          upsertDatedMessage(transaction, '_:m-b', ['_:c-1'], '2026-01-01T01:30:00+02:00');
          // 2026-01-01T00:00:00.500Z
          upsertDatedMessage(transaction, '_:m-c', ['_:c-1'], '2025-12-31T19:00:00.5-05:00');
        })
      )
      .then('should sort as Date', ({ graph }) =>
        expect(getSortedPartIdsOf(graph, '_:c-1')).toEqual(['_:m-b', '_:m-a', '_:m-c'])
      );

    bdd
      .given('a graph with 2 children of same dateCreated in different time zones', () => {
        const { controller, graph } = createGraphWithConversations();

        controller.edit(transaction => {
          upsertDatedMessage(transaction, '_:m-2', ['_:c-1'], '2026-01-01T02:00:00+02:00');
          upsertDatedMessage(transaction, '_:m-1', ['_:c-1'], '2026-01-01T00:00:00Z');
        });

        return { controller, graph };
      })
      .when('getSortedParts() is called', ({ graph }) => getSortedPartIdsOf(graph, '_:c-1'))
      .then('should sort by @id', (_, ids) => expect(ids).toEqual(['_:m-1', '_:m-2']));
  },
  NodeTest
);

scenario(
  'upsert with JSON literal',
  bdd => {
    bdd
      .given('an empty graph', () => createGraph())
      .when('a node with a JSON literal which is not plain JSON is upserted', ({ controller }) => {
        const json = { a: [undefined], date: new Date(0), nan: NaN, undefined };

        controller.edit(transaction =>
          transaction.upsert('_:m-1', () => ({
            '@id': '_:m-1',
            '@type': new Set(['Message']),
            // @ts-expect-error Value which is not plain JSON (e.g. `Date`) is not a valid JSON value.
            encoding: [{ '@type': '@json', '@value': json }]
          }))
        );

        return json;
      })
      .then('should store the JSON literal as JSON.parse(JSON.stringify())', ({ graph }, json) =>
        expect(getPath(graph.getSnapshot().get('_:m-1'), 'encoding', 0, '@value')).toEqual(
          JSON.parse(JSON.stringify(json))
        )
      )
      .and('should store Date as ISO string, NaN as null, and undefined in array as null', ({ graph }) =>
        expect(getPath(graph.getSnapshot().get('_:m-1'), 'encoding', 0, '@value')).toEqual({
          a: [null],
          date: '1970-01-01T00:00:00.000Z',
          nan: null
        })
      );
  },
  NodeTest
);

function createGraphWithIdentifiers() {
  const { controller, graph } = createGraph();
  const calls: string[][] = [];

  controller.edit(transaction => {
    transaction.upsert('_:m-1', () => ({
      '@id': '_:m-1',
      '@type': new Set(['Message']),
      identifier: new Set(['https://example.com/m-1', '_:client-1'] as const)
    }));

    transaction.upsert('_:m-2', () => ({
      '@id': '_:m-2',
      '@type': new Set(['Message']),
      identifier: new Set(['_:client-2'] as const)
    }));
  });

  graph.subscribe(affectedIds => calls.push(Array.from(affectedIds).sort()));

  return { calls, controller, graph };
}

scenario(
  'identifier',
  bdd => {
    bdd
      .given('a graph with nodes with alternate identifiers', () => createGraphWithIdentifiers())
      .when('queryByIdentifier() is called with @id, alternate identifiers, and an unknown identifier', ({ graph }) =>
        (['_:m-1', 'https://example.com/m-1', '_:client-1', '_:client-2', '_:unknown'] as const).map(identifier =>
          graph.queryByIdentifier(identifier)
        )
      )
      .then('should return the node matching either @id or alternate identifier', ({ graph }, nodes) =>
        expect(nodes).toEqual([
          graph.getSnapshot().get('_:m-1'),
          graph.getSnapshot().get('_:m-1'),
          graph.getSnapshot().get('_:m-1'),
          graph.getSnapshot().get('_:m-2'),
          undefined
        ])
      )
      .and('should return the same node object as the snapshot', ({ graph }, nodes) =>
        expect(nodes[1]).toBe(graph.getSnapshot().get('_:m-1'))
      )
      .and('should store identifier as an immutable Set', ({ graph }) => {
        const identifier = graph.getSnapshot().get('_:m-1')?.identifier;

        expect(identifier).toEqual(new Set(['https://example.com/m-1', '_:client-1']));
        expect(() => Set.prototype.clear.call(identifier)).toThrow(TypeError);
      });

    bdd
      .given('a graph with nodes with alternate identifiers', () => createGraphWithIdentifiers())
      .when('identifier of a node is changed by upsert', ({ controller }) =>
        controller.edit(transaction =>
          transaction.upsert('_:m-1', node => ({
            ...node!,
            identifier: new Set(['_:client-1', '_:server-1'] as const)
          }))
        )
      )
      .then('should find the node by the new identifier', ({ graph }) =>
        expect(graph.queryByIdentifier('_:server-1')).toBe(graph.getSnapshot().get('_:m-1'))
      )
      .and('should find the node by the unchanged identifier', ({ graph }) =>
        expect(graph.queryByIdentifier('_:client-1')).toBe(graph.getSnapshot().get('_:m-1'))
      )
      .and('should not find the node by the removed identifier', ({ graph }) =>
        expect(graph.queryByIdentifier('https://example.com/m-1')).toBeUndefined()
      )
      .and('should notify with @id and identifiers before and after the change', ({ calls }) =>
        expect(calls).toEqual([['_:client-1', '_:m-1', '_:server-1', 'https://example.com/m-1']])
      );

    bdd
      .given('a graph with nodes with alternate identifiers', () => createGraphWithIdentifiers())
      .when('identifier of a node is removed by upsert', ({ controller }) =>
        controller.edit(transaction =>
          transaction.upsert('_:m-2', node => {
            const { identifier: _, ...rest } = node!;

            return rest;
          })
        )
      )
      .then('should not find the node by the removed identifier', ({ graph }) =>
        expect(graph.queryByIdentifier('_:client-2')).toBeUndefined()
      )
      .and('should still find the node by @id', ({ graph }) =>
        expect(graph.queryByIdentifier('_:m-2')).toBe(graph.getSnapshot().get('_:m-2'))
      )
      .and('should notify with @id and the removed identifier', ({ calls }) =>
        expect(calls).toEqual([['_:client-2', '_:m-2']])
      );

    bdd
      .given('a graph with nodes with alternate identifiers', () => createGraphWithIdentifiers())
      .when('a node is upserted without changing identifier', ({ controller }) =>
        controller.edit(transaction => transaction.upsert('_:m-2', node => ({ ...node!, text: ['Aloha'] })))
      )
      .then('should notify with @id and identifiers of the node', ({ calls }) =>
        expect(calls).toEqual([['_:client-2', '_:m-2']])
      );

    bdd
      .given('a graph with nodes with alternate identifiers', () => createGraphWithIdentifiers())
      .when('a node is deleted', ({ controller }) => controller.edit(transaction => transaction.delete('_:m-1')))
      .then('should notify with @id and identifiers of the deleted node', ({ calls }) =>
        expect(calls).toEqual([['_:client-1', '_:m-1', 'https://example.com/m-1']])
      )
      .and('should not find the deleted node by @id or identifier', ({ graph }) => {
        expect(graph.queryByIdentifier('_:m-1')).toBeUndefined();
        expect(graph.queryByIdentifier('_:client-1')).toBeUndefined();
        expect(graph.queryByIdentifier('https://example.com/m-1')).toBeUndefined();
      });

    bdd
      .given('a graph with nodes with alternate identifiers', () => createGraphWithIdentifiers())
      .when(
        'a node is deleted and its identifier is reused by another node in the same transaction',
        ({ controller }) =>
          controller.edit(transaction => {
            transaction.upsert('_:m-2', node => ({ ...node!, identifier: new Set(['_:client-1'] as const) }));
            transaction.delete('_:m-1');
          })
      )
      .then('should find the other node by the reused identifier', ({ graph }) =>
        expect(graph.queryByIdentifier('_:client-1')).toBe(graph.getSnapshot().get('_:m-2'))
      )
      .and('should not find the other node by its removed identifier', ({ graph }) =>
        expect(graph.queryByIdentifier('_:client-2')).toBeUndefined()
      );

    bdd
      .given('a graph with nodes with alternate identifiers', () => createGraphWithIdentifiers())
      .when('identifiers of two nodes are swapped in the same transaction', ({ controller }) =>
        controller.edit(transaction => {
          transaction.upsert('_:m-1', node => ({ ...node!, identifier: new Set(['_:client-2'] as const) }));
          transaction.upsert('_:m-2', node => ({ ...node!, identifier: new Set(['_:client-1'] as const) }));
        })
      )
      .then('should find the nodes by swapped identifiers', ({ graph }) => {
        expect(graph.queryByIdentifier('_:client-1')).toBe(graph.getSnapshot().get('_:m-2'));
        expect(graph.queryByIdentifier('_:client-2')).toBe(graph.getSnapshot().get('_:m-1'));
      });

    bdd
      .given('a graph with nodes with alternate identifiers', () => createGraphWithIdentifiers())
      .when.oneOf([
        [
          'identifier contains @id of the node',
          ({ controller }) =>
            catchError(() =>
              controller.edit(transaction =>
                transaction.upsert('_:m-1', node => ({ ...node!, identifier: new Set(['_:m-1'] as const) }))
              )
            )
        ],
        [
          'identifier is an alternate identifier of another node',
          ({ controller }) =>
            catchError(() =>
              controller.edit(transaction =>
                transaction.upsert('_:m-1', node => ({ ...node!, identifier: new Set(['_:client-2'] as const) }))
              )
            )
        ],
        [
          'identifier is @id of another node',
          ({ controller }) =>
            catchError(() =>
              controller.edit(transaction =>
                transaction.upsert('_:m-1', node => ({ ...node!, identifier: new Set(['_:m-2'] as const) }))
              )
            )
        ],
        [
          'a new node has @id which is an alternate identifier of another node',
          ({ controller }) =>
            catchError(() =>
              controller.edit(transaction =>
                transaction.upsert('_:client-2', () => ({ '@id': '_:client-2', '@type': new Set(['Message']) }))
              )
            )
        ],
        [
          'two new nodes have the same alternate identifier',
          ({ controller }) =>
            catchError(() =>
              controller.edit(transaction => {
                transaction.upsert('_:m-3', () => ({
                  '@id': '_:m-3',
                  '@type': new Set(['Message']),
                  identifier: new Set(['_:client-3'] as const)
                }));
                transaction.upsert('_:m-4', () => ({
                  '@id': '_:m-4',
                  '@type': new Set(['Message']),
                  identifier: new Set(['_:client-3'] as const)
                }));
              })
            )
        ],
        [
          'identifier is not a valid identifier',
          ({ controller }) =>
            catchError(() =>
              controller.edit(transaction =>
                transaction.upsert('_:m-1', node => ({
                  ...node!,
                  // @ts-expect-error Identifier must be an IRI or blank node identifier.
                  identifier: new Set(['client-1'])
                }))
              )
            )
        ]
      ])
      .then('should throw', (_, error) => expect(error).toBeInstanceOf(Error))
      .and('should not change the graph', ({ graph }) => {
        expect(graph.queryByIdentifier('_:client-1')).toBe(graph.getSnapshot().get('_:m-1'));
        expect(graph.queryByIdentifier('_:client-2')).toBe(graph.getSnapshot().get('_:m-2'));
        expect(graph.queryByIdentifier('_:client-3')).toBeUndefined();
        expect(graph.getSnapshot().size).toBe(2);
      })
      .and('should not notify', ({ calls }) => expect(calls).toEqual([]));

    bdd
      .given('a graph with nodes with alternate identifiers', () => createGraphWithIdentifiers())
      .when('a node references another node by its alternate identifier in isPartOf', ({ controller }) =>
        catchError(() =>
          controller.edit(transaction =>
            transaction.upsert('_:m-3', () => ({
              '@id': '_:m-3',
              '@type': new Set(['Message']),
              isPartOf: new Set([{ '@id': '_:client-1' }])
            }))
          )
        )
      )
      .then('should throw as alternate identifier does not participate in part membership', (_, error) =>
        expect(error).toEqual(
          expect.objectContaining({ message: 'Node "_:m-3" references node "_:client-1" which is not in the graph' })
        )
      );

    bdd
      .given('a graph with nodes with alternate identifiers', () => createGraphWithIdentifiers())
      .when('queryByIdentifier() is called with an invalid identifier', ({ graph }) =>
        catchError(() => graph.queryByIdentifier('m-1' as NodeIdentifier))
      )
      .then('should throw', (_, error) => expect(error).toBeInstanceOf(Error));
  },
  NodeTest
);

scenario(
  'getSortedParts with sub-millisecond dateCreated',
  bdd => {
    bdd
      .given('a graph with conversations', () => createGraphWithConversations())
      .when('children with dateCreated within the same millisecond are added', ({ controller }) =>
        controller.edit(transaction => {
          upsertDatedMessage(transaction, '_:m-a', ['_:c-1'], '2026-01-01T00:00:00.0009000Z');
          upsertDatedMessage(transaction, '_:m-b', ['_:c-1'], '2026-01-01T00:00:00.0001000Z');
        })
      )
      .then('should drop sub-millisecond and sort by @id', ({ graph }) =>
        expect(getSortedPartIdsOf(graph, '_:c-1')).toEqual(['_:m-a', '_:m-b'])
      )
      .and('should keep dateCreated as-is', ({ graph }) =>
        expect(graph.getSnapshot().get('_:m-a')).toHaveProperty('dateCreated', '2026-01-01T00:00:00.0009000Z')
      );

    bdd
      .given('a graph with conversations', () => createGraphWithConversations())
      .when('children with nanosecond precision dateCreated are added', ({ controller }) =>
        controller.edit(transaction => {
          upsertDatedMessage(transaction, '_:m-a', ['_:c-1'], '2026-01-01T00:00:00.000000002Z');
          upsertDatedMessage(transaction, '_:m-b', ['_:c-1'], '2026-01-01T00:00:00.000000001Z');
        })
      )
      .then('should drop sub-millisecond and sort by @id', ({ graph }) =>
        expect(getSortedPartIdsOf(graph, '_:c-1')).toEqual(['_:m-a', '_:m-b'])
      );

    bdd
      .given('a graph with conversations', () => createGraphWithConversations())
      .when('children with dateCreated in different milliseconds are added', ({ controller }) =>
        controller.edit(transaction => {
          upsertDatedMessage(transaction, '_:m-a', ['_:c-1'], '2026-01-01T00:00:00.0029999Z');
          upsertDatedMessage(transaction, '_:m-b', ['_:c-1'], '2026-01-01T00:00:00.0010001Z');
        })
      )
      .then('should sort by dateCreated in milliseconds', ({ graph }) =>
        expect(getSortedPartIdsOf(graph, '_:c-1')).toEqual(['_:m-b', '_:m-a'])
      );

    bdd
      .given('a graph with 2 children within the same millisecond', () => {
        const { controller, graph } = createGraphWithConversations();

        controller.edit(transaction => {
          upsertDatedMessage(transaction, '_:m-a', ['_:c-1'], '2026-01-01T00:00:00.0001000Z');
          upsertDatedMessage(transaction, '_:m-b', ['_:c-1'], '2026-01-01T00:00:00.0005000Z');
        });

        return { controller, graph };
      })
      .when('dateCreated of a child is changed within the same millisecond', ({ controller }) =>
        controller.edit(transaction =>
          upsertDatedMessage(transaction, '_:m-a', ['_:c-1'], '2026-01-01T00:00:00.0009000Z')
        )
      )
      .then('should keep sorting by @id', ({ graph }) =>
        expect(getSortedPartIdsOf(graph, '_:c-1')).toEqual(['_:m-a', '_:m-b'])
      );
  },
  NodeTest
);
