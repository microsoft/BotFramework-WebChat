import type { SendBoxAttachment } from 'botframework-webchat-core';
import { sendBoxAttachmentsSlice } from 'botframework-webchat-core/internal.js';
import { useMemo } from 'react';

import useSliceState from './internal/useSliceState';
import useWebChatAPIContext from './internal/useWebChatAPIContext';

export default function useSendBoxAttachments(): readonly [
  readonly SendBoxAttachment[],
  // TODO: This should be Dispatch<SetStateAction<...>>, however Redux doesn't support this signature.
  //       When we move out of Redux, we should change it.
  (attachments: readonly SendBoxAttachment[]) => void
] {
  const [sendBoxAttachments] = useSliceState(sendBoxAttachmentsSlice);
  const { setSendBoxAttachments } = useWebChatAPIContext();

  return useMemo(
    () => Object.freeze([sendBoxAttachments, setSendBoxAttachments]),
    [sendBoxAttachments, setSendBoxAttachments]
  );
}
