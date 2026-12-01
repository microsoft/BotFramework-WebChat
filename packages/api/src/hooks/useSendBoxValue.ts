import { sendBoxValueSlice } from 'botframework-webchat-core/internal.js';

import useSliceState from './internal/useSliceState';
import useWebChatAPIContext from './internal/useWebChatAPIContext';

export default function useSendBoxValue(): [string, (value: string) => void] {
  return [useSliceState(sendBoxValueSlice)[0], useWebChatAPIContext().setSendBox];
}
