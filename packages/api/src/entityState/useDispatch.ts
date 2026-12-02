import type { ActionScope } from 'botframework-webchat-core/internal.js';

import useActionScope from './useActionScope';

/** Dispatches at the nearest `<ActionScope>` (the root outside of any): the action bubbles from there to the root. */
export default function useDispatch(): ActionScope['dispatch'] {
  return useActionScope().dispatch;
}
