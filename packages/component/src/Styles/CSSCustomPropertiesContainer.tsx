import { reactNode, validateProps } from '@msinternal/botframework-webchat-react-valibot';
import { makeCreateStyles } from '@msinternal/botframework-webchat-styles';
import { InjectStyleElements } from '@msinternal/botframework-webchat-styles/react';
import { useStyleOptions } from 'botframework-webchat-api/hook.js';
import classNames from 'classnames';
import random from 'math-random';
import React, { forwardRef, memo, useMemo, useState, type Ref } from 'react';
import { object, optional, pipe, readonly, string, undefinedable, type InferInput } from 'valibot';
import CustomPropertyNames from './CustomPropertyNames';
import getDefaultSpinnerAnimationImageURL from './private/getDefaultSpinnerAnimationImageURL';
import getDefaultTypingAnimationImageURL from './private/getDefaultTypingAnimationImageURL';
import { StrictStyleOptions } from 'botframework-webchat-api';

const customPropertiesContainerPropsSchema = pipe(
  object({
    children: optional(reactNode()),
    className: optional(string()),
    // Intentionally undefinedable() instead of optional() to remind caller they should pass nonce.
    nonce: undefinedable(string())
  }),
  readonly()
);

type CustomPropertiesContainerProps = InferInput<typeof customPropertiesContainerPropsSchema>;

const webchatCustomPropertiesClass = 'webchat__css-custom-properties';

function uniqueId() {
  // eslint-disable-next-line no-magic-numbers
  return Math.ceil(random() * Number.MAX_SAFE_INTEGER).toString(36);
}

// A number is in pixels, as emotion did; `unset` when the option is not set.
function toLength(value: number | string | undefined): string {
  return typeof value === 'number' ? `${value}px` : value || 'unset';
}

// `unset` when the option is not set: a `var()` with a fallback then uses the fallback, one without takes the initial
// value of the property, as emotion did when it left the declaration out.
function orUnset(value: string | undefined): string {
  return value || 'unset';
}

// The smaller of the two when both are numbers, as emotion did; otherwise `unset`, so CSS falls back to the height.
function toMinLength(first: number | string | undefined, second: number | string | undefined): string {
  return typeof first === 'number' && typeof second === 'number' ? `${Math.min(first, second)}px` : 'unset';
}

function hasBundleStyleOptions(styleOptions: StrictStyleOptions): styleOptions is StrictStyleOptions & {
  cardPushButtonBackgroundColor?: string;
  cardPushButtonTextColor?: string;
} {
  return 'cardPushButtonBackgroundColor' in styleOptions || 'cardPushButtonTextColor' in styleOptions;
}

function CustomPropertiesContainer(props: CustomPropertiesContainerProps, ref: Ref<HTMLDivElement>) {
  const { children, className, nonce } = validateProps(customPropertiesContainerPropsSchema, props);

  const [styleOptions] = useStyleOptions();
  // Same class for the lifetime of the container: when style options change, the previous <style> keeps applying until
  // the effect replaces it, instead of leaving the elements without custom properties for a frame.
  const [randomClass] = useState(
    () => `w${uniqueId()}_${webchatCustomPropertiesClass.replace('webchat__', '')}` as const
  );

  const [styleElements, classNameState] = useMemo(() => {
    const {
      accent,
      avatarBorderRadius,
      avatarSize,
      backgroundColor,
      borderAnimationColor1,
      borderAnimationColor2,
      borderAnimationColor3,
      botAvatarBackgroundColor,
      bubbleAttachmentMaxWidth,
      bubbleAttachmentMinWidth,
      bubbleBackground,
      bubbleBorderColor,
      bubbleBorderRadius,
      bubbleBorderStyle,
      bubbleBorderWidth,
      bubbleFromUserBackground,
      bubbleFromUserBorderColor,
      bubbleFromUserBorderRadius,
      bubbleFromUserBorderStyle,
      bubbleFromUserBorderWidth,
      bubbleFromUserNubOffset,
      bubbleFromUserNubSize,
      bubbleFromUserTextColor,
      bubbleTextColor,
      bubbleImageMaxHeight,
      bubbleImageMinHeight,
      bubbleMessageMaxWidth,
      bubbleMessageMinWidth,
      bubbleMinHeight,
      bubbleNubOffset,
      bubbleNubSize,
      connectivityIconPadding,
      connectivityMarginLeftRight,
      connectivityMarginTopBottom,
      connectivityTextSize,
      failedConnectivity,
      fontSizeSmall,
      markdownExternalLinkIconImage,
      messageActivityWordBreak,
      microphoneButtonColorOnDictate,
      monospaceFont,
      notificationText,
      paddingRegular,
      paddingWide,
      primaryFont,
      rootHeight,
      rootWidth,
      rootZIndex,
      scrollToEndButtonFontSize,
      sendBoxAttachmentBarMaxHeight,
      sendBoxBackground,
      sendBoxBorderBottom,
      sendBoxBorderLeft,
      sendBoxBorderRight,
      sendBoxBorderTop,
      sendBoxButtonColor,
      sendBoxButtonColorOnActive,
      sendBoxButtonColorOnDisabled,
      sendBoxButtonColorOnFocus,
      sendBoxButtonColorOnHover,
      sendBoxButtonKeyboardFocusIndicatorBorderColor,
      sendBoxButtonKeyboardFocusIndicatorBorderRadius,
      sendBoxButtonKeyboardFocusIndicatorBorderStyle,
      sendBoxButtonKeyboardFocusIndicatorBorderWidth,
      sendBoxButtonKeyboardFocusIndicatorInset,
      sendBoxButtonShadeBorderRadius,
      sendBoxButtonShadeColor,
      sendBoxButtonShadeColorOnActive,
      sendBoxButtonShadeColorOnDisabled,
      sendBoxButtonShadeColorOnFocus,
      sendBoxButtonShadeColorOnHover,
      sendBoxButtonShadeInset,
      sendBoxDisabledTextColor,
      sendBoxHeight,
      sendBoxMaxHeight,
      sendBoxPlaceholderColor,
      sendBoxTextColor,
      slowConnectivity,
      spinnerAnimationBackgroundImage,
      spinnerAnimationHeight,
      spinnerAnimationPadding,
      spinnerAnimationWidth,
      subtle,
      suggestedActionBackgroundColor,
      suggestedActionBackgroundColorOnActive,
      suggestedActionBackgroundColorOnDisabled,
      suggestedActionBackgroundColorOnFocus,
      suggestedActionBackgroundColorOnHover,
      suggestedActionBorderColor,
      suggestedActionBorderColorOnActive,
      suggestedActionBorderColorOnDisabled,
      suggestedActionBorderColorOnFocus,
      suggestedActionBorderColorOnHover,
      suggestedActionBorderRadius,
      suggestedActionBorderStyle,
      suggestedActionBorderStyleOnActive,
      suggestedActionBorderStyleOnDisabled,
      suggestedActionBorderStyleOnFocus,
      suggestedActionBorderStyleOnHover,
      suggestedActionBorderWidth,
      suggestedActionBorderWidthOnActive,
      suggestedActionBorderWidthOnDisabled,
      suggestedActionBorderWidthOnFocus,
      suggestedActionBorderWidthOnHover,
      suggestedActionHeight,
      suggestedActionImageHeight,
      suggestedActionKeyboardFocusIndicatorBorderColor,
      suggestedActionKeyboardFocusIndicatorBorderRadius,
      suggestedActionKeyboardFocusIndicatorBorderStyle,
      suggestedActionKeyboardFocusIndicatorBorderWidth,
      suggestedActionKeyboardFocusIndicatorInset,
      suggestedActionTextColor,
      suggestedActionTextColorOnActive,
      suggestedActionTextColorOnDisabled,
      suggestedActionTextColorOnFocus,
      suggestedActionTextColorOnHover,
      suggestedActionsCarouselFlipperBoxWidth,
      suggestedActionsCarouselFlipperCursor,
      suggestedActionsCarouselFlipperSize,
      suggestedActionsFlowMaxHeight,
      suggestedActionsStackedHeight,
      suggestedActionsStackedLayoutButtonMaxHeight,
      suggestedActionsStackedOverflow,
      suggestedActionsVisualKeyboardIndicatorColor,
      suggestedActionsVisualKeyboardIndicatorStyle,
      suggestedActionsVisualKeyboardIndicatorWidth,
      timestampColor,
      toastErrorBackgroundColor,
      toastErrorColor,
      toastFontSize,
      toastIconWidth,
      toastInfoBackgroundColor,
      toastInfoColor,
      toastSeparatorColor,
      toastSuccessBackgroundColor,
      toastSuccessColor,
      toastTextPadding,
      toastWarnBackgroundColor,
      toastWarnColor,
      toasterHeight,
      toasterMaxHeight,
      toasterSingularMaxHeight,
      transcriptActivityVisualKeyboardIndicatorColor,
      transcriptActivityVisualKeyboardIndicatorStyle,
      transcriptActivityVisualKeyboardIndicatorWidth,
      transcriptOverlayButtonBackground,
      transcriptOverlayButtonBackgroundOnDisabled,
      transcriptOverlayButtonBackgroundOnFocus,
      transcriptOverlayButtonBackgroundOnHover,
      transcriptOverlayButtonColor,
      transcriptOverlayButtonColorOnDisabled,
      transcriptOverlayButtonColorOnFocus,
      transcriptOverlayButtonColorOnHover,
      transcriptTerminatorBackgroundColor,
      transcriptTerminatorBorderRadius,
      transcriptTerminatorColor,
      transcriptTerminatorFontSize,
      transcriptVisualKeyboardIndicatorColor,
      transcriptVisualKeyboardIndicatorStyle,
      transcriptVisualKeyboardIndicatorWidth,
      transitionDuration,
      transitionEasing,
      typingAnimationBackgroundImage,
      typingAnimationHeight,
      typingAnimationWidth,
      userAvatarBackgroundColor,
      videoHeight
    } = styleOptions;

    let bundleStyleProps = '';
    if (hasBundleStyleOptions(styleOptions)) {
      const { cardPushButtonBackgroundColor, cardPushButtonTextColor } = styleOptions;
      bundleStyleProps = `
  ${CustomPropertyNames.BackgroundCardPushButton}: ${cardPushButtonBackgroundColor};
  ${CustomPropertyNames.ColorCardPushButton}: ${cardPushButtonTextColor};
`;
    }

    const contents = `
.${webchatCustomPropertiesClass}.${randomClass} {
  display: contents;
  /* From component */
  ${CustomPropertyNames.BackgroundAvatar}: ${botAvatarBackgroundColor || accent};
  ${CustomPropertyNames.BackgroundAvatarUser}: ${userAvatarBackgroundColor || accent};
  ${CustomPropertyNames.BackgroundBubble}: ${bubbleBackground};
  ${CustomPropertyNames.BackgroundBubbleUser}: ${bubbleFromUserBackground};
  ${CustomPropertyNames.BackgroundImageSpinnerAnimation}: ${spinnerAnimationBackgroundImage || `url('${getDefaultSpinnerAnimationImageURL()}')`};
  ${CustomPropertyNames.BackgroundImageTypingAnimation}: ${typingAnimationBackgroundImage || `url('${getDefaultTypingAnimationImageURL()}')`};
  ${CustomPropertyNames.BackgroundRoot}: ${orUnset(backgroundColor)};
  ${CustomPropertyNames.BackgroundSendBox}: ${sendBoxBackground};
  ${CustomPropertyNames.BackgroundSendBoxButtonShade}: ${orUnset(sendBoxButtonShadeColor)};
  ${CustomPropertyNames.BackgroundSendBoxButtonShadeActive}: ${orUnset(sendBoxButtonShadeColorOnActive)};
  ${CustomPropertyNames.BackgroundSendBoxButtonShadeDisabled}: ${orUnset(sendBoxButtonShadeColorOnDisabled)};
  ${CustomPropertyNames.BackgroundSendBoxButtonShadeFocus}: ${orUnset(sendBoxButtonShadeColorOnFocus)};
  ${CustomPropertyNames.BackgroundSendBoxButtonShadeHover}: ${orUnset(sendBoxButtonShadeColorOnHover)};
  ${CustomPropertyNames.BackgroundSuggestedAction}: ${orUnset(suggestedActionBackgroundColor)};
  ${CustomPropertyNames.BackgroundSuggestedActionActive}: ${orUnset(suggestedActionBackgroundColorOnActive)};
  ${CustomPropertyNames.BackgroundSuggestedActionDisabled}: ${orUnset(suggestedActionBackgroundColorOnDisabled)};
  ${CustomPropertyNames.BackgroundSuggestedActionFocus}: ${orUnset(suggestedActionBackgroundColorOnFocus)};
  ${CustomPropertyNames.BackgroundSuggestedActionHover}: ${orUnset(suggestedActionBackgroundColorOnHover)};
  ${CustomPropertyNames.BackgroundToastError}: ${toastErrorBackgroundColor};
  ${CustomPropertyNames.BackgroundToastInfo}: ${toastInfoBackgroundColor};
  ${CustomPropertyNames.BackgroundToastSuccess}: ${toastSuccessBackgroundColor};
  ${CustomPropertyNames.BackgroundToastWarn}: ${toastWarnBackgroundColor};
  ${CustomPropertyNames.BackgroundTranscriptOverlayButton}: ${transcriptOverlayButtonBackground};
  ${CustomPropertyNames.BackgroundTranscriptOverlayButtonDisabled}: ${orUnset(transcriptOverlayButtonBackgroundOnDisabled)};
  ${CustomPropertyNames.BackgroundTranscriptOverlayButtonFocus}: ${orUnset(transcriptOverlayButtonBackgroundOnFocus)};
  ${CustomPropertyNames.BackgroundTranscriptOverlayButtonHover}: ${orUnset(transcriptOverlayButtonBackgroundOnHover)};
  ${CustomPropertyNames.BackgroundTranscriptTerminator}: ${transcriptTerminatorBackgroundColor};
  ${CustomPropertyNames.BorderAnimationColor1}: ${borderAnimationColor1};
  ${CustomPropertyNames.BorderAnimationColor2}: ${borderAnimationColor2};
  ${CustomPropertyNames.BorderAnimationColor3}: ${borderAnimationColor3};
  ${CustomPropertyNames.BorderBottomSendBox}: ${toLength(sendBoxBorderBottom)};
  ${CustomPropertyNames.BorderColorBubble}: ${bubbleBorderColor};
  ${CustomPropertyNames.BorderColorBubbleUser}: ${bubbleFromUserBorderColor};
  ${CustomPropertyNames.BorderColorSendBoxButtonKeyboardFocusIndicator}: ${orUnset(sendBoxButtonKeyboardFocusIndicatorBorderColor)};
  ${CustomPropertyNames.BorderColorSuggestedAction}: ${suggestedActionBorderColor || accent};
  ${CustomPropertyNames.BorderColorSuggestedActionActive}: ${orUnset(suggestedActionBorderColorOnActive)};
  ${CustomPropertyNames.BorderColorSuggestedActionDisabled}: ${orUnset(suggestedActionBorderColorOnDisabled)};
  ${CustomPropertyNames.BorderColorSuggestedActionFocus}: ${orUnset(suggestedActionBorderColorOnFocus)};
  ${CustomPropertyNames.BorderColorSuggestedActionHover}: ${orUnset(suggestedActionBorderColorOnHover)};
  ${CustomPropertyNames.BorderColorSuggestedActionKeyboardFocusIndicator}: ${orUnset(suggestedActionKeyboardFocusIndicatorBorderColor)};
  ${CustomPropertyNames.BorderColorToastSeparator}: ${toastSeparatorColor};
  ${CustomPropertyNames.BorderLeftSendBox}: ${toLength(sendBoxBorderLeft)};
  ${CustomPropertyNames.BorderRadiusAvatar}: ${toLength(avatarBorderRadius)};
  ${CustomPropertyNames.BorderRadiusBubble}: ${bubbleBorderRadius}px;
  ${CustomPropertyNames.BorderRadiusBubbleUser}: ${bubbleFromUserBorderRadius}px;
  ${CustomPropertyNames.BorderRadiusSendBoxButtonKeyboardFocusIndicator}: ${toLength(sendBoxButtonKeyboardFocusIndicatorBorderRadius)};
  ${CustomPropertyNames.BorderRadiusSendBoxButtonShade}: ${toLength(sendBoxButtonShadeBorderRadius)};
  ${CustomPropertyNames.BorderRadiusSuggestedAction}: ${toLength(suggestedActionBorderRadius)};
  ${CustomPropertyNames.BorderRadiusSuggestedActionKeyboardFocusIndicator}: ${toLength(suggestedActionKeyboardFocusIndicatorBorderRadius)};
  ${CustomPropertyNames.BorderRadiusTranscriptTerminator}: ${transcriptTerminatorBorderRadius}px;
  ${CustomPropertyNames.BorderRightSendBox}: ${toLength(sendBoxBorderRight)};
  ${CustomPropertyNames.BorderStyleBubble}: ${bubbleBorderStyle};
  ${CustomPropertyNames.BorderStyleBubbleUser}: ${bubbleFromUserBorderStyle};
  ${CustomPropertyNames.BorderStyleSendBoxButtonKeyboardFocusIndicator}: ${orUnset(sendBoxButtonKeyboardFocusIndicatorBorderStyle)};
  ${CustomPropertyNames.BorderStyleSuggestedAction}: ${orUnset(suggestedActionBorderStyle)};
  ${CustomPropertyNames.BorderStyleSuggestedActionActive}: ${orUnset(suggestedActionBorderStyleOnActive)};
  ${CustomPropertyNames.BorderStyleSuggestedActionDisabled}: ${orUnset(suggestedActionBorderStyleOnDisabled)};
  ${CustomPropertyNames.BorderStyleSuggestedActionFocus}: ${orUnset(suggestedActionBorderStyleOnFocus)};
  ${CustomPropertyNames.BorderStyleSuggestedActionHover}: ${orUnset(suggestedActionBorderStyleOnHover)};
  ${CustomPropertyNames.BorderStyleSuggestedActionKeyboardFocusIndicator}: ${orUnset(suggestedActionKeyboardFocusIndicatorBorderStyle)};
  ${CustomPropertyNames.BorderStyleSuggestedActionsVisualKeyboardIndicator}: ${orUnset(suggestedActionsVisualKeyboardIndicatorStyle)};
  ${CustomPropertyNames.BorderStyleTranscriptActivityVisualKeyboardIndicator}: ${transcriptActivityVisualKeyboardIndicatorStyle};
  ${CustomPropertyNames.BorderStyleTranscriptVisualKeyboardIndicator}: ${transcriptVisualKeyboardIndicatorStyle};
  ${CustomPropertyNames.BorderTopSendBox}: ${toLength(sendBoxBorderTop)};
  ${CustomPropertyNames.BorderWidthBubble}: ${bubbleBorderWidth}px;
  ${CustomPropertyNames.BorderWidthBubbleUser}: ${bubbleFromUserBorderWidth}px;
  ${CustomPropertyNames.BorderWidthSendBoxButtonKeyboardFocusIndicator}: ${toLength(sendBoxButtonKeyboardFocusIndicatorBorderWidth)};
  ${CustomPropertyNames.BorderWidthSuggestedAction}: ${toLength(suggestedActionBorderWidth)};
  ${CustomPropertyNames.BorderWidthSuggestedActionActive}: ${toLength(suggestedActionBorderWidthOnActive)};
  ${CustomPropertyNames.BorderWidthSuggestedActionDisabled}: ${toLength(suggestedActionBorderWidthOnDisabled)};
  ${CustomPropertyNames.BorderWidthSuggestedActionFocus}: ${toLength(suggestedActionBorderWidthOnFocus)};
  ${CustomPropertyNames.BorderWidthSuggestedActionHover}: ${toLength(suggestedActionBorderWidthOnHover)};
  ${CustomPropertyNames.BorderWidthSuggestedActionKeyboardFocusIndicator}: ${toLength(suggestedActionKeyboardFocusIndicatorBorderWidth)};
  ${CustomPropertyNames.BorderWidthSuggestedActionsVisualKeyboardIndicator}: ${toLength(suggestedActionsVisualKeyboardIndicatorWidth)};
  ${CustomPropertyNames.BorderWidthTranscriptActivityVisualKeyboardIndicator}: ${transcriptActivityVisualKeyboardIndicatorWidth}px;
  ${CustomPropertyNames.BorderWidthTranscriptVisualKeyboardIndicator}: ${transcriptVisualKeyboardIndicatorWidth}px;
  ${CustomPropertyNames.ColorAccent}: ${accent};
  ${CustomPropertyNames.ColorBubble}: ${bubbleTextColor};
  ${CustomPropertyNames.ColorBubbleUser}: ${bubbleFromUserTextColor};
  ${CustomPropertyNames.ColorConnectivityFailed}: ${failedConnectivity};
  ${CustomPropertyNames.ColorConnectivitySlow}: ${slowConnectivity};
  ${CustomPropertyNames.ColorMicrophoneButtonDictating}: ${orUnset(microphoneButtonColorOnDictate)};
  ${CustomPropertyNames.ColorNotificationText}: ${notificationText};
  ${CustomPropertyNames.ColorSendBox}: ${sendBoxTextColor};
  ${CustomPropertyNames.ColorSendBoxButton}: ${sendBoxButtonColor || subtle};
  ${CustomPropertyNames.ColorSendBoxButtonActive}: ${orUnset(sendBoxButtonColorOnActive)};
  ${CustomPropertyNames.ColorSendBoxButtonDisabled}: ${orUnset(sendBoxButtonColorOnDisabled)};
  ${CustomPropertyNames.ColorSendBoxButtonFocus}: ${orUnset(sendBoxButtonColorOnFocus)};
  ${CustomPropertyNames.ColorSendBoxButtonHover}: ${orUnset(sendBoxButtonColorOnHover)};
  ${CustomPropertyNames.ColorSendBoxDisabled}: ${sendBoxDisabledTextColor || subtle};
  ${CustomPropertyNames.ColorSendBoxPlaceholder}: ${sendBoxPlaceholderColor || subtle};
  ${CustomPropertyNames.ColorSubtle}: ${subtle};
  ${CustomPropertyNames.ColorSuggestedAction}: ${suggestedActionTextColor || accent};
  ${CustomPropertyNames.ColorSuggestedActionActive}: ${orUnset(suggestedActionTextColorOnActive)};
  ${CustomPropertyNames.ColorSuggestedActionDisabled}: ${suggestedActionTextColorOnDisabled || subtle};
  ${CustomPropertyNames.ColorSuggestedActionFocus}: ${orUnset(suggestedActionTextColorOnFocus)};
  ${CustomPropertyNames.ColorSuggestedActionHover}: ${orUnset(suggestedActionTextColorOnHover)};
  ${CustomPropertyNames.ColorSuggestedActionsVisualKeyboardIndicator}: ${orUnset(suggestedActionsVisualKeyboardIndicatorColor)};
  ${CustomPropertyNames.ColorTimestamp}: ${timestampColor || subtle};
  ${CustomPropertyNames.ColorToastError}: ${toastErrorColor};
  ${CustomPropertyNames.ColorToastInfo}: ${toastInfoColor};
  ${CustomPropertyNames.ColorToastSuccess}: ${toastSuccessColor};
  ${CustomPropertyNames.ColorToastWarn}: ${toastWarnColor};
  ${CustomPropertyNames.ColorTranscriptActivityVisualKeyboardIndicator}: ${transcriptActivityVisualKeyboardIndicatorColor};
  ${CustomPropertyNames.ColorTranscriptOverlayButton}: ${transcriptOverlayButtonColor};
  ${CustomPropertyNames.ColorTranscriptOverlayButtonDisabled}: ${orUnset(transcriptOverlayButtonColorOnDisabled)};
  ${CustomPropertyNames.ColorTranscriptOverlayButtonFocus}: ${orUnset(transcriptOverlayButtonColorOnFocus)};
  ${CustomPropertyNames.ColorTranscriptOverlayButtonHover}: ${orUnset(transcriptOverlayButtonColorOnHover)};
  ${CustomPropertyNames.ColorTranscriptTerminator}: ${transcriptTerminatorColor};
  ${CustomPropertyNames.ColorTranscriptVisualKeyboardIndicator}: ${transcriptVisualKeyboardIndicatorColor};
  ${CustomPropertyNames.CursorSuggestedActionsCarouselFlipper}: ${typeof suggestedActionsCarouselFlipperCursor === 'undefined' ? 'pointer' : orUnset(suggestedActionsCarouselFlipperCursor)};
  ${CustomPropertyNames.FontMonospace}: ${monospaceFont};
  ${CustomPropertyNames.FontPrimary}: ${primaryFont};
  ${CustomPropertyNames.FontSizeConnectivity}: ${toLength(connectivityTextSize)};
  ${CustomPropertyNames.FontSizeScrollToEndButton}: ${toLength(scrollToEndButtonFontSize)};
  ${CustomPropertyNames.FontSizeSmall}: ${fontSizeSmall};
  ${CustomPropertyNames.FontSizeToast}: ${toLength(toastFontSize)};
  ${CustomPropertyNames.FontSizeTranscriptTerminator}: ${transcriptTerminatorFontSize}px;
  ${CustomPropertyNames.HeightRoot}: ${toLength(rootHeight)};
  ${CustomPropertyNames.HeightSpinnerAnimation}: ${toLength(spinnerAnimationHeight)};
  ${CustomPropertyNames.HeightSuggestedAction}: ${toLength(suggestedActionHeight)};
  ${CustomPropertyNames.HeightSuggestedActionImage}: ${toLength(suggestedActionImageHeight)};
  ${CustomPropertyNames.HeightToaster}: ${toLength(toasterHeight)};
  ${CustomPropertyNames.HeightTypingAnimation}: ${toLength(typingAnimationHeight)};
  ${CustomPropertyNames.HeightVideo}: ${toLength(videoHeight)};
  ${CustomPropertyNames.IconURLExternalLink}: ${markdownExternalLinkIconImage};
  ${CustomPropertyNames.InsetSendBoxButtonKeyboardFocusIndicator}: ${toLength(sendBoxButtonKeyboardFocusIndicatorInset)};
  ${CustomPropertyNames.InsetSendBoxButtonShade}: ${toLength(sendBoxButtonShadeInset)};
  ${CustomPropertyNames.InsetSuggestedActionKeyboardFocusIndicator}: ${toLength(suggestedActionKeyboardFocusIndicatorInset)};
  ${CustomPropertyNames.MarginBlockConnectivity}: ${toLength(connectivityMarginTopBottom)};
  ${CustomPropertyNames.MarginInlineConnectivity}: ${toLength(connectivityMarginLeftRight)};
  ${CustomPropertyNames.MarginSpinnerAnimation}: ${toLength(spinnerAnimationPadding)};
  ${CustomPropertyNames.MaxHeightImageBubble}: ${bubbleImageMaxHeight}px;
  ${CustomPropertyNames.MaxHeightSendBox}: ${toLength(sendBoxMaxHeight)};
  ${CustomPropertyNames.MaxHeightSendBoxAttachmentBar}: ${sendBoxAttachmentBarMaxHeight}px;
  ${CustomPropertyNames.MaxHeightSuggestedActionsFlow}: ${toLength(suggestedActionsFlowMaxHeight)};
  ${CustomPropertyNames.MaxHeightSuggestedActionsStacked}: ${toLength(suggestedActionsStackedHeight || undefined)};
  ${CustomPropertyNames.MaxHeightSuggestedActionsStackedLayoutButton}: ${toLength(suggestedActionsStackedLayoutButtonMaxHeight || undefined)};
  ${CustomPropertyNames.MaxHeightToaster}: ${toLength(toasterMaxHeight)};
  ${CustomPropertyNames.MaxHeightToasterSingular}: ${toLength(toasterSingularMaxHeight)};
  ${CustomPropertyNames.MaxWidthAttachmentBubble}: ${bubbleAttachmentMaxWidth}px;
  ${CustomPropertyNames.MinWidthAttachmentBubble}: ${bubbleAttachmentMinWidth}px;
  ${CustomPropertyNames.MaxWidthMessageBubble}: ${bubbleMessageMaxWidth}px;
  ${CustomPropertyNames.MinWidthMessageBubble}: ${bubbleMessageMinWidth}px;
  ${CustomPropertyNames.MinHeightBubble}: ${bubbleMinHeight}px;
  ${CustomPropertyNames.MinHeightImageBubble}: ${bubbleImageMinHeight}px;
  ${CustomPropertyNames.MinHeightSendBox}: ${toLength(sendBoxHeight)};
  ${CustomPropertyNames.MinHeightSuggestedActionsStackedLayoutButton}: ${toMinLength(suggestedActionsStackedLayoutButtonMaxHeight, suggestedActionHeight)};
  ${CustomPropertyNames.OverflowYSuggestedActionsStacked}: ${orUnset(suggestedActionsStackedOverflow)};
  ${CustomPropertyNames.PaddingBlockToastText}: ${toLength(toastTextPadding)};
  ${CustomPropertyNames.PaddingConnectivityIcon}: ${toLength(connectivityIconPadding)};
  ${CustomPropertyNames.PaddingRegular}: ${paddingRegular}px;
  ${CustomPropertyNames.PaddingWide}: ${toLength(paddingWide)};
  ${CustomPropertyNames.SizeAvatar}: ${avatarSize}px;
  ${CustomPropertyNames.SizeBubbleNub}: ${bubbleNubSize === undefined ? 'unset' : `${bubbleNubSize}px`};
  ${CustomPropertyNames.SizeBubbleNubUser}: ${bubbleFromUserNubSize === undefined ? 'unset' : `${bubbleFromUserNubSize}px`};
  ${CustomPropertyNames.SizeSuggestedActionsCarouselFlipper}: ${toLength(suggestedActionsCarouselFlipperSize)};
  ${CustomPropertyNames.SpaceBubbleNub}: ${bubbleNubOffset}px;
  ${CustomPropertyNames.SpaceBubbleNubUser}: ${bubbleFromUserNubOffset}px;
  ${CustomPropertyNames.TransitionDuration}: ${transitionDuration};
  ${CustomPropertyNames.TransitionEasing}: ${transitionEasing};
  ${CustomPropertyNames.WidthRoot}: ${toLength(rootWidth)};
  ${CustomPropertyNames.WidthSpinnerAnimation}: ${toLength(spinnerAnimationWidth)};
  ${CustomPropertyNames.WidthSuggestedActionsCarouselFlipperBox}: ${toLength(suggestedActionsCarouselFlipperBoxWidth)};
  ${CustomPropertyNames.WidthToastIcon}: ${toLength(toastIconWidth)};
  ${CustomPropertyNames.WidthTypingAnimation}: ${toLength(typingAnimationWidth)};
  ${CustomPropertyNames.WordBreakMessageActivity}: ${messageActivityWordBreak};
  ${CustomPropertyNames.ZIndexRoot}: ${rootZIndex ?? 'unset'}; /* Not orUnset(): 0 stays 0. */
  /* From bundle */
  ${bundleStyleProps}
}
`;
    const [style] = makeCreateStyles(contents)(`component/CustomPropertiesContainer-${uniqueId()}`);

    return [Object.freeze([style]), Object.freeze([`${webchatCustomPropertiesClass} ${randomClass}`] as const)];
  }, [randomClass, styleOptions]);

  return (
    <div className={classNames(className, classNameState[0])} ref={ref}>
      <InjectStyleElements at={styleOptions.stylesRoot} nonce={nonce} styleElements={styleElements} />
      {children}
    </div>
  );
}

CustomPropertiesContainer.displayName = 'CustomPropertiesContainer';

export default memo(forwardRef<HTMLDivElement, CustomPropertiesContainerProps>(CustomPropertiesContainer));
