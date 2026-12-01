import sendBoxAttachments from './reducers/sendBoxAttachments';
import sendBoxValue from './reducers/sendBoxValue';
import defineSlice from './sliceStore/defineSlice';

const sendBoxAttachmentsSlice = defineSlice('sendBoxAttachments', sendBoxAttachments, Object.freeze([]));
const sendBoxValueSlice = defineSlice('sendBoxValue', sendBoxValue, '');

/**
 * The slices every store lists, by name: the slice store holds them instead of `reducer.ts`, and `getState()` has each
 * one under its name, as before.
 */
const slices = Object.freeze([sendBoxAttachmentsSlice, sendBoxValueSlice]);

export default slices;
export { sendBoxAttachmentsSlice, sendBoxValueSlice };
