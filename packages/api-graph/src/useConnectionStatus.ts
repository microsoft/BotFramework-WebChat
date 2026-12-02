import { useSyncExternalStore } from '@msinternal/botframework-webchat-react-hooks';
import { useCallback, useContext, useMemo } from 'react';
import Graph2Context from './Graph2Context';

type Subscribe = (onStoreChange: () => void) => () => void;

export default function useConnectionStatus(): readonly [number] {
  const { graph } = useContext(Graph2Context);

  const connectionStatus = useSyncExternalStore(
    useCallback<Subscribe>(
      onStoreChange =>
        graph.subscribe(affectedNodeIds => {
          if (affectedNodeIds.has('_:conversation')) {
            onStoreChange();
          }
        }),
      [graph]
    ),
    useCallback(() => graph.getConversationNode()['urn:microsoft:botFramework:webChat:connectionStatus'][0], [graph])
  );

  return useMemo(() => Object.freeze([connectionStatus] as const), [connectionStatus]);
}
