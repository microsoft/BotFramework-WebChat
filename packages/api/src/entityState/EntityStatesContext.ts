import type { EntityStates } from 'botframework-webchat-core/internal.js';
import { createContext } from 'react';

/** The entity states that `useEntityState()` reads. The prototype does not provide it from `<Composer>` yet. */
const EntityStatesContext = createContext<EntityStates | undefined>(undefined);

export default EntityStatesContext;
