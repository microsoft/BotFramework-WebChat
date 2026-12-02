import type { ActionScope } from 'botframework-webchat-core/internal.js';
import { useContext } from 'react';

import ActionScopeContext from './ActionScopeContext';
import EntityStatesContext from './EntityStatesContext';

/** The nearest `<ActionScope>`, or the root (the entity states) outside of any. */
export default function useActionScope(): ActionScope {
  const states = useContext(EntityStatesContext);
  const scope = useContext(ActionScopeContext) ?? states;

  if (!scope) {
    throw new Error('botframework-webchat: actions must be dispatched under <EntityStatesContext.Provider>');
  }

  return scope;
}
