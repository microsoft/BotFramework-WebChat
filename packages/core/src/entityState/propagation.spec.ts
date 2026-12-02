/// <reference types="jest" />

import { runSaga } from 'redux-saga';

import { CONNECT_FULFILLING } from '../actions/connect';
import dismissNotification, { DISMISS_NOTIFICATION } from '../actions/dismissNotification';
import { EMIT_TYPING_INDICATOR } from '../actions/emitTypingIndicator';
import { SEND_MESSAGE } from '../actions/sendMessage';
import setNotification, { SET_NOTIFICATION } from '../actions/setNotification';
import setSendBox, { SET_SEND_BOX } from '../actions/setSendBox';
import { SET_SEND_BOX_ATTACHMENTS } from '../actions/setSendBoxAttachments';
import setSendTypingIndicator, { SET_SEND_TYPING_INDICATOR } from '../actions/setSendTypingIndicator';
import submitSendBox, { SUBMIT_SEND_BOX } from '../actions/submitSendBox';
import sendTypingIndicatorOnSetSendBoxSaga from '../sagas/sendTypingIndicatorOnSetSendBoxSaga';
import submitSendBoxSaga from '../sagas/submitSendBoxSaga';
import createEntityStates from './createEntityStates';
import createSagaShell from './createSagaShell';
import { notificationKind, sendBoxAttachmentsKind, sendBoxValueKind, sendTypingIndicatorKind } from './kinds';
import type { EntityKind } from './types';

// Only the clock of the ponyfill is used: `prepareAction()` and `sendTypingIndicatorOnSetSendBoxSaga` read it.
const ponyfill = { Date: { now: () => 1_000 } as DateConstructor } as any;

const createStates = (kinds: readonly EntityKind[]) => createEntityStates({ kinds, ponyfill });

// What `whileConnected()` waits for before the sagas run.
const connectFulfilling = {
  meta: { userID: 'u-1', username: 'User' },
  payload: { directLine: {} },
  type: CONNECT_FULFILLING
};

const notify = (id: string, message: string) =>
  setNotification({ alt: undefined, data: undefined, id, level: 'info', message });

test('(a) an entity-targeted action reaches only its entity, then bubbles to the root', () => {
  // The reducers as they are, spied on.
  const notificationsReducer = jest.fn(notificationKind.reducer);
  const sendBoxValueReducer = jest.fn(sendBoxValueKind.reducer);
  const notificationKindSpied = { ...notificationKind, reducer: notificationsReducer } as EntityKind;
  const states = createStates([
    notificationKindSpied,
    { ...sendBoxValueKind, reducer: sendBoxValueReducer }
  ] as EntityKind[]);
  const notificationBar = states.createScope();
  const n1 = jest.fn();
  const n2 = jest.fn();
  const atRoot: string[] = [];

  states.dispatch(notify('n-1', 'first'));
  states.dispatch(notify('n-2', 'second'));
  states.subscribe(notificationKindSpied, 'n-1', n1);
  states.subscribe(notificationKindSpied, 'n-2', n2);
  states.listen(DISMISS_NOTIFICATION, ({ payload: { id } }) => atRoot.push(id));
  notificationsReducer.mockClear();

  // WHEN: the notification bar dismisses "n-1".
  notificationBar.dispatch(dismissNotification('n-1'));

  // THEN: the reducer ran once, on the record of "n-1" alone, and no other kind ran.
  expect(notificationsReducer).toHaveBeenCalledTimes(1);
  expect(notificationsReducer).toHaveBeenCalledWith(
    { 'n-1': expect.objectContaining({ message: 'first' }) },
    expect.objectContaining({ type: DISMISS_NOTIFICATION })
  );
  expect(sendBoxValueReducer).not.toHaveBeenCalled();

  // THEN: only the subscriber of "n-1" was notified, and the action still reached the root.
  expect(n1).toHaveBeenCalledTimes(1);
  expect(n2).not.toHaveBeenCalled();
  expect(states.getState(notificationKindSpied, 'n-1')).toBeUndefined();
  expect(states.getState(notificationKindSpied, 'n-2')).toEqual(expect.objectContaining({ message: 'second' }));
  expect(atRoot).toEqual(['n-1']);
});

test('(b) a UI action bubbles from a nested scope to the root, where the unmodified submitSendBoxSaga handles it', () => {
  const states = createStates([sendBoxAttachmentsKind, sendBoxValueKind]);
  const bottomBar = states.createScope();
  const sendBox = bottomBar.createScope();
  const path: string[] = [];
  const atRoot: string[] = [];

  sendBox.listen(SUBMIT_SEND_BOX, () => path.push('send box'));
  bottomBar.listen(SUBMIT_SEND_BOX, () => path.push('bottom bar'));
  states.listen(SUBMIT_SEND_BOX, () => path.push('root'));
  states.subscribeAction(({ type }) => atRoot.push(type));
  runSaga(createSagaShell(states), submitSendBoxSaga);
  states.dispatch(connectFulfilling);

  // WHEN: the send box sets its value and submits.
  sendBox.dispatch(setSendBox(' Hello '));
  sendBox.dispatch(submitSendBox());

  // THEN: the submit went from the send box up to the root.
  expect(path).toEqual(['send box', 'bottom bar', 'root']);

  // THEN: the saga took it, selected the value that the root kind reduced, and its `put`s came back to the root.
  expect(atRoot).toEqual([
    CONNECT_FULFILLING,
    SET_SEND_BOX,
    SUBMIT_SEND_BOX,
    SEND_MESSAGE,
    SET_SEND_BOX, // The saga clears the send box.
    SET_SEND_BOX_ATTACHMENTS
  ]);
  expect(states.getState(sendBoxValueKind)).toBe('');
});

test('(c) a scope that handles an action and stops it: neither the root kinds nor the sagas see it', () => {
  const states = createStates([sendBoxAttachmentsKind, sendBoxValueKind, sendTypingIndicatorKind]);
  const bottomBar = states.createScope();
  const customSendBox = bottomBar.createScope();
  const sent: string[] = [];
  const passedBottomBar: string[] = [];
  const atRoot: string[] = [];
  let customValue = '';

  // A custom send box keeps its own value and sends it itself: the root must not handle these actions again.
  customSendBox.listen([SET_SEND_BOX, SUBMIT_SEND_BOX], (_, event) => event.stopPropagation());
  // The other listeners of the scope that stopped still run.
  customSendBox.listen(SET_SEND_BOX, ({ payload: { text } }) => (customValue = text));
  customSendBox.listen(SUBMIT_SEND_BOX, () => sent.push(customValue));
  bottomBar.listen(
    () => true,
    ({ type }) => passedBottomBar.push(type)
  );
  states.subscribeAction(({ type }) => atRoot.push(type));

  // After the log: root listeners run in the order they subscribed, and the saga channel is one of them.
  const shell = createSagaShell(states);

  runSaga(shell, submitSendBoxSaga);
  runSaga(shell, sendTypingIndicatorOnSetSendBoxSaga, ponyfill);
  states.dispatch(connectFulfilling);
  states.dispatch(setSendTypingIndicator(true));

  // WHEN: the custom send box sets its value and submits.
  customSendBox.dispatch(setSendBox('Hello'));
  customSendBox.dispatch(submitSendBox());

  // THEN: the custom send box handled both; nothing went further.
  expect(sent).toEqual(['Hello']);
  expect(passedBottomBar).toEqual([]);

  // THEN: the root kind did not reduce, and no saga sent a message or a typing indicator.
  expect(states.getState(sendBoxValueKind)).toBe('');
  expect(atRoot).toEqual([CONNECT_FULFILLING, SET_SEND_TYPING_INDICATOR]);

  // WHEN: the same action is dispatched where nobody stops it.
  bottomBar.dispatch(setSendBox('Hi'));

  // THEN: it reaches the root: the kind reduces it and the typing saga emits.
  expect(states.getState(sendBoxValueKind)).toBe('Hi');
  expect(atRoot.slice(2)).toEqual([SET_SEND_BOX, EMIT_TYPING_INDICATOR]);
});

test('(d) a listener gets only what it subscribed to and what passes through its node, until it unsubscribes', () => {
  const states = createStates([sendBoxValueKind]);
  const sendBox = states.createScope();
  const sibling = states.createScope();
  const byType = jest.fn();
  const byTypes = jest.fn();
  const byPredicate = jest.fn();
  const unlistenByType = sendBox.listen(SET_SEND_BOX, byType);

  sendBox.listen([SET_SEND_BOX, SUBMIT_SEND_BOX], byTypes);
  sendBox.listen(({ payload, type }) => type === SET_SEND_BOX && !payload.text, byPredicate);

  // WHEN: three actions are dispatched at the scope.
  const action = sendBox.dispatch(setSendBox('Hello'));

  sendBox.dispatch(submitSendBox());
  sendBox.dispatch(setSendBox(''));

  // THEN: each listener got the ones it subscribed to, as dispatched, with the event.
  expect(byType.mock.calls.map(([{ payload }]) => payload.text)).toEqual(['Hello', '']);
  expect(byTypes.mock.calls.map(([{ type }]) => type)).toEqual([SET_SEND_BOX, SUBMIT_SEND_BOX, SET_SEND_BOX]);
  expect(byTypes.mock.calls[0]).toEqual([action, { stopPropagation: expect.any(Function) }]);
  expect(byPredicate).toHaveBeenCalledTimes(1); // Only the one that clears the send box.

  // WHEN: one listener unsubscribes, then actions are dispatched at the root and at a sibling scope.
  unlistenByType();
  sendBox.dispatch(setSendBox('again'));
  states.dispatch(setSendBox('from the root'));
  sibling.dispatch(setSendBox('from a sibling'));

  // THEN: the unsubscribed listener got nothing more; actions do not go down or sideways.
  expect(byType).toHaveBeenCalledTimes(2);
  expect(byTypes).toHaveBeenCalledTimes(4);
});

test('order: the entity, the scopes from the inside out, the root kinds, the entity subscribers, the root listeners', () => {
  const states = createStates([notificationKind, sendBoxValueKind]);
  const outer = states.createScope();
  const inner = outer.createScope();
  const order: string[] = [];
  const read = () => states.getState(notificationKind, 'n-1')?.message;

  states.subscribe(notificationKind, 'n-1', () => order.push(`subscriber: ${read()}`));
  inner.listen(SET_NOTIFICATION, () => order.push(`inner: ${read()}`));
  outer.listen(SET_NOTIFICATION, () => order.push(`outer: ${read()}`));
  states.listen(SET_NOTIFICATION, () => order.push(`root: ${read()}`));

  inner.dispatch(notify('n-1', 'first'));

  // The entity reduced before anyone saw the action.
  expect(order).toEqual(['inner: first', 'outer: first', 'subscriber: first', 'root: first']);
});

test("re-entrancy: a listener's dispatch runs to completion before the action it got goes on", () => {
  const states = createStates([sendBoxValueKind]);
  const sendBox = states.createScope();
  const atRoot: string[] = [];

  // A scope turns a submit into a value at the root, without stopping the submit.
  sendBox.listen(SUBMIT_SEND_BOX, () => states.dispatch(setSendBox('from the listener')));
  states.subscribeAction(({ type }) => atRoot.push(type));

  sendBox.dispatch(submitSendBox());

  // As in DOM and Redux: the nested action reached the root first.
  expect(atRoot).toEqual([SET_SEND_BOX, SUBMIT_SEND_BOX]);
  expect(states.getState(sendBoxValueKind)).toBe('from the listener');
});
