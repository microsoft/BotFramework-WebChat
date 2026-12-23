import { hooks } from 'botframework-webchat-api';
import { type DirectLineCardAction } from 'botframework-webchat-core';
import { validateProps } from '@msinternal/botframework-webchat-react-valibot';
import { useStyles, webChatPrefixedClassName } from '@msinternal/botframework-webchat-styles/react';
import cx from 'classnames';
import React, { memo, useCallback, type MouseEventHandler } from 'react';
import { any, literal, number, object, optional, pipe, readonly, string, union, type InferInput } from 'valibot';

import useFocusVisible from '../hooks/internal/useFocusVisible';
import useLocalizeAccessKey from '../hooks/internal/useLocalizeAccessKey';
import useSuggestedActionsAccessKey from '../hooks/internal/useSuggestedActionsAccessKey';
import useFocus from '../hooks/useFocus';
import useScrollToEnd from '../hooks/useScrollToEnd';
import useItemRef from '../providers/RovingTabIndex/useItemRef';
import testIds from '../testIds';
import AccessibleButton from '../Utils/AccessibleButton';
import useFocusAccessKeyEffect from '../Utils/AccessKeySink/useFocusAccessKeyEffect';
import styles from './SuggestedActions.module.css';

const { useDirection, usePerformCardAction, useStyleOptions, useSuggestedActionsHooks, useUIState } = hooks;

const suggestedActionPropsSchema = pipe(
  object({
    buttonText: string(),
    className: optional(string()),
    displayText: optional(string()),
    image: optional(string()),
    imageAlt: optional(string()),
    itemIndex: number(),
    text: optional(string()),
    textClassName: optional(string()),
    type: optional(
      union([
        literal('call'),
        literal('downloadFile'),
        literal('imBack'),
        literal('messageBack'),
        literal('openUrl'),
        literal('playAudio'),
        literal('playVideo'),
        literal('postBack'),
        literal('showImage'),
        literal('signin'),
        literal('webchat:callURL')
      ])
    ),
    value: any()
  }),
  readonly()
);

type SuggestedActionProps = InferInput<typeof suggestedActionPropsSchema>;

function SuggestedAction(props: SuggestedActionProps) {
  const {
    buttonText,
    className,
    displayText = '',
    image = '',
    imageAlt,
    itemIndex,
    text = '',
    textClassName,
    type,
    value
  } = validateProps(suggestedActionPropsSchema, props);

  const [_, setSuggestedActions] = useSuggestedActionsHooks().useSuggestedActions();
  const [{ suggestedActionsStackedLayoutButtonTextWrap }] = useStyleOptions();
  const [accessKey] = useSuggestedActionsAccessKey();
  const classNames = useStyles(styles, webChatPrefixedClassName);
  const [direction] = useDirection();
  const [uiState] = useUIState();
  const focus = useFocus();
  const focusRef = useItemRef<HTMLButtonElement>(itemIndex);
  const localizeAccessKeyAsAriaKeyShortcuts = useLocalizeAccessKey('aria-keyshortcuts');
  const performCardAction = usePerformCardAction();
  const scrollToEnd = useScrollToEnd();

  const [focusVisible] = useFocusVisible(focusRef);

  const handleClick = useCallback<MouseEventHandler<HTMLButtonElement>>(
    ({ target }) => {
      (async function () {
        // We need to focus to the send box before we are performing this card action.
        // The will make sure the focus is always on Web Chat.
        // Otherwise, the focus may momentarily send to `document.body` and screen reader will be confused.
        await focus('sendBoxWithoutKeyboard');

        // TODO: [P3] #XXX We should not destruct DirectLineCardAction into React props and pass them in. It makes typings difficult.
        //       Instead, we should pass a "cardAction" props.
        performCardAction({ displayText, text, type, value } as DirectLineCardAction, { target });

        // Since "openUrl" and "webchat:callURL" actions do not actually submit or send any activity,
        // suggested action buttons will not hide automatically after click. We need to hide it manually.
        (type === 'openUrl' || type === 'webchat:callURL') && setSuggestedActions([]);

        scrollToEnd();
      })();
    },
    [displayText, focus, performCardAction, scrollToEnd, setSuggestedActions, text, type, value]
  );

  useFocusAccessKeyEffect(accessKey, focusRef);

  return (
    <AccessibleButton
      {...(accessKey ? { 'aria-keyshortcuts': localizeAccessKeyAsAriaKeyShortcuts(accessKey) } : {})}
      className={cx(
        classNames['suggested-action'],
        {
          [classNames['suggested-action--focus-visible']]: focusVisible,
          [classNames['suggested-action--rtl']]: direction === 'rtl',
          [classNames['suggested-action--wrapping']]: suggestedActionsStackedLayoutButtonTextWrap
        },
        className
      )}
      data-testid={testIds.suggestedActionButton}
      disabled={uiState === 'disabled'}
      onClick={handleClick}
      ref={focusRef}
      type="button"
    >
      {image && (
        <img
          alt={imageAlt}
          className={cx(
            classNames['suggested-action__image'],
            direction === 'rtl' && 'webchat__suggested-action__image--rtl'
          )}
          src={image}
        />
      )}
      <span className={cx(classNames['suggested-action__text'], textClassName)}>{buttonText}</span>
      <div className={classNames['suggested-action__keyboard-focus-indicator']} />
    </AccessibleButton>
  );
}

export default memo(SuggestedAction);
export { suggestedActionPropsSchema, type SuggestedActionProps };
