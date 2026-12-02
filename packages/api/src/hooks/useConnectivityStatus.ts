import { useConnectivityStatus as useGraphConnectivityStatus } from '@msinternal/botframework-webchat-api-graph';
import { useSelector } from '@msinternal/botframework-webchat-redux-store';

const selectConnectivityStatus = ({ connectivityStatus }) => connectivityStatus;

export default function useConnectivityStatus(): [string] {
  const [connectivityStatus] = useGraphConnectivityStatus();
  const reduxConnectivityStatus = useSelector(selectConnectivityStatus);

  // Connection status is from the graph. Only Web Chat-specific statuses which are not from the connection are from Redux:
  // - "sagaerror": Web Chat failed internally, it is sticky
  // - "connectingslow": Web Chat has been connecting or reconnecting longer than usual
  return [
    reduxConnectivityStatus === 'sagaerror' ||
    (reduxConnectivityStatus === 'connectingslow' &&
      (connectivityStatus === 'reconnecting' || connectivityStatus === 'uninitialized'))
      ? reduxConnectivityStatus
      : connectivityStatus
  ];
}
