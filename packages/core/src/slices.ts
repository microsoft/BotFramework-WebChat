import sendBoxAttachments from './reducers/sendBoxAttachments';
import sendBoxValue from './reducers/sendBoxValue';
import defineSlice from './sliceStore/defineSlice';
import type { SendBoxAttachment } from './types/SendBoxAttachment';

const sendBoxAttachmentsSlice = defineSlice<readonly SendBoxAttachment[]>(
  'sendBoxAttachments',
  sendBoxAttachments,
  Object.freeze([])
);
const sendBoxValueSlice = defineSlice<string>('sendBoxValue', sendBoxValue, '');

/**
 * The slices every store lists, by name: the slice store holds them instead of `reducer.ts`, and `getState()` has each
 * one under its name, as before.
 */
const slices = Object.freeze([sendBoxAttachmentsSlice, sendBoxValueSlice]);

export default slices;
export { sendBoxAttachmentsSlice, sendBoxValueSlice };
