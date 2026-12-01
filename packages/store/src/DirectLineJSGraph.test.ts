/// <reference types="node" />

import { Graph } from '@msinternal/botframework-webchat-store-graph';
import { scenario } from '@testduet/given-when-then';
import { expect } from 'expect';
import NodeTest, { mock } from 'node:test';
import DirectLineJSGraph, { type DirectLineJSConnectionStatusObserver } from './DirectLineJSGraph.ts';

// Values of `ConnectionStatus` in `botframework-directlinejs`.
const UNINITIALIZED = 0;
const CONNECTING = 1;
const ONLINE = 2;
const EXPIRED_TOKEN = 3;
const FAILED_TO_CONNECT = 4;
const ENDED = 5;

/** Creates a fake connection, `connectionStatus$` emits the current status on subscribe, same as `BehaviorSubject`. */
function createConnection(initialConnectionStatus: number = UNINITIALIZED) {
  const observers = new Set<DirectLineJSConnectionStatusObserver>();
  let connectionStatus = initialConnectionStatus;

  return {
    connection: {
      connectionStatus$: {
        subscribe(observer: DirectLineJSConnectionStatusObserver) {
          observers.add(observer);
          observer.next?.(connectionStatus);

          return { unsubscribe: () => observers.delete(observer) };
        }
      }
    },
    emit(nextConnectionStatus: number) {
      connectionStatus = nextConnectionStatus;

      observers.forEach(observer => observer.next?.(nextConnectionStatus));
    },
    error(error: unknown) {
      observers.forEach(observer => observer.error?.(error));
    },
    observers
  };
}

function createGraph(initialConnectionStatus?: number | undefined) {
  const connectionController = createConnection(initialConnectionStatus);
  const graph = new DirectLineJSGraph(connectionController.connection);
  const listener = mock.fn();

  graph.subscribe(listener);

  return { ...connectionController, graph, listener };
}

function catchError(fn: () => void): unknown {
  try {
    fn();
  } catch (error) {
    return error;
  }

  return undefined;
}

function getIsConnected(graph: Graph): unknown {
  return graph.getSnapshot().get('_:conversation')?.['urn:microsoft:webchat:isConnected'];
}

scenario(
  'DirectLineJSGraph',
  bdd => {
    bdd
      .given('an uninitialized connection', () => createConnection())
      .when('a DirectLineJSGraph is constructed', ({ connection }) => new DirectLineJSGraph(connection))
      .then('should be a Graph', (_, graph) => expect(graph).toBeInstanceOf(Graph))
      .and('should subscribe to connectionStatus$', ({ observers }) => expect(observers.size).toBe(1))
      .and('should have the conversation only', (_, graph) =>
        expect(Array.from(graph.getSnapshot())).toEqual([
          [
            '_:conversation',
            {
              '@id': '_:conversation',
              '@type': new Set(['Conversation']),
              'urn:microsoft:webchat:isConnected': [false]
            }
          ]
        ])
      );

    bdd
      .given('a DirectLineJSGraph with an uninitialized connection', () => createGraph())
      .when('connecting', ({ emit }) => emit(CONNECTING))
      .then('should be "connecting"', ({ graph }) => expect(getIsConnected(graph)).toEqual(['connecting']))
      .and('should notify with the conversation', ({ listener }) => {
        expect(listener.mock.calls).toHaveLength(1);
        expect(listener.mock.calls[0]?.arguments).toEqual([new Set(['_:conversation'])]);
      })
      .when('connected', ({ emit }) => emit(ONLINE))
      .then('should be true', ({ graph }) => expect(getIsConnected(graph)).toEqual([true]))
      .and('should notify twice', ({ listener }) => expect(listener.mock.calls).toHaveLength(2))
      .when('reconnecting', ({ emit }) => emit(CONNECTING))
      .then('should be "connecting"', ({ graph }) => expect(getIsConnected(graph)).toEqual(['connecting']))
      .and('should notify 3 times', ({ listener }) => expect(listener.mock.calls).toHaveLength(3))
      .when('the same status is emitted again', ({ emit }) => emit(CONNECTING))
      .then('should not notify', ({ listener }) => expect(listener.mock.calls).toHaveLength(3))
      .when('connectionStatus$ errored', ({ error }) => error(new Error('artificial')))
      .then('should be false', ({ graph }) => expect(getIsConnected(graph)).toEqual([false]));

    bdd.given
      .oneOf<ReturnType<typeof createGraph> & { readonly expected: readonly unknown[] }>([
        [
          'a DirectLineJSGraph with a connecting connection',
          () => ({ ...createGraph(CONNECTING), expected: ['connecting'] })
        ],
        ['a DirectLineJSGraph with an online connection', () => ({ ...createGraph(ONLINE), expected: [true] })]
      ])
      .when('reading the conversation', ({ graph }) => getIsConnected(graph))
      .then('should reflect the status', ({ expected }, isConnected) => expect(isConnected).toEqual(expected));

    bdd.given
      .oneOf([
        [
          'a connected DirectLineJSGraph becomes uninitialized',
          () => ({ ...createGraph(ONLINE), next: UNINITIALIZED })
        ],
        ['a connected DirectLineJSGraph with token expired', () => ({ ...createGraph(ONLINE), next: EXPIRED_TOKEN })],
        [
          'a connected DirectLineJSGraph failed to connect',
          () => ({ ...createGraph(ONLINE), next: FAILED_TO_CONNECT })
        ],
        ['a connected DirectLineJSGraph ended', () => ({ ...createGraph(ONLINE), next: ENDED })],
        ['a connected DirectLineJSGraph with an unknown status', () => ({ ...createGraph(ONLINE), next: 999 })]
      ])
      .when('the status is emitted', ({ emit, next }) => emit(next))
      .then('should be false', ({ graph }) => expect(getIsConnected(graph)).toEqual([false]))
      .and('should notify once', ({ listener }) => expect(listener.mock.calls).toHaveLength(1));

    bdd.given
      .oneOf<unknown>([
        ['undefined', () => undefined],
        ['an object without connectionStatus$', () => ({})],
        ['connectionStatus$ without subscribe()', () => ({ connectionStatus$: {} })]
      ])
      .when('constructing a DirectLineJSGraph', connection =>
        catchError(
          () =>
            new DirectLineJSGraph(connection satisfies unknown as ConstructorParameters<typeof DirectLineJSGraph>[0])
        )
      )
      .then('should throw', (_, error) => expect(error).toBeInstanceOf(Error));
  },
  NodeTest
);
