/** @jest-environment @happy-dom/jest-environment */
/// <reference types="jest" />

import { act, render } from '@testing-library/react';
import { setNotification } from 'botframework-webchat-core';
import { createEntityStates, notificationKind } from 'botframework-webchat-core/internal.js';
import React from 'react';

import EntityStatesContext from './EntityStatesContext';
import useEntityState from './useEntityState';

const notify = (id: string, message: string) =>
  setNotification({ alt: undefined, data: undefined, id, level: 'info', message });

test('useEntityState: render, update, unmount, then a remount with the same entity ID restores the state', () => {
  const states = createEntityStates({
    kinds: [notificationKind],
    ponyfill: { Date: { now: () => 1_000 } as DateConstructor }
  });
  const renders: string[] = [];

  function Notification({ id }: { readonly id: string }) {
    const [notification] = useEntityState(notificationKind, id);

    renders.push(id);

    return <div data-testid={id}>{notification?.message ?? 'none'}</div>;
  }

  const ui = (
    <EntityStatesContext.Provider value={states}>
      <Notification id="n-1" />
      <Notification id="n-2" />
    </EntityStatesContext.Provider>
  );

  // WHEN: mounted before any notification exists.
  const first = render(ui);

  // THEN: both read the initial state; mounting created their instances.
  expect(first.getByTestId('n-1').textContent).toBe('none');
  expect(states.getEntityIds(notificationKind)).toEqual(['n-1', 'n-2']);

  // WHEN: a notification is set.
  renders.splice(0);
  act(() => {
    states.dispatch(notify('n-1', 'Connected'));
  });

  // THEN: only the component reading that entity re-renders.
  expect(first.getByTestId('n-1').textContent).toBe('Connected');
  expect(renders).toEqual(['n-1']);

  // WHEN: unmounted, then the notification changes while nobody reads it.
  first.unmount();

  // THEN: "n-1" is retained by entity ID, "n-2" was at its initial state and is gone.
  expect(states.getEntityIds(notificationKind)).toEqual(['n-1']);

  states.dispatch(notify('n-1', 'Reconnecting'));

  // WHEN: mounted again.
  renders.splice(0);

  const second = render(ui);

  // THEN: the first render already shows the retained state (one render per component).
  expect(second.getByTestId('n-1').textContent).toBe('Reconnecting');
  expect(renders).toEqual(['n-1', 'n-2']);

  second.unmount();
});
