/// <reference types="node" />

import { scenario } from '@testduet/given-when-then';
import { expect } from 'expect';
import NodeTest from 'node:test';
import DirectLineJSGraph from './DirectLineJSGraph.ts';

type Observer = {
  readonly complete?: (() => void) | undefined;
  readonly error?: ((error: unknown) => void) | undefined;
  readonly next?: ((value: number) => void) | undefined;
};

function createConnectionFacility() {
  const observers = new Set<Observer>();

  return Object.freeze({
    connection: Object.freeze({
      connectionStatus$: Object.freeze({
        subscribe(observer: Observer) {
          observers.add(observer);

          let subscriptionClosed = false;

          return Object.freeze({
            get closed() {
              return subscriptionClosed;
            },
            unsubscribe: () => {
              observers.delete(observer);
              subscriptionClosed = true;
            }
          });
        }
      }),
      referenceGrammarId: undefined
    }),
    complete: () => observers.forEach(observer => observer.complete?.()),
    next: (value: number) => observers.forEach(observer => observer.next?.(value))
  });
}

function getConnectionStatus(graph: DirectLineJSGraph): unknown {
  return graph.getSnapshot().get('_:conversation')?.['urn:microsoft:botFramework:webChat:connectionStatus'];
}

scenario(
  'DirectLineJSGraph',
  bdd => {
    bdd
      .given('a DirectLineJS connection', () => createConnectionFacility())
      .when('DirectLineJSGraph is constructed', ({ connection }) => new DirectLineJSGraph(connection))
      .then('should have a Conversation node', (_, graph) =>
        expect(graph.getSnapshot().get('_:conversation')).toEqual({
          '@id': '_:conversation',
          '@type': new Set(['Conversation']),
          'urn:microsoft:botFramework:webChat:connectionStatus': [false]
        })
      )
      .when('connection status changed to Connecting', ({ next }, graph) => {
        next(1);

        return graph;
      })
      .then('connectionStatus should be "connecting"', (_, graph) =>
        expect(getConnectionStatus(graph)).toEqual(['connecting'])
      )
      .when('connection status changed to Online', ({ next }, graph) => {
        next(2);

        return graph;
      })
      .then('connectionStatus should be true', (_, graph) => expect(getConnectionStatus(graph)).toEqual([true]))
      .when('connection status changed to FailedToConnect', ({ next }, graph) => {
        next(4);

        return graph;
      })
      .then('connectionStatus should be false', (_, graph) => expect(getConnectionStatus(graph)).toEqual([false]));

    bdd
      .given('a DirectLineJS connection which is online', () => {
        const facility = createConnectionFacility();
        const graph = new DirectLineJSGraph(facility.connection);

        facility.next(2);

        return Object.freeze({ ...facility, graph });
      })
      .when('the connection status observable completed', ({ complete, graph }) => {
        complete();

        return graph;
      })
      .then('connectionStatus should be false', (_, graph) => expect(getConnectionStatus(graph)).toEqual([false]));

    bdd
      .given('a subscribed DirectLineJSGraph', () => {
        const facility = createConnectionFacility();
        const graph = new DirectLineJSGraph(facility.connection);
        const listener = NodeTest.mock.fn();

        graph.subscribe(listener);

        return Object.freeze({ ...facility, listener });
      })
      .when('connection status changed to Uninitialized', ({ listener, next }) => {
        next(0);

        return listener;
      })
      .then('should not notify as connectionStatus is unchanged', (_, listener) =>
        expect(listener.mock.callCount()).toBe(0)
      );

    bdd
      .given('an invalid connection', () => ({}))
      .when('DirectLineJSGraph is constructed', connection => {
        try {
          // @ts-expect-error Testing invalid input.
          return new DirectLineJSGraph(connection);
        } catch (error) {
          return error;
        }
      })
      .then('should throw TypeError', (_, error) => expect(error).toBeInstanceOf(TypeError));
  },
  NodeTest
);
