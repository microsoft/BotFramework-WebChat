import type { ActionScope } from 'botframework-webchat-core/internal.js';
import { createContext } from 'react';

/** The nearest `<ActionScope>`: where `useDispatch()` dispatches and `useActionListener()` listens. */
const ActionScopeContext = createContext<ActionScope | undefined>(undefined);

export default ActionScopeContext;
