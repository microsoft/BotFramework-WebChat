import { applyMiddleware, compose, createStore, type Middleware, type StoreEnhancer } from 'redux';
import createSagaMiddleware from 'redux-saga';
import { call, put, select, take } from 'redux-saga/effects';

import createSliceStore from './createSliceStore';
import defineSlice from './defineSlice';
import withSliceStore from './withSliceStore';

type AnyAction = { readonly payload?: any; readonly type: string };

const sendBox = defineSlice(
  'sendBoxValue',
  (state: string, { payload, type }: AnyAction) => (type === 'SET_SEND_BOX' ? payload.text : state),
  ''
);

// The rest of the state stays in Redux; 'BOOM' throws in its reducer.
const reduxReducer = (state = { language: 'en-US' }, { type }: AnyAction) => {
  if (type === 'BOOM') {
    throw new Error('reducer');
  }

  return state;
};

function setup(...middlewares: Middleware[]) {
  const sliceStore = createSliceStore([sendBox], { sendBoxValue: 'from host' });
  const sagaMiddleware = createSagaMiddleware();
  const store = createStore(
    reduxReducer,
    compose(applyMiddleware(...middlewares, sagaMiddleware), withSliceStore(sliceStore)) as StoreEnhancer
  );

  return { sagaMiddleware, sliceStore, store };
}

test('an unmodified saga takes, selects, calls and puts as with one Redux store', () => {
  const seen: string[] = [];
  const { sagaMiddleware, sliceStore, store } = setup(() => next => (action: AnyAction) => {
    seen.push(`${action.type} ${action.payload?.text ?? ''}`.trim());

    return next(action);
  });

  sagaMiddleware.run(function* () {
    yield take('SUBMIT');

    const text: string = yield select(({ sendBoxValue }) => sendBoxValue);
    const upperCase: string = yield call((text: string) => text.toUpperCase(), text);

    yield put({ payload: { text: upperCase }, type: 'SEND' });
    yield put({ payload: { text: '' }, type: 'SET_SEND_BOX' });
  });

  store.dispatch({ payload: { text: 'hello' }, type: 'SET_SEND_BOX' });
  store.dispatch({ type: 'SUBMIT' });

  expect(seen).toEqual(['SET_SEND_BOX hello', 'SUBMIT', 'SEND HELLO', 'SET_SEND_BOX']);
  expect(store.getState()).toEqual({ language: 'en-US', sendBoxValue: '' });
  expect(sliceStore.get(sendBox)).toBe('');
});

test('getState() composes both stores, the same object until either changes', () => {
  const { store } = setup();
  const first = store.getState();

  expect(first).toEqual({ language: 'en-US', sendBoxValue: 'from host' });
  expect(store.getState()).toBe(first);

  store.dispatch({ type: 'NOTHING' });
  expect(store.getState()).toBe(first);

  store.dispatch({ payload: { text: 'changed' }, type: 'SET_SEND_BOX' });
  expect(store.getState()).not.toBe(first);
  expect(store.getState()).toEqual({ language: 'en-US', sendBoxValue: 'changed' });
});

test('the slices commit before the first listener, and a listener that throws keeps them', () => {
  const { sliceStore, store } = setup();
  const order: string[] = [];

  sliceStore.subscribe(sendBox, () => order.push(`slice ${store.getState().sendBoxValue}`));
  store.subscribe(() => {
    order.push(`redux ${store.getState().sendBoxValue}`);

    throw new Error('listener');
  });

  expect(() => store.dispatch({ payload: { text: 'kept' }, type: 'SET_SEND_BOX' })).toThrow('listener');
  expect(order).toEqual(['slice kept', 'redux kept']);
  expect(store.getState().sendBoxValue).toBe('kept');
});

test('when the Redux reducer throws, the slices do not change either', () => {
  const { sliceStore, store } = setup();
  const listener = jest.fn();

  sliceStore.subscribe(sendBox, listener);

  expect(() => store.dispatch({ payload: { text: 'lost' }, type: 'BOOM' })).toThrow('reducer');

  // The next dispatch does not commit the action that threw.
  store.dispatch({ type: 'NOTHING' });

  expect(store.getState().sendBoxValue).toBe('from host');
  expect(listener).not.toHaveBeenCalled();
});

test('an invalid action gets the error of Redux', () => {
  const { store } = setup();

  expect(() => store.dispatch('SET_SEND_BOX' as unknown as AnyAction)).toThrow('Actions must be plain objects');
});
