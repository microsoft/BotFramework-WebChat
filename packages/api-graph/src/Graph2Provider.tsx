import { reactNode, validateProps, type InferReactProps } from '@msinternal/botframework-webchat-react-valibot';
import { DirectLineJSGraph } from '@msinternal/botframework-webchat-store';
import React, { memo, useMemo } from 'react';
import { object, optional, pipe, readonly, unknown } from 'valibot';
import Graph2Context from './Graph2Context.ts';

const graph2ProviderPropsSchema = pipe(
  object({
    children: optional(reactNode()),
    directLineJSConnection: unknown()
  }),
  readonly()
);

type Graph2ProviderProps = InferReactProps<typeof graph2ProviderPropsSchema>;

const Graph2Provider = (props: Graph2ProviderProps) => {
  const { children, directLineJSConnection } = validateProps(graph2ProviderPropsSchema, props);

  const graph = useMemo(
    () => ({ graph: new DirectLineJSGraph(directLineJSConnection as any) }),
    [directLineJSConnection]
  );

  return <Graph2Context.Provider value={graph}>{children}</Graph2Context.Provider>;
};

Graph2Provider.displayName = 'Graph2Provider';

export default memo(Graph2Provider);
export { type Graph2ProviderProps };
