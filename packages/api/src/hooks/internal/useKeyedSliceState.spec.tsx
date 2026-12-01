/** @jest-environment @happy-dom/jest-environment */
/// <reference types="jest" />

import { ReduxProvider } from '@msinternal/botframework-webchat-redux-store';
import { act, render } from '@testing-library/react';
import { createStore } from 'botframework-webchat-core';
import { defineKeyedSlice } from 'botframework-webchat-core/internal.js';
import React from 'react';

import useKeyedSliceState from './useKeyedSliceState';

type ToggleAction = { readonly payload: { readonly activityKey: string }; readonly type: 'DEMO/TOGGLE_EXPANDED' };

// Per-activity UI state, held by the slice store by activity key instead of by the component that shows it.
const expandedSlice = defineKeyedSlice<boolean>(
  'demoExpanded',
  (expanded, { type }) => (type === 'DEMO/TOGGLE_EXPANDED' ? !expanded : expanded),
  { init: () => false, keyOf: action => (action as ToggleAction).payload?.activityKey }
);

const toggleExpanded = (activityKey: string): ToggleAction => ({
  payload: { activityKey },
  type: 'DEMO/TOGGLE_EXPANDED'
});

function setup() {
  const rendered: string[] = [];
  const store = createStore();

  function Activity({ activityKey, initialExpanded }: Readonly<{ activityKey: string; initialExpanded?: boolean }>) {
    const [expanded] = useKeyedSliceState(expandedSlice, activityKey, initialExpanded);

    rendered.push(`${activityKey} ${expanded}`);

    return null;
  }

  const renderActivities = (activities: readonly { activityKey: string; initialExpanded?: boolean }[]) => (
    <ReduxProvider store={store}>
      {activities.map(({ activityKey, initialExpanded }) => (
        <Activity activityKey={activityKey} initialExpanded={initialExpanded} key={activityKey} />
      ))}
    </ReduxProvider>
  );

  return { renderActivities, rendered, store };
}

test('an action re-renders only the activity of its key', () => {
  const { renderActivities, rendered, store } = setup();

  render(renderActivities([{ activityKey: 'a1' }, { activityKey: 'a2' }]));
  rendered.splice(0);

  act(() => {
    store.dispatch(toggleExpanded('a1'));
  });

  expect(rendered).toEqual(['a1 true']);
});

test('the state outlives the component and comes back by key, like useReducer() with an initial state', () => {
  const { renderActivities, rendered, store } = setup();
  const { rerender } = render(renderActivities([{ activityKey: 'a1' }, { activityKey: 'a2', initialExpanded: true }]));

  act(() => {
    store.dispatch(toggleExpanded('a1'));
  });

  // Both activities unmount.
  rerender(renderActivities([]));
  // An action for an activity that is not rendered still reaches its state.
  act(() => {
    store.dispatch(toggleExpanded('a2'));
  });
  rendered.splice(0);

  // The initial state only seeds a key that has no state yet.
  rerender(renderActivities([{ activityKey: 'a1' }, { activityKey: 'a2', initialExpanded: true }]));

  expect(rendered).toEqual(['a1 true', 'a2 false']);
});
