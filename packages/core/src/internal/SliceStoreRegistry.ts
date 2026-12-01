import type createStore from '../createStore';
import type { SliceStore } from '../sliceStore/createSliceStore';

/** The slice store behind each store from `createStore()`, for the hooks that read a slice. */
export default new WeakMap<ReturnType<typeof createStore>, SliceStore>();
