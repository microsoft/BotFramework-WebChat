import type { ActionListener, ActionMatch } from 'botframework-webchat-core/internal.js';
import { useLayoutEffect } from 'react';
import { useRefFrom } from 'use-ref-from';

import useActionScope from './useActionScope';

/**
 * Listens at the nearest `<ActionScope>` (the root outside of any) to the actions that pass through it and match: those
 * dispatched under it, until a listener below stops them. The listener can stop them too.
 *
 * `match` is compared by identity: memoize a list or a predicate.
 */
export default function useActionListener(match: ActionMatch, listener: ActionListener): void {
  const listenerRef = useRefFrom(listener);
  const scope = useActionScope();

  // A layout effect: it listens before the passive effects of the children dispatch.
  useLayoutEffect(
    () => scope.listen(match, (action, event) => listenerRef.current(action, event)),
    [listenerRef, match, scope]
  );
}
