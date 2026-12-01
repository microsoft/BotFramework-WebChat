import createSliceStore from './createSliceStore';
import defineSlice, { defineKeyedSlice, type SliceAction } from './defineSlice';

type ToggleAction = SliceAction & { readonly payload: { readonly id: string } };

const counter = defineSlice('counter', (state: number, { type }) => (type === 'INCREMENT' ? state + 1 : state), 0);

// One "expanded" flag per activity: the key is the activity ID in the action, deleted when the activity is.
const expanded = defineKeyedSlice<boolean>(
  'expanded',
  (state, action) => (action.type === 'TOGGLE' ? !state : action.type === 'DELETE_ACTIVITY' ? undefined : state),
  { init: () => false, keyOf: action => (action as ToggleAction).payload?.id }
);

const toggle = (id: string): ToggleAction => ({ payload: { id }, type: 'TOGGLE' });

test('states are created on first use, from the host initial state or the slice', () => {
  const sliceStore = createSliceStore([counter, expanded], { counter: 10 });

  expect(sliceStore.get(counter)).toBe(10);
  expect(sliceStore.get(expanded, 'a1')).toBe(false);
  // Like `useReducer(reducer, initialArg)`: the initial state given on first use.
  expect(sliceStore.get(expanded, 'a2', true)).toBe(true);
  // Later initial states are ignored: the state exists.
  expect(sliceStore.get(expanded, 'a2', false)).toBe(true);
});

test('reduce() changes nothing until commit()', () => {
  const sliceStore = createSliceStore([counter]);
  const listener = jest.fn();

  sliceStore.subscribe(counter, listener);

  const commit = sliceStore.reduce({ type: 'INCREMENT' });

  expect(sliceStore.get(counter)).toBe(0);
  expect(listener).not.toHaveBeenCalled();

  commit();

  expect(sliceStore.get(counter)).toBe(1);
  expect(listener).toHaveBeenCalledTimes(1);
});

test('an action reaches only its key and notifies only the listeners of that key', () => {
  const sliceStore = createSliceStore([counter, expanded]);
  const a1 = jest.fn();
  const a2 = jest.fn();
  const counterListener = jest.fn();

  sliceStore.subscribe(expanded, 'a1', a1);
  sliceStore.subscribe(expanded, 'a2', a2);
  sliceStore.subscribe(counter, counterListener);

  sliceStore.reduce(toggle('a1'))();

  expect(sliceStore.get(expanded, 'a1')).toBe(true);
  expect(sliceStore.get(expanded, 'a2')).toBe(false);
  expect(a1).toHaveBeenCalledTimes(1);
  expect(a2).not.toHaveBeenCalled();
  expect(counterListener).not.toHaveBeenCalled();
});

test('a keyed reducer that returns undefined deletes the key', () => {
  const sliceStore = createSliceStore([expanded]);

  sliceStore.reduce(toggle('a1'))();
  sliceStore.reduce({ payload: { id: 'a1' }, type: 'DELETE_ACTIVITY' } as SliceAction)();

  // Created again from `init()`.
  expect(sliceStore.get(expanded, 'a1')).toBe(false);
});

test('getStates() has the slices without keys, the same object until one changes', () => {
  const sliceStore = createSliceStore([counter, expanded]);
  const first = sliceStore.getStates();

  expect(first).toEqual({ counter: 0 });

  sliceStore.reduce(toggle('a1'))();
  expect(sliceStore.getStates()).toBe(first);

  sliceStore.reduce({ type: 'INCREMENT' })();
  expect(sliceStore.getStates()).toEqual({ counter: 1 });
  expect(sliceStore.getStates()).not.toBe(first);
});

test('a slice that is not listed throws, list() adds it', () => {
  const sliceStore = createSliceStore([counter]);

  expect(() => sliceStore.get(expanded, 'a1')).toThrow('slice "expanded" is not listed');

  sliceStore.list(expanded);

  expect(sliceStore.get(expanded, 'a1')).toBe(false);
});

test('a reducer that reduces again throws', () => {
  // eslint-disable-next-line prefer-const
  let sliceStore: ReturnType<typeof createSliceStore>;
  const reentrant = defineSlice(
    'reentrant',
    state => {
      sliceStore.reduce({ type: 'NESTED' });

      return state;
    },
    0
  );

  sliceStore = createSliceStore([reentrant]);

  expect(() => sliceStore.reduce({ type: 'ANY' })).toThrow('slice reducers may not dispatch actions');
});
