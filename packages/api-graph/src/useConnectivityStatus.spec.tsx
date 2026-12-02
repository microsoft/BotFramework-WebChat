/** @jest-environment @happy-dom/jest-environment */
/// <reference types="jest" />

import * as JestGlobals from '@jest/globals';
import { act, render } from '@testing-library/react';
import { scenario } from '@testduet/given-when-then';
import React from 'react';

import Graph2Provider from './Graph2Provider';
import useConnectivityStatus from './useConnectivityStatus';

type Observer = {
  readonly next?: ((value: number) => void) | undefined;
};

function createConnection() {
  const observers = new Set<Observer>();

  return Object.freeze({
    connection: Object.freeze({
      connectionStatus$: Object.freeze({
        subscribe(observer: Observer) {
          observers.add(observer);

          return Object.freeze({
            closed: false,
            unsubscribe: () => {
              observers.delete(observer);
            }
          });
        }
      })
    }),
    emit: (connectionStatus: number) => act(() => observers.forEach(observer => observer.next?.(connectionStatus)))
  });
}

function renderConnectivityStatus(connection: unknown) {
  const statuses: string[] = [];

  const Probe = () => {
    const [connectivityStatus] = useConnectivityStatus();

    statuses.at(-1) === connectivityStatus || statuses.push(connectivityStatus);

    return null;
  };

  const result = render(
    <Graph2Provider directLineJSConnection={connection}>
      <Probe />
    </Graph2Provider>
  );

  return Object.freeze({ getStatuses: () => Object.freeze([...statuses]), result });
}

scenario(
  'useConnectivityStatus',
  bdd => {
    bdd
      .given('a DirectLineJS connection', () => createConnection())
      .when('rendered', ({ connection }) => renderConnectivityStatus(connection))
      .then('should be "uninitialized"', (_, { getStatuses }) => expect(getStatuses()).toEqual(['uninitialized']))
      .when('connecting', ({ emit }, rendered) => {
        emit(0);
        emit(1);

        return rendered;
      })
      .then('should stay "uninitialized"', (_, { getStatuses }) => expect(getStatuses()).toEqual(['uninitialized']))
      .when('online', ({ emit }, rendered) => {
        emit(2);

        return rendered;
      })
      .then('should be "connected"', (_, { getStatuses }) =>
        expect(getStatuses()).toEqual(['uninitialized', 'connected'])
      )
      .when('connecting again', ({ emit }, rendered) => {
        emit(1);

        return rendered;
      })
      .then('should be "reconnecting"', (_, { getStatuses }) =>
        expect(getStatuses()).toEqual(['uninitialized', 'connected', 'reconnecting'])
      )
      .when('online again', ({ emit }, rendered) => {
        emit(2);

        return rendered;
      })
      .then('should be "reconnected"', (_, { getStatuses }) =>
        expect(getStatuses()).toEqual(['uninitialized', 'connected', 'reconnecting', 'reconnected'])
      )
      .when('ended', ({ emit }, rendered) => {
        emit(5);

        return rendered;
      })
      .then('should be "error"', (_, { getStatuses }) =>
        expect(getStatuses()).toEqual(['uninitialized', 'connected', 'reconnecting', 'reconnected', 'error'])
      );

    bdd.given
      .oneOf([
        ['expired token', () => ({ ...createConnection(), connectionStatus: 3 })],
        ['failed to connect', () => ({ ...createConnection(), connectionStatus: 4 })],
        ['ended', () => ({ ...createConnection(), connectionStatus: 5 })]
      ])
      .when('rendered, connecting, then the connection status changed', ({ connection, connectionStatus, emit }) => {
        const rendered = renderConnectivityStatus(connection);

        emit(1);
        emit(connectionStatus);

        return rendered;
      })
      .then('should be "error"', (_, { getStatuses }) => expect(getStatuses()).toEqual(['uninitialized', 'error']));

    bdd
      .given('a DirectLineJS connection', () => createConnection())
      .when('the connection is online before a component start using the hook', ({ connection, emit }) => {
        const { result } = renderConnectivityStatus(connection);

        emit(1);
        emit(2);
        emit(1);

        const rendered = renderConnectivityStatus(connection);

        result.unmount();

        return rendered;
      })
      .then('should track history from the start of the graph and be "reconnecting"', (_, { getStatuses }) =>
        expect(getStatuses()).toEqual(['reconnecting'])
      );
  },
  JestGlobals
);
