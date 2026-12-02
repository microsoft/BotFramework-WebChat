import { reactNode, validateProps } from '@msinternal/botframework-webchat-react-valibot';
import React, { memo, useMemo } from 'react';
import { object, optional, pipe, readonly, type InferInput } from 'valibot';

import ActionScopeContext from './ActionScopeContext';
import useActionScope from './useActionScope';

const actionScopePropsSchema = pipe(
  object({
    children: optional(reactNode())
  }),
  readonly()
);

type ActionScopeProps = InferInput<typeof actionScopePropsSchema>;

/**
 * A node of the render tree that actions propagate through, e.g. one per surface (the send box). Actions dispatched
 * under it bubble through it, then through its parent scopes, up to the root.
 */
function ActionScope(props: ActionScopeProps) {
  const { children } = validateProps(actionScopePropsSchema, props);
  const parent = useActionScope();

  return (
    <ActionScopeContext.Provider value={useMemo(() => parent.createScope(), [parent])}>
      {children}
    </ActionScopeContext.Provider>
  );
}

ActionScope.displayName = 'ActionScope';

export default memo(ActionScope);
export { actionScopePropsSchema, type ActionScopeProps };
