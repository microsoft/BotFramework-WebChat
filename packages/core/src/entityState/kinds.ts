import { DISMISS_NOTIFICATION, type DismissNotificationAction } from '../actions/dismissNotification';
import { SAGA_ERROR } from '../actions/sagaError';
import { SET_NOTIFICATION, type SetNotificationAction } from '../actions/setNotification';
import { SET_SEND_BOX } from '../actions/setSendBox';
import { SET_SEND_BOX_ATTACHMENTS } from '../actions/setSendBoxAttachments';
import { SET_SEND_TYPING_INDICATOR } from '../actions/setSendTypingIndicator';
import notifications from '../reducers/notifications';
import sendBoxAttachments from '../reducers/sendBoxAttachments';
import sendBoxValue from '../reducers/sendBoxValue';
import sendTypingIndicator from '../reducers/sendTypingIndicator';
import type { Notification } from '../types/internal/Notification';
import type { SendBoxAttachment } from '../types/SendBoxAttachment';
import type { EntityKind } from './types';

// The slice moved to entity state: the reducers as they are, each under the name the sagas' selectors read, and the
// action types each one subscribes to. Whoever creates the entity states lists the kinds it uses.

/** One entity per notification, keyed by notification ID. Each action addresses one notification. */
const notificationKind: EntityKind<Notification> = Object.freeze({
  keyed: true,
  name: 'notifications',
  on: Object.freeze({
    [DISMISS_NOTIFICATION]: ({ payload: { id } }: DismissNotificationAction) => id,
    // The reducer turns a saga error into the connectivity status notification.
    [SAGA_ERROR]: () => 'connectivitystatus',
    [SET_NOTIFICATION]: ({ payload: { id } }: SetNotificationAction) => id
  }),
  reducer: notifications
});

const sendBoxAttachmentsKind: EntityKind<readonly SendBoxAttachment[]> = Object.freeze({
  name: 'sendBoxAttachments',
  on: Object.freeze([SET_SEND_BOX_ATTACHMENTS]),
  reducer: sendBoxAttachments
});

const sendBoxValueKind: EntityKind<string> = Object.freeze({
  name: 'sendBoxValue',
  on: Object.freeze([SET_SEND_BOX]),
  reducer: sendBoxValue
});

const sendTypingIndicatorKind: EntityKind<boolean> = Object.freeze({
  name: 'sendTypingIndicator',
  on: Object.freeze([SET_SEND_TYPING_INDICATOR]),
  reducer: sendTypingIndicator
});

export { notificationKind, sendBoxAttachmentsKind, sendBoxValueKind, sendTypingIndicatorKind };
