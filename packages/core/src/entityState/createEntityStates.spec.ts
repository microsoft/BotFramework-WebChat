/// <reference types="jest" />

import dismissNotification from '../actions/dismissNotification';
import setNotification from '../actions/setNotification';
import setSendBox from '../actions/setSendBox';
import createEntityStates from './createEntityStates';
import { notificationKind, sendBoxValueKind } from './kinds';
import type { EntityKind } from './types';

function createStates({
  kinds = [notificationKind, sendBoxValueKind]
}: { readonly kinds?: readonly EntityKind[] } = {}) {
  // Only the clock of the ponyfill is used: `prepareAction()` stamps `meta.now`.
  return createEntityStates({ kinds, ponyfill: { Date: { now: () => 1_000 } as DateConstructor } });
}

const notify = (id: string, message: string) =>
  setNotification({ alt: undefined, data: undefined, id, level: 'info', message });

test('an entity nobody created does not exist and reads as the initial state', () => {
  const states = createStates();

  expect(states.getEntityIds(notificationKind)).toEqual([]);
  expect(states.getState(notificationKind, 'n-1')).toBeUndefined();
  expect(states.getState(sendBoxValueKind)).toBe('');
});

test('the first subscriber creates the instance, the last unsubscribe drops it while it is at its initial state', () => {
  const states = createStates();
  const unsubscribe = states.subscribe(notificationKind, 'n-1', jest.fn());

  expect(states.getEntityIds(notificationKind)).toEqual(['n-1']);

  unsubscribe();

  expect(states.getEntityIds(notificationKind)).toEqual([]);
});

test('an action creates the entities it writes, keyed by entity ID, with no consumer', () => {
  const states = createStates();

  states.dispatch(notify('n-1', 'first'));
  states.dispatch(notify('n-2', 'second'));

  expect(states.getEntityIds(notificationKind)).toEqual(['n-1', 'n-2']);
  // `timestamp` is `meta.now`: the reducer got the prepared action.
  expect(states.getState(notificationKind, 'n-1')).toEqual(
    expect.objectContaining({ message: 'first', timestamp: 1_000 })
  );
  expect(states.getState(notificationKind, 'n-2')).toEqual(expect.objectContaining({ message: 'second' }));
});

test('listeners are notified only for the entities that changed', () => {
  const states = createStates();
  const n1 = jest.fn();
  const n2 = jest.fn();
  const sendBox = jest.fn();

  states.subscribe(notificationKind, 'n-1', n1);
  states.subscribe(notificationKind, 'n-2', n2);
  states.subscribe(sendBoxValueKind, undefined, sendBox);

  states.dispatch(notify('n-1', 'first'));
  states.dispatch(notify('n-1', 'first')); // Same content: the reducer keeps the state, nobody is notified.

  expect(n1).toHaveBeenCalledTimes(1);
  expect(n2).not.toHaveBeenCalled();
  expect(sendBox).not.toHaveBeenCalled();

  states.dispatch(setSendBox('Hello'));

  expect(n1).toHaveBeenCalledTimes(1);
  expect(sendBox).toHaveBeenCalledTimes(1);
});

test('a released entity keeps its state by entity ID, keeps reducing, and comes back as the initial state', () => {
  const states = createStates();
  const unsubscribe = states.subscribe(notificationKind, 'n-1', jest.fn());

  states.dispatch(notify('n-1', 'first'));
  unsubscribe();

  // Released, but not at its initial state: retained.
  expect(states.getEntityIds(notificationKind)).toEqual(['n-1']);

  states.dispatch(notify('n-1', 'updated while nobody subscribed'));

  const listener = jest.fn();

  states.subscribe(notificationKind, 'n-1', listener);

  expect(states.getState(notificationKind, 'n-1')).toEqual(
    expect.objectContaining({ message: 'updated while nobody subscribed' })
  );
  expect(listener).not.toHaveBeenCalled();
});

test('an entity its reducer removes is dropped once nobody subscribes', () => {
  const states = createStates();

  states.dispatch(notify('n-1', 'first'));
  states.dispatch(dismissNotification('n-1'));

  expect(states.getEntityIds(notificationKind)).toEqual([]);
  expect(states.getState(notificationKind, 'n-1')).toBeUndefined();
});

test('dispatch() returns the action as dispatched, the action listeners get it after the state reduced it', () => {
  const states = createStates();
  const action = setSendBox('Hello');
  const seen: unknown[] = [];

  states.subscribeAction(action => seen.push([action, states.getState(sendBoxValueKind)]));

  expect(states.dispatch(action)).toBe(action);
  expect(seen).toEqual([[action, 'Hello']]);
});

test('a kind that is not listed is registered by its first subscriber, like useReducer', () => {
  const counterKind: EntityKind<number> = {
    name: 'counter',
    reducer: (state = 0, { type }) => state + +(type === 'ADD')
  };
  const states = createStates();

  states.dispatch({ type: 'ADD' }); // Nobody uses the kind yet: no instance.

  expect(states.getKind('counter')).toBeUndefined();

  states.subscribe(counterKind, undefined, jest.fn());
  states.dispatch({ type: 'ADD' });

  expect(states.getState(counterKind)).toBe(1);
  expect(() => states.subscribe({ ...counterKind }, undefined, jest.fn())).toThrow(
    'two entity kinds are named "counter"'
  );
});

test('a reducer may not dispatch', () => {
  const states = createStates({
    kinds: [
      {
        name: 'dispatching',
        reducer: (state = 0, { type }) => (type === 'GO' ? (states.dispatch({ type: 'NESTED' }), 1) : state)
      }
    ]
  });

  expect(() => states.dispatch({ type: 'GO' })).toThrow('reducers may not dispatch actions');
});
