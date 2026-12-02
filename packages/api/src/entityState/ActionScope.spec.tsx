/** @jest-environment @happy-dom/jest-environment */
/// <reference types="jest" />

import { act, fireEvent, render } from '@testing-library/react';
import { dismissNotification, setNotification, submitSendBox } from 'botframework-webchat-core';
import { createEntityStates, notificationKind, sendBoxValueKind } from 'botframework-webchat-core/internal.js';
import React, { useCallback } from 'react';

import ActionScope from './ActionScope';
import EntityStatesContext from './EntityStatesContext';
import useActionListener from './useActionListener';
import useDispatch from './useDispatch';
import useEntityState from './useEntityState';

const SUBMIT_SEND_BOX = 'WEB_CHAT/SUBMIT_SEND_BOX';

const createStates = () =>
  createEntityStates({
    kinds: [notificationKind, sendBoxValueKind],
    ponyfill: { Date: { now: () => 1_000 } as DateConstructor }
  });

function SendButton({ id }: { readonly id: string }) {
  const dispatch = useDispatch();

  return (
    <button data-testid={id} onClick={useCallback(() => dispatch(submitSendBox()), [dispatch])} type="button">
      {'Send'}
    </button>
  );
}

test('nested scopes: a submit bubbles from the send box to the root, unless a custom send box stops it', () => {
  const states = createStates();
  const passed: string[] = [];
  const atRoot: string[] = [];

  function Listener({ name }: { readonly name: string }) {
    useActionListener(SUBMIT_SEND_BOX, () => passed.push(name));

    return null;
  }

  function CustomSendBoxHandler() {
    useActionListener(SUBMIT_SEND_BOX, (_, event) => {
      passed.push('custom send box');
      event.stopPropagation();
    });

    return null;
  }

  states.subscribeAction(({ type }) => atRoot.push(type));

  const result = render(
    <EntityStatesContext.Provider value={states}>
      <ActionScope>
        <Listener name="bottom bar" />
        <ActionScope>
          <Listener name="send box" />
          <SendButton id="send" />
        </ActionScope>
        <ActionScope>
          <CustomSendBoxHandler />
          <SendButton id="custom send" />
        </ActionScope>
      </ActionScope>
    </EntityStatesContext.Provider>
  );

  // WHEN: the send box submits.
  fireEvent.click(result.getByTestId('send'));

  // THEN: the submit went through the send box, the bottom bar, and reached the root.
  expect(passed).toEqual(['send box', 'bottom bar']);
  expect(atRoot).toEqual([SUBMIT_SEND_BOX]);

  // WHEN: the custom send box submits.
  passed.splice(0);
  fireEvent.click(result.getByTestId('custom send'));

  // THEN: its scope handled and stopped it: the bottom bar and the root never saw it.
  expect(passed).toEqual(['custom send box']);
  expect(atRoot).toEqual([SUBMIT_SEND_BOX]);

  // WHEN: unmounted, then an action is dispatched at the root.
  result.unmount();
  states.dispatch(submitSendBox());

  // THEN: the listeners left with their components.
  expect(passed).toEqual(['custom send box']);
});

test('an entity-targeted action from a scope re-renders only the component reading that entity', () => {
  const states = createStates();
  const renders: string[] = [];

  function Notification({ id }: { readonly id: string }) {
    const [notification] = useEntityState(notificationKind, id);
    const dispatch = useDispatch();
    const handleClick = useCallback(() => dispatch(dismissNotification(id)), [dispatch, id]);

    renders.push(id);

    return (
      <button data-testid={id} onClick={handleClick} type="button">
        {notification?.message ?? 'none'}
      </button>
    );
  }

  act(() => {
    states.dispatch(setNotification({ alt: undefined, data: undefined, id: 'n-1', level: 'info', message: 'One' }));
    states.dispatch(setNotification({ alt: undefined, data: undefined, id: 'n-2', level: 'info', message: 'Two' }));
  });

  const result = render(
    <EntityStatesContext.Provider value={states}>
      <ActionScope>
        <Notification id="n-1" />
        <Notification id="n-2" />
      </ActionScope>
    </EntityStatesContext.Provider>
  );

  // WHEN: the first notification is dismissed from its button.
  renders.splice(0);
  fireEvent.click(result.getByTestId('n-1'));

  // THEN: only "n-1" changed and re-rendered.
  expect(result.getByTestId('n-1').textContent).toBe('none');
  expect(result.getByTestId('n-2').textContent).toBe('Two');
  expect(renders).toEqual(['n-1']);
});
