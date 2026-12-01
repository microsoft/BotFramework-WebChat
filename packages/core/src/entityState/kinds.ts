import notifications from '../reducers/notifications';
import sendBoxAttachments from '../reducers/sendBoxAttachments';
import sendBoxValue from '../reducers/sendBoxValue';
import sendTypingIndicator from '../reducers/sendTypingIndicator';
import type { Notification } from '../types/internal/Notification';
import type { SendBoxAttachment } from '../types/SendBoxAttachment';
import type { EntityKind } from './types';

// The slice moved to entity state: the reducers as they are, each under the name the sagas' selectors read. Whoever
// creates the entity states lists the kinds it uses.

/** One entity per notification, keyed by notification ID. */
const notificationKind: EntityKind<Notification> = Object.freeze({
  keyed: true,
  name: 'notifications',
  reducer: notifications
});

const sendBoxAttachmentsKind: EntityKind<readonly SendBoxAttachment[]> = Object.freeze({
  name: 'sendBoxAttachments',
  reducer: sendBoxAttachments
});

const sendBoxValueKind: EntityKind<string> = Object.freeze({ name: 'sendBoxValue', reducer: sendBoxValue });

const sendTypingIndicatorKind: EntityKind<boolean> = Object.freeze({
  name: 'sendTypingIndicator',
  reducer: sendTypingIndicator
});

export { notificationKind, sendBoxAttachmentsKind, sendBoxValueKind, sendTypingIndicatorKind };
