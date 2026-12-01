/// <reference types="jest" />

import { runSaga } from 'redux-saga';

import connect, { CONNECT_FULFILLING } from '../actions/connect';
import setSendBox from '../actions/setSendBox';
import setSendTypingIndicator from '../actions/setSendTypingIndicator';
import submitSendBox from '../actions/submitSendBox';
import connectionStatusToNotificationSaga from '../sagas/connectionStatusToNotificationSaga';
import sendTypingIndicatorOnSetSendBoxSaga from '../sagas/sendTypingIndicatorOnSetSendBoxSaga';
import submitSendBoxSaga from '../sagas/submitSendBoxSaga';
import createEntityStates from './createEntityStates';
import createSagaShell from './createSagaShell';
import { notificationKind, sendBoxAttachmentsKind, sendBoxValueKind, sendTypingIndicatorKind } from './kinds';

type Action = { readonly payload?: any; readonly type: string };

// Only the clock of the ponyfill is used: `prepareAction()` and `sendTypingIndicatorOnSetSendBoxSaga` read it.
const ponyfill = { Date: { now: () => 1_000 } as DateConstructor } as any;

function createStatesWithLog() {
  const states = createEntityStates({
    kinds: [notificationKind, sendBoxAttachmentsKind, sendBoxValueKind, sendTypingIndicatorKind],
    ponyfill
  });
  const log: Action[] = [];

  states.subscribeAction(action => log.push(action));

  return { log, states };
}

// What `whileConnected()` waits for before the sagas run.
const connectFulfilling = {
  meta: { userID: 'u-1', username: 'User' },
  payload: { directLine: {} },
  type: CONNECT_FULFILLING
};

test('connectionStatusToNotificationSaga: take CONNECT, put SET_NOTIFICATION creates the notification with no consumer', async () => {
  const { states } = createStatesWithLog();
  let pushStatus: (status: number) => void;
  const directLine = {
    connectionStatus$: {
      subscribe: ({ next }) => {
        pushStatus = next;

        return { unsubscribe: jest.fn() };
      }
    }
  };

  runSaga(createSagaShell(states), connectionStatusToNotificationSaga);
  states.dispatch(connect({ directLine, userID: 'u-1', username: 'User' }));

  // The saga waits on a promise for each status: wait until the notification changes.
  const pushStatusAndWait = (status: number) => {
    const changed = new Promise(resolve => states.subscribe(notificationKind, 'connectivitystatus', resolve as any));

    pushStatus(status);

    return changed;
  };

  await pushStatusAndWait(2);

  expect(states.getState(notificationKind, 'connectivitystatus')).toEqual({
    alt: undefined,
    data: undefined,
    id: 'connectivitystatus',
    level: 'success',
    message: 'connected',
    timestamp: 1_000 // `meta.now`: `put` went through the new `dispatch()`, which prepared it.
  });

  await pushStatusAndWait(4);

  expect(states.getState(notificationKind, 'connectivitystatus')).toEqual(
    expect.objectContaining({ level: 'error', message: 'failedtoconnect' })
  );
});

test('submitSendBoxSaga: select reads the send box through the view, put clears it', () => {
  const { log, states } = createStatesWithLog();

  runSaga(createSagaShell(states), submitSendBoxSaga);
  states.dispatch(connectFulfilling);
  states.dispatch(setSendBox(' Hello '));
  states.dispatch(submitSendBox());

  // Nobody created `sendBoxAttachments`: the view gave the reducer's initial state, `[]`.
  expect(log.map(({ type }) => type)).toEqual([
    CONNECT_FULFILLING,
    'WEB_CHAT/SET_SEND_BOX',
    'WEB_CHAT/SUBMIT_SEND_BOX',
    'WEB_CHAT/SEND_MESSAGE', // The saga's `put`s, after the action it took, in order.
    'WEB_CHAT/SET_SEND_BOX',
    'WEB_CHAT/SET_SEND_BOX_ATTACHMENTS'
  ]);
  expect(log[3].payload).toEqual(expect.objectContaining({ attachments: [], method: 'keyboard', text: 'Hello' }));
  expect(states.getState(sendBoxValueKind)).toBe('');
});

test('sendTypingIndicatorOnSetSendBoxSaga: select of an entity nobody created gives its initial state', () => {
  const { log, states } = createStatesWithLog();
  const emitted = () => log.filter(({ type }) => type === 'WEB_CHAT/EMIT_TYPING_INDICATOR');

  runSaga(createSagaShell(states), sendTypingIndicatorOnSetSendBoxSaga, ponyfill);
  states.dispatch(connectFulfilling);

  // Nobody created `sendTypingIndicator`: the saga selected `false` and waits for it to become true.
  states.dispatch(setSendBox('H'));

  expect(emitted()).toHaveLength(0);

  states.dispatch(setSendTypingIndicator(true));
  states.dispatch(setSendBox('Hi'));

  expect(emitted()).toHaveLength(1);
});

test('a saga error dispatches SAGA_ERROR, as the saga middleware does', () => {
  const consoleError = jest.spyOn(console, 'error').mockImplementation(jest.fn());
  const { states } = createStatesWithLog();

  // eslint-disable-next-line require-yield
  runSaga(createSagaShell(states), function* () {
    throw new Error('artificial');
  });

  // The notifications reducer turns SAGA_ERROR into the `connectivitystatus` notification.
  expect(states.getState(notificationKind, 'connectivitystatus')).toEqual({ message: 'javascripterror' });
  expect(consoleError).toHaveBeenCalledWith(new Error('artificial'));

  consoleError.mockRestore();
});
