import type { DirectLineJSGraph } from '@msinternal/botframework-webchat-store';
import { createContext } from 'react';

type Graph2ContextType = {
  graph: DirectLineJSGraph;
};

const Graph2Context = createContext<Graph2ContextType>({} as any);

export default Graph2Context;
export { type Graph2ContextType };
