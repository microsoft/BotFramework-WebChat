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
  let referenceGrammarId: string | undefined;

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
      get referenceGrammarId() {
        return referenceGrammarId;
      }
    }),
    complete: () => observers.forEach(observer => observer.complete?.()),
    error: (error: unknown) => observers.forEach(observer => observer.error?.(error)),
    getNumObservers: () => observers.size,
    next: (value: number) => observers.forEach(observer => observer.next?.(value)),
    setReferenceGrammarId: (value: string | undefined) => {
      referenceGrammarId = value;
    }
  });
}

function getReferenceGrammarId(graph: DirectLineJSGraph): unknown {
  return graph.getSnapshot().get('_:conversation')?.['urn:microsoft:botFramework:webChat:referenceGrammarId'];
}

function getConnectionStatus(graph: DirectLineJSGraph): unknown {
  return graph.getSnapshot().get('_:conversation')?.['urn:microsoft:botFramework:webChat:connectionStatus'];
}

scenario(
  'DirectLineJSGraph',
  bdd => {
    bdd
      .given('a DirectLineJS connection which emit connection status synchronously on subscribe', () => {
        const observers = new Set<Observer>();

        return Object.freeze({
          connection: Object.freeze({
            connectionStatus$: Object.freeze({
              subscribe(observer: Observer) {
                observers.add(observer);

                // Like BehaviorSubject in DirectLineJS, which emit the current value on subscribe.
                observer.next?.(2);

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
            })
          }),
          next: (value: number) => observers.forEach(observer => observer.next?.(value))
        });
      })
      .when('DirectLineJSGraph is constructed', ({ connection }) => new DirectLineJSGraph(connection))
      .then('should have connection status of Online', (_, graph) => expect(getConnectionStatus(graph)).toEqual([2]))
      .when('connection status changed to Connecting', ({ next }, graph) => {
        next(1);

        return graph;
      })
      .then('should have connection status of Connecting', (_, graph) =>
        expect(getConnectionStatus(graph)).toEqual([1])
      );

    bdd
      .given('a DirectLineJS connection', () => createConnectionFacility())
      .when('DirectLineJSGraph is constructed', ({ connection }) => new DirectLineJSGraph(connection))
      .then('should have a Conversation node', (_, graph) =>
        expect(graph.getSnapshot().get('_:conversation')).toEqual({
          '@id': '_:conversation',
          '@type': new Set(['Conversation']),
          'urn:microsoft:botFramework:webChat:connectionStatus': [0]
        })
      )
      .when('connection status changed to Connecting', ({ next }, graph) => {
        next(1);

        return graph;
      })
      .then('connectionStatus should be 1 (Connecting)', (_, graph) => expect(getConnectionStatus(graph)).toEqual([1]))
      .when('connection status changed to Online', ({ next }, graph) => {
        next(2);

        return graph;
      })
      .then('connectionStatus should be 2 (Online)', (_, graph) => expect(getConnectionStatus(graph)).toEqual([2]))
      .when('connection status changed to FailedToConnect', ({ next }, graph) => {
        next(4);

        return graph;
      })
      .then('connectionStatus should be 4 (FailedToConnect)', (_, graph) =>
        expect(getConnectionStatus(graph)).toEqual([4])
      );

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
      .then('connectionStatus should be 5 (Ended)', (_, graph) => expect(getConnectionStatus(graph)).toEqual([5]));

    bdd
      .given('a DirectLineJSGraph', () => {
        const facility = createConnectionFacility();

        return Object.freeze({ ...facility, graph: new DirectLineJSGraph(facility.connection) });
      })
      .when('connection status changed to ExpiredToken', ({ graph, next }) => {
        next(3);

        return graph;
      })
      .then('connectionStatus should be 3 (ExpiredToken)', (_, graph) =>
        expect(getConnectionStatus(graph)).toEqual([3])
      )
      .when('connection status changed to Ended', ({ graph, next }) => {
        next(5);

        return graph;
      })
      .then('connectionStatus should be 5 (Ended)', (_, graph) => expect(getConnectionStatus(graph)).toEqual([5]))
      .when('connection status changed to Uninitialized', ({ graph, next }) => {
        next(0);

        return graph;
      })
      .then('connectionStatus should be 0 (Uninitialized)', (_, graph) =>
        expect(getConnectionStatus(graph)).toEqual([0])
      );

    bdd
      .given('a subscribed DirectLineJSGraph which is online', () => {
        const facility = createConnectionFacility();
        const graph = new DirectLineJSGraph(facility.connection);
        const listener = NodeTest.mock.fn();

        facility.next(2);
        graph.subscribe(listener);

        return Object.freeze({ ...facility, graph, listener });
      })
      .when('an unknown connection status is received', ({ graph, listener, next }) => {
        next(6);
        next(-1);
        next(Number.NaN);

        return Object.freeze({ graph, listener });
      })
      .then('connectionStatus should be unchanged', (_, { graph }) => expect(getConnectionStatus(graph)).toEqual([2]))
      .and('should not notify', (_, { listener }) => expect(listener.mock.callCount()).toBe(0));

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
      .given('a DirectLineJSGraph with a connection without referenceGrammarId', () => {
        const facility = createConnectionFacility();

        return Object.freeze({ ...facility, graph: new DirectLineJSGraph(facility.connection) });
      })
      .when('referenceGrammarId is set without connection status update', ({ graph, setReferenceGrammarId }) => {
        setReferenceGrammarId('rgi-1');

        return graph;
      })
      .then('should not have referenceGrammarId', (_, graph) => expect(getReferenceGrammarId(graph)).toBeUndefined())
      .when('connection status changed to Connecting', ({ graph, next }) => {
        next(1);

        return graph;
      })
      .then('should have referenceGrammarId re-fetched while connecting', (_, graph) =>
        expect(getReferenceGrammarId(graph)).toEqual(['rgi-1'])
      )
      .and('should have both connectionStatus and referenceGrammarId in the Conversation node', (_, graph) =>
        expect(graph.getSnapshot().get('_:conversation')).toEqual({
          '@id': '_:conversation',
          '@type': new Set(['Conversation']),
          'urn:microsoft:botFramework:webChat:connectionStatus': [1],
          'urn:microsoft:botFramework:webChat:referenceGrammarId': ['rgi-1']
        })
      )
      .when(
        'referenceGrammarId changed and connection status changed to Online',
        ({ graph, next, setReferenceGrammarId }) => {
          setReferenceGrammarId('rgi-2');
          next(2);

          return graph;
        }
      )
      .then('should have referenceGrammarId re-fetched while online', (_, graph) =>
        expect(getReferenceGrammarId(graph)).toEqual(['rgi-2'])
      )
      .when(
        'referenceGrammarId changed and connection status is Online again',
        ({ graph, next, setReferenceGrammarId }) => {
          setReferenceGrammarId('rgi-3');
          next(2);

          return graph;
        }
      )
      .then('should have referenceGrammarId re-fetched although connectionStatus is unchanged', (_, graph) =>
        expect(getReferenceGrammarId(graph)).toEqual(['rgi-3'])
      )
      .when(
        'referenceGrammarId changed and connection status changed to FailedToConnect',
        ({ graph, next, setReferenceGrammarId }) => {
          setReferenceGrammarId('rgi-4');
          next(4);

          return graph;
        }
      )
      .then('should have referenceGrammarId re-fetched while disconnected', (_, graph) =>
        expect(getReferenceGrammarId(graph)).toEqual(['rgi-4'])
      )
      .when(
        'referenceGrammarId is cleared and connection status changed to Connecting',
        ({ graph, next, setReferenceGrammarId }) => {
          setReferenceGrammarId(undefined);
          next(1);

          return graph;
        }
      )
      .then('should not have referenceGrammarId', (_, graph) => {
        expect(getReferenceGrammarId(graph)).toBeUndefined();
        expect(graph.getSnapshot().get('_:conversation')).not.toHaveProperty(
          'urn:microsoft:botFramework:webChat:referenceGrammarId'
        );
      });

    bdd
      .given('a DirectLineJSGraph with a connection which is online', () => {
        const facility = createConnectionFacility();
        const graph = new DirectLineJSGraph(facility.connection);

        facility.setReferenceGrammarId('rgi-1');
        facility.next(2);

        return Object.freeze({ ...facility, graph });
      })
      .when('connection status changed to Connecting without referenceGrammarId changes', ({ graph, next }) => {
        next(1);

        return graph;
      })
      .then('should have connectionStatus updated and referenceGrammarId kept', (_, graph) =>
        expect(graph.getSnapshot().get('_:conversation')).toEqual({
          '@id': '_:conversation',
          '@type': new Set(['Conversation']),
          'urn:microsoft:botFramework:webChat:connectionStatus': [1],
          'urn:microsoft:botFramework:webChat:referenceGrammarId': ['rgi-1']
        })
      );

    bdd
      .given('a DirectLineJSGraph with a connection which is online', () => {
        const facility = createConnectionFacility();
        const graph = new DirectLineJSGraph(facility.connection);

        facility.setReferenceGrammarId('rgi-1');
        facility.next(2);

        return Object.freeze({ ...facility, graph });
      })
      .when(
        'referenceGrammarId changed and the connection status observable completed',
        ({ complete, graph, setReferenceGrammarId }) => {
          setReferenceGrammarId('rgi-2');
          complete();

          return graph;
        }
      )
      .then('should have referenceGrammarId re-fetched', (_, graph) =>
        expect(getReferenceGrammarId(graph)).toEqual(['rgi-2'])
      )
      .and('connectionStatus should be 5 (Ended)', (_, graph) => expect(getConnectionStatus(graph)).toEqual([5]));

    bdd
      .given('a DirectLineJSGraph with a connection which is online', () => {
        const facility = createConnectionFacility();
        const graph = new DirectLineJSGraph(facility.connection);

        facility.setReferenceGrammarId('rgi-1');
        facility.next(2);

        return Object.freeze({ ...facility, graph });
      })
      .when(
        'referenceGrammarId changed and the connection status observable errored',
        ({ error, graph, setReferenceGrammarId }) => {
          setReferenceGrammarId('rgi-2');
          error(new Error('artificial'));

          return graph;
        }
      )
      .then('should have referenceGrammarId re-fetched', (_, graph) =>
        expect(getReferenceGrammarId(graph)).toEqual(['rgi-2'])
      )
      .and('connectionStatus should be 4 (FailedToConnect)', (_, graph) =>
        expect(getConnectionStatus(graph)).toEqual([4])
      );

    bdd
      .given('a connection without "referenceGrammarId" property, like DirectLineJS before receiving one', () => {
        const { connection, next } = createConnectionFacility();

        return { connection: Object.freeze({ connectionStatus$: connection.connectionStatus$ }), next };
      })
      .when('DirectLineJSGraph is constructed and subscribed', ({ connection, next }) => {
        const graph = new DirectLineJSGraph(connection);

        graph.subscribe(NodeTest.mock.fn());
        next(2);

        return graph;
      })
      .then('connectionStatus should be 2 (Online)', (_, graph) => expect(getConnectionStatus(graph)).toEqual([2]))
      .and('should not have referenceGrammarId', (_, graph) => expect(getReferenceGrammarId(graph)).toBeUndefined());

    bdd
      .given('a DirectLineJSGraph with a connection which is online', () => {
        const facility = createConnectionFacility();
        const graph = new DirectLineJSGraph(facility.connection);

        facility.next(2);
        graph.subscribe(NodeTest.mock.fn());

        return Object.freeze({ ...facility, graph });
      })
      .when('close() is called', ({ graph }) => graph.close())
      .then('should return undefined', (_, result) => expect(result).toBeUndefined())
      .and('should unsubscribe from connectionStatus$', ({ getNumObservers }) => expect(getNumObservers()).toBe(0))
      .and('should keep the last connectionStatus', ({ graph }) => expect(getConnectionStatus(graph)).toEqual([2]))
      .when('connection status changed to FailedToConnect', ({ next }) => next(4))
      .then('should not update connectionStatus', ({ graph }) => expect(getConnectionStatus(graph)).toEqual([2]))
      .when('close() is called again', ({ graph }) => graph.close())
      .then('should not throw', (_, result) => expect(result).toBeUndefined());

    bdd
      .given('a DirectLineJSGraph', () => {
        const facility = createConnectionFacility();

        return Object.freeze({ ...facility, graph: new DirectLineJSGraph(facility.connection) });
      })
      .when('the connection status observable completed after close()', ({ complete, graph }) => {
        graph.close();
        complete();
      })
      .then('should keep connectionStatus as 0 (Uninitialized)', ({ graph }) =>
        expect(getConnectionStatus(graph)).toEqual([0])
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
