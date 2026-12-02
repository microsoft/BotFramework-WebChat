/** @jest-environment @happy-dom/jest-environment */
/// <reference types="jest" />

import * as JestGlobals from '@jest/globals';
import { render } from '@testing-library/react';
import { scenario } from '@testduet/given-when-then';
import React, { Fragment, StrictMode } from 'react';

import Graph2Provider from './Graph2Provider';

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
    getNumObservers: () => observers.size
  });
}

scenario(
  '<Graph2Provider>',
  bdd => {
    bdd.given
      .oneOf([
        ['without <StrictMode>', () => ({ Wrapper: Fragment })],
        ['with <StrictMode>', () => ({ Wrapper: StrictMode })]
      ])
      .and('a DirectLineJS connection', ({ Wrapper }) => ({ ...createConnection(), Wrapper }))
      .when('rendered', ({ connection, Wrapper }) =>
        render(
          <Wrapper>
            <Graph2Provider directLineJSConnection={connection} />
          </Wrapper>
        )
      )
      .then('should subscribe to connectionStatus$ once', ({ getNumObservers }) => expect(getNumObservers()).toBe(1))
      .when('unmounted', ({ getNumObservers }, result) => {
        result.unmount();

        return getNumObservers();
      })
      .then('should not unsubscribe from connectionStatus$ synchronously', (_, numObservers) =>
        expect(numObservers).toBe(1)
      )
      .and('should unsubscribe from connectionStatus$ after a microtask', ({ getNumObservers }) =>
        expect(getNumObservers()).toBe(0)
      );

    bdd
      .given('a DirectLineJS connection', () => createConnection())
      .when('rendered, unmounted, and rendered again with the same connection', async ({ connection }) => {
        render(<Graph2Provider directLineJSConnection={connection} />).unmount();

        await Promise.resolve();

        return render(<Graph2Provider directLineJSConnection={connection} />);
      })
      .then('should subscribe to connectionStatus$ again', ({ getNumObservers }) => expect(getNumObservers()).toBe(1));

    bdd
      .given('a DirectLineJS connection', () => createConnection())
      .when('rendered twice with the same connection, then one is unmounted', async ({ connection }) => {
        const first = render(<Graph2Provider directLineJSConnection={connection} />);

        render(<Graph2Provider directLineJSConnection={connection} />);
        first.unmount();

        await Promise.resolve();
      })
      .then('should share and keep subscribing to connectionStatus$ once', ({ getNumObservers }) =>
        expect(getNumObservers()).toBe(1)
      );

    bdd
      .given('two DirectLineJS connections', () => ({ first: createConnection(), second: createConnection() }))
      .when('rendered with the first connection, then the second connection', async ({ first, second }) => {
        const result = render(<Graph2Provider directLineJSConnection={first.connection} />);

        result.rerender(<Graph2Provider directLineJSConnection={second.connection} />);

        await Promise.resolve();
      })
      .then('should unsubscribe from the first connection', ({ first }) => expect(first.getNumObservers()).toBe(0))
      .and('should subscribe to the second connection', ({ second }) => expect(second.getNumObservers()).toBe(1));
  },
  JestGlobals
);
