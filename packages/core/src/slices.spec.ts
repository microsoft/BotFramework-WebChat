import setSendBox from './actions/setSendBox';
import setSendBoxAttachments from './actions/setSendBoxAttachments';
import createStore from './createStore';
import SliceStoreRegistry from './internal/SliceStoreRegistry';
import sendBoxAttachmentsSelector from './selectors/sendBoxAttachments';
import sendBoxValueSelector from './selectors/sendBoxValue';
import { sendBoxAttachmentsSlice, sendBoxValueSlice } from './slices';

test('the send box is held by the slice store and read by the selectors of today', () => {
  const store = createStore();
  const sliceStore = SliceStoreRegistry.get(store);
  const attachments = Object.freeze([Object.freeze({ blob: new Blob(['x']) })]);

  store.dispatch(setSendBox('Hello'));
  store.dispatch(setSendBoxAttachments(attachments));

  expect(sliceStore.get(sendBoxValueSlice)).toBe('Hello');
  expect(sliceStore.get(sendBoxAttachmentsSlice)).toBe(attachments);
  expect(sendBoxValueSelector(store.getState())).toBe('Hello');
  expect(sendBoxAttachmentsSelector(store.getState())).toBe(attachments);
});

test('the initial state of the host seeds the send box, Redux does not see it', () => {
  const consoleError = jest.spyOn(console, 'error').mockImplementation(() => undefined);
  const store = createStore({ sendBoxValue: 'Draft' });

  try {
    expect(SliceStoreRegistry.get(store).get(sendBoxValueSlice)).toBe('Draft');
    expect(sendBoxValueSelector(store.getState())).toBe('Draft');
    // `combineReducers()` warns about a preloaded key it has no reducer for.
    expect(consoleError).not.toHaveBeenCalled();
  } finally {
    consoleError.mockRestore();
  }
});
