import { useSyncExternalStore } from '@msinternal/botframework-webchat-react-hooks';
import { useContext, useMemo } from 'react';
import Graph2Context from './Graph2Context.ts';
import getConnectivityStatusStore, { type ConnectivityStatus } from './private/getConnectivityStatusStore.ts';

function useConnectivityStatus(): readonly [ConnectivityStatus] {
  const { graph } = useContext(Graph2Context);

  const { getSnapshot, subscribe } = getConnectivityStatusStore(graph);
  const connectivityStatus = useSyncExternalStore(subscribe, getSnapshot);

  return useMemo(() => Object.freeze([connectivityStatus] as const), [connectivityStatus]);
}

export default useConnectivityStatus;
export { type ConnectivityStatus };
