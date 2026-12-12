# ![Bot Framework Web Chat](https://raw.githubusercontent.com/microsoft/BotFramework-WebChat/main/media/BotFrameworkWebChat_header.png)

# Bot Framework Web Chat

[![npm version](https://badge.fury.io/js/botframework-webchat.svg)](https://badge.fury.io/js/botframework-webchat)

Web Chat is a customizable, accessible chat UI for the web. Add it to any page with a `<script>` tag, or install it from npm and use it as a React component. It renders the conversation with your bot over [Direct Line](https://learn.microsoft.com/en-us/azure/bot-service/rest-api/bot-framework-rest-direct-line-3-0-authentication?view=azure-bot-service-4.0) (Azure Bot Service), Direct Line Speech, or [any chat adapter](https://github.com/microsoft/BotFramework-WebChat/blob/main/docs/HOSTING.md#step-2-constructing-chat-adapter) you plug in: text, Markdown, cards, attachments, speech, and livestreamed responses.

The [Bot Framework SDK](https://github.com/microsoft/botframework-sdk) was archived on GitHub in December 2025. However, _this_ Web Chat component is _not_ archived, deprecated, or replaced, and there are no plans to deprecate it. Web Chat is actively developed and maintained, and is available on GitHub under the licenses covered in this readme.

[See what is new in Web Chat](https://github.com/microsoft/BotFramework-WebChat/blob/main/CHANGELOG.md).

<hr />

# Why Web Chat

- **Quick to start.** One `<script>` tag, an element and a Direct Line token give you a full chat UI. See [how to use](#how-to-use).
- **Accessible.** Keyboard navigation of the chat history and screen reader support, following WAI-ARIA focus management. See the [accessibility documentation](https://github.com/microsoft/BotFramework-WebChat/blob/main/docs/ACCESSIBILITY.md).
- **Rich content.** [Adaptive Cards](https://adaptivecards.microsoft.com/) up to schema 1.6, hero, thumbnail, receipt, sign-in, audio, video and animation cards, suggested actions, and file upload.
- **Built for AI responses.** [Livestreaming](https://github.com/microsoft/BotFramework-WebChat/blob/main/docs/LIVESTREAMING.md), [citations](https://github.com/microsoft/BotFramework-WebChat/blob/main/docs/CITATION.md), [chain-of-thought](https://github.com/microsoft/BotFramework-WebChat/blob/main/docs/CHAIN_OF_THOUGHTS.md) steps, and Markdown with math and syntax-highlighted code blocks.
- **Speech.** [Direct Line Speech](https://github.com/microsoft/BotFramework-WebChat/blob/main/docs/DIRECT_LINE_SPEECH.md), [Cognitive Services Speech Services](https://github.com/microsoft/BotFramework-WebChat/blob/main/docs/SPEECH.md), or the speech engine of the browser.
- **Your look.** A white-label default theme you can restyle with style options, a Fluent UI theme pack (`botframework-webchat-fluent-theme`), and theme packs of your own.
- **Customizable without forking.** [Middleware](https://github.com/microsoft/BotFramework-WebChat/blob/main/docs/MIDDLEWARE.md) to add, replace or decorate UI, and [React hooks](https://github.com/microsoft/BotFramework-WebChat/blob/main/docs/HOOKS.md) to build your own.
- **Localized.** Built-in UI strings for more than 40 languages, including right-to-left languages. See the [localization documentation](https://github.com/microsoft/BotFramework-WebChat/blob/main/docs/LOCALIZATION.md).
- **Security.** Supports [Content Security Policy](https://github.com/microsoft/BotFramework-WebChat/blob/main/docs/CONTENT_SECURITY_POLICY.md), and sanitizes HTML in Markdown messages.
- **Fits your stack.** Load it with a `<script>` tag, an import map, or from npm as ES modules or CommonJS, with React 16.8.6 or later. See [hosting](https://github.com/microsoft/BotFramework-WebChat/blob/main/docs/HOSTING.md).
- **Your telemetry, your choice.** An opt-in [telemetry system](https://github.com/microsoft/BotFramework-WebChat/blob/main/docs/TELEMETRY.md) for the service of your choice. Microsoft does not collect telemetry from Web Chat.

<hr />

# How to use

First, create a bot using [Azure Bot Service](https://azure.microsoft.com/en-us/products/ai-services/ai-bot-service/) and [connect it to the Web Chat channel](https://learn.microsoft.com/en-us/azure/bot-service/bot-service-channel-connect-webchat?view=azure-bot-service-4.0) to get its secret. Then, on your server, use the secret to [generate a Direct Line token](https://learn.microsoft.com/en-us/azure/bot-service/rest-api/bot-framework-rest-direct-line-3-0-authentication?view=azure-bot-service-4.0) and pass the token to Web Chat.

> Never put the Direct Line secret in your web page: the secret can access all of the bot's conversations and does not expire. A token can only access a single conversation, and it expires.

## Connect a client app to bot

Web Chat provides UI on top of the Direct Line and Direct Line Speech channels. We strongly recommend using the [token API](https://learn.microsoft.com/en-us/azure/bot-service/rest-api/bot-framework-rest-direct-line-3-0-api-reference?view=azure-bot-service-4.0) instead of providing the app with your secret. To learn more about why, see the [authentication documentation](https://learn.microsoft.com/en-us/azure/bot-service/rest-api/bot-framework-rest-direct-line-3-0-authentication?view=azure-bot-service-4.0).

For further reading, please see the following links:

- Using Web Chat with [Azure Bot Services authentication](https://learn.microsoft.com/en-us/azure/bot-service/bot-service-channel-connect-webchat?view=azure-bot-service-4.0)
- [Enhanced Direct Line authentication features](https://learn.microsoft.com/en-us/azure/bot-service/bot-builder-security-enhanced?view=azure-bot-service-4.0)

## Integrate with JavaScript

Add the full bundle from our CDN and render Web Chat into an element of your page:

<!-- prettier-ignore-start -->
```html
<!DOCTYPE html>
<html>
  <head>
    <script
      crossorigin="anonymous"
      src="https://cdn.botframework.com/botframework-webchat/latest/webchat.js"
    ></script>
    <style>
      html,
      body {
        height: 100%;
      }

      body {
        margin: 0;
      }

      #webchat {
        height: 100%;
        width: 100%;
      }
    </style>
  </head>
  <body>
    <div id="webchat" role="main"></div>
    <script>
      window.WebChat.renderWebChat(
        {
          directLine: window.WebChat.createDirectLine({
            token: 'YOUR_DIRECT_LINE_TOKEN'
          }),
          userID: 'YOUR_USER_ID',
          username: 'Web Chat User',
          locale: 'en-US'
        },
        document.getElementById('webchat')
      );
    </script>
  </body>
</html>
```
<!-- prettier-ignore-end -->

> `userID`, `username`, and `locale` are all optional parameters to pass into the `renderWebChat` method. To learn more about Web Chat props, look at the [Web Chat API Reference](https://github.com/microsoft/BotFramework-WebChat/blob/main/docs/API.md) documentation.

> Assigning `userID` as a static value is not recommended since this will cause all users to share state. Please see the [`API userID entry`](https://github.com/microsoft/BotFramework-WebChat/blob/main/docs/API.md#userID) for more information.

![Screenshot of Web Chat](https://raw.githubusercontent.com/microsoft/BotFramework-WebChat/main/media/weatherquery.png.jpg)

See the working sample of the [full Web Chat bundle](https://github.com/microsoft/BotFramework-WebChat/tree/main/samples/01.getting-started/a.full-bundle), which fetches its token from a token server. To load Web Chat as ES modules with an import map instead, see [hosting](https://github.com/microsoft/BotFramework-WebChat/blob/main/docs/HOSTING.md#esm-import-via-script-typeimportmap).

## Integrate with React

For full customizability, install Web Chat from npm and use it as a React component:

```sh
npm install botframework-webchat
```

<!-- prettier-ignore-start -->
```js
import React, { useMemo } from 'react';
import ReactWebChat, { createDirectLine } from 'botframework-webchat';

export default () => {
  const directLine = useMemo(() => createDirectLine({ token: 'YOUR_DIRECT_LINE_TOKEN' }), []);

  return <ReactWebChat directLine={directLine} userID="YOUR_USER_ID" />;
};
```
<!-- prettier-ignore-end -->

See the working sample of [Web Chat rendered via React](https://github.com/microsoft/BotFramework-WebChat/tree/main/samples/01.getting-started/e.host-with-react/). For bundler setup and React versions, see [hosting](https://github.com/microsoft/BotFramework-WebChat/blob/main/docs/HOSTING.md#npm-import-via-npm-install).

Web developers are advised to use [`~` (tilde range)](https://github.com/npm/node-semver?tab=readme-ov-file#tilde-ranges-123-12-1) to select minor versions, which contains new features and/or fixes. Use [`^` (caret range)](https://github.com/npm/node-semver?tab=readme-ov-file#caret-ranges-123-025-004) to select major versions, which may contains breaking changes.

### Experimental support for Redux DevTools

Web Chat internally use Redux for state management. [Redux DevTools](https://github.com/reduxjs/redux-devtools) is enabled in the NPM build as an opt-in feature.

This is for glancing into how Web Chat works. This is not an API explorer and is not an endorsement of using the Redux store to programmatically access the UI. The [hooks API](https://github.com/microsoft/BotFramework-WebChat/blob/main/docs/HOOKS.md) should be used instead.

To use Redux DevTools, use the `createStoreWithDevTools` function for creating a Redux DevTools-enabled store.

<!-- prettier-ignore-start -->
```diff
  import React, { useMemo } from 'react';
- import ReactWebChat, { createDirectLine, createStore } from 'botframework-webchat';
+ import ReactWebChat, { createDirectLine, createStoreWithDevTools } from 'botframework-webchat';

  export default () => {
    const directLine = useMemo(() => createDirectLine({ token: 'YOUR_DIRECT_LINE_TOKEN' }), []);
-   const store = useMemo(() => createStore(), []);
+   const store = useMemo(() => createStoreWithDevTools(), []);

    return <ReactWebChat directLine={directLine} store={store} userID="YOUR_USER_ID" />;
  };
```
<!-- prettier-ignore-end -->

There are some limitations when using the Redux DevTools:

- The Redux store uses side-effects via [`redux-saga`](https://github.com/redux-saga/redux-saga). Time-traveling may break the UI.
- Many UI states are stored in React context and state. They are not exposed in the Redux store.
- Some time-sensitive UIs are based on real-time clock and not affected by time-traveling.
- Dispatching actions are not officially supported. Please use [hooks API](https://github.com/microsoft/BotFramework-WebChat/blob/main/docs/HOOKS.md) instead.
- Actions and reducers may move in and out of Redux store across versions. [Hooks API](https://github.com/microsoft/BotFramework-WebChat/blob/main/docs/HOOKS.md) is the official API for accessing the UI.

# Customizing the Web Chat UI

Web Chat is designed to be customizable without forking the source code. The table below outlines what kind of customizations you can achieve when you are importing Web Chat in different ways. This list is not exhaustive.

|                               | CDN bundle |  React   |
| ----------------------------- | :--------: | :------: |
| Change colors                 |  &#10004;  | &#10004; |
| Change sizes                  |  &#10004;  | &#10004; |
| Update/replace CSS styles     |  &#10004;  | &#10004; |
| Listen to events              |  &#10004;  | &#10004; |
| Interact with hosting webpage |  &#10004;  | &#10004; |
| Custom render activities      |            | &#10004; |
| Custom render attachments     |            | &#10004; |
| Add new UI components         |            | &#10004; |
| Recompose the whole UI        |            | &#10004; |

## Style options

Style options change colors, sizes and behaviors. Unlike manual CSS overrides, they do not break when you update Web Chat:

<!-- prettier-ignore-start -->
```js
window.WebChat.renderWebChat(
  {
    directLine: window.WebChat.createDirectLine({ token: 'YOUR_DIRECT_LINE_TOKEN' }),
    styleOptions: {
      botAvatarInitials: 'BF',
      bubbleBackground: 'rgba(0, 0, 255, .1)',
      bubbleFromUserBackground: 'rgba(0, 255, 0, .1)',
      userAvatarInitials: 'WC'
    }
  },
  document.getElementById('webchat')
);
```
<!-- prettier-ignore-end -->

See the [branding sample](https://github.com/microsoft/BotFramework-WebChat/tree/main/samples/02.branding-styling-and-customization/a.branding-web-chat) and the full list of options in [`StyleOptions.ts`](https://github.com/microsoft/BotFramework-WebChat/blob/main/packages/api/src/StyleOptions.ts).

## Fluent UI theme

Wrap Web Chat with `<FluentThemeProvider>` from the `botframework-webchat-fluent-theme` package to use the Fluent UI look:

<!-- prettier-ignore-start -->
```tsx
import React, { useMemo } from 'react';
import ReactWebChat, { createDirectLine } from 'botframework-webchat';
import { FluentThemeProvider } from 'botframework-webchat-fluent-theme';

export default function MyComponent() {
  const directLine = useMemo(() => createDirectLine({ token: 'YOUR_DIRECT_LINE_TOKEN' }), []);

  return (
    <FluentThemeProvider>
      <ReactWebChat directLine={directLine} />
    </FluentThemeProvider>
  );
}
```
<!-- prettier-ignore-end -->

## Middleware and hooks

- [Middleware](https://github.com/microsoft/BotFramework-WebChat/blob/main/docs/MIDDLEWARE.md) adds, removes, replaces or decorates UI, such as how an activity or an attachment is rendered.
- [Hooks](https://github.com/microsoft/BotFramework-WebChat/blob/main/docs/HOOKS.md) give your own React components access to the Web Chat API, from sending messages to building a whole new UI.

See more about [customizing Web Chat](https://github.com/microsoft/BotFramework-WebChat/blob/main/samples/README.md) to learn more on customization.

## Supported Activity Types on the Web Chat Client

Bot Framework has many activity types, but not all are supported in Web Chat. [View activity types docs](https://github.com/microsoft/BotFramework-WebChat/blob/main/docs/ACTIVITYTYPES.md) to learn more.

# Samples list

[View the complete list of Web Chat samples](https://github.com/microsoft/BotFramework-WebChat/tree/main/samples) for more ideas on customizing Web Chat, or [try the hosted samples](https://microsoft.github.io/BotFramework-WebChat/).

# Further reading

## Documentation

- [API Reference](https://github.com/microsoft/BotFramework-WebChat/blob/main/docs/API.md): props of `<ReactWebChat>` and `renderWebChat()`
- [Hosting](https://github.com/microsoft/BotFramework-WebChat/blob/main/docs/HOSTING.md): import maps, npm, bundlers, chat adapters and rendering
- [Hooks](https://github.com/microsoft/BotFramework-WebChat/blob/main/docs/HOOKS.md) and [Middleware](https://github.com/microsoft/BotFramework-WebChat/blob/main/docs/MIDDLEWARE.md): customize and recompose the UI
- [Accessibility](https://github.com/microsoft/BotFramework-WebChat/blob/main/docs/ACCESSIBILITY.md): focus management, keyboard navigation and screen readers
- [Localization](https://github.com/microsoft/BotFramework-WebChat/blob/main/docs/LOCALIZATION.md): supported languages and how to add or change strings
- [Livestreaming](https://github.com/microsoft/BotFramework-WebChat/blob/main/docs/LIVESTREAMING.md), [Citation](https://github.com/microsoft/BotFramework-WebChat/blob/main/docs/CITATION.md) and [Chain-of-Thoughts](https://github.com/microsoft/BotFramework-WebChat/blob/main/docs/CHAIN_OF_THOUGHTS.md): payloads for AI responses
- [Content Security Policy](https://github.com/microsoft/BotFramework-WebChat/blob/main/docs/CONTENT_SECURITY_POLICY.md): we recommend enabling CSP; directives and nonce setup
- [Notifications](https://github.com/microsoft/BotFramework-WebChat/blob/main/docs/NOTIFICATION.md) and [Telemetry](https://github.com/microsoft/BotFramework-WebChat/blob/main/docs/TELEMETRY.md)
- [Debugging](https://github.com/microsoft/BotFramework-WebChat/blob/main/docs/DEBUGGING.md): break into the debugger on Web Chat elements and activities
- [Welcome messages](https://github.com/microsoft/BotFramework-WebChat/blob/main/docs/WELCOME_MESSAGE.md) and [Capabilities](https://github.com/microsoft/BotFramework-WebChat/blob/main/docs/CAPABILITIES.md)
- [Migrating from Web Chat v3 to v4](https://github.com/microsoft/BotFramework-WebChat/blob/main/docs/MIGRATION.md)

## Version notes

Notable changes of past versions, from 4.19.0 back to 4.5.0 and the migration from v3, are in [`docs/VERSION_NOTES.md`](https://github.com/microsoft/BotFramework-WebChat/blob/main/docs/VERSION_NOTES.md). For every change, see [`CHANGELOG.md`](https://github.com/microsoft/BotFramework-WebChat/blob/main/CHANGELOG.md) and [our achievements](https://github.com/microsoft/BotFramework-WebChat/blob/main/ACHIEVEMENTS.md).

## Browser compatibility

Web Chat supports the latest 2 versions of modern browsers like Chrome, Microsoft Edge, and FireFox.

Starting from 4.16.0, Internet Explorer is no longer supported. 4.15.9 is the last version which supports Internet Explorer 11 in limited fashion.

Despite its name, `webchat-es5.js` is not ES5 and does not run on Internet Explorer 11. It is the full bundle plus polyfills for some newer built-ins, such as `fetch` and `Promise`. It is built for the same JavaScript version as `webchat.js` and supports the same browsers.

## Speech

Web Chat supports a wide-range of speech engines for a natural chat experience with a bot.

### Integrate with Direct Line Speech

Direct Line Speech is the preferred way to add speech functionality in Web Chat. Please refer to the [Direct Line Speech](https://github.com/microsoft/BotFramework-WebChat/blob/main/docs/DIRECT_LINE_SPEECH.md) documentation for details.

### Integrate with Cognitive Services Speech Services

You can use Cognitive Services Speech Services to add speech functionality to Web Chat. Please refer to the [Cognitive Services Speech Services](https://github.com/microsoft/BotFramework-WebChat/blob/main/docs/SPEECH.md) documentation for details.

### Browser-provided engine or other engines

You can also use any speech engines which support [W3C Web Speech API standard](https://wicg.github.io/speech-api/). Some browsers support the [Speech Recognition API](https://caniuse.com/#feat=mdn-api_speechrecognition) and the [Speech Synthesis API](https://caniuse.com/#feat=mdn-api_speechsynthesis). You can mix-and-match different engines - including Cognitive Services Speech Services - to provide best user experience.

## Technical Support Guide

View the [Technical Support Guide](https://github.com/microsoft/BotFramework-WebChat/blob/main/docs/TECHNICAL_SUPPORT_GUIDE.md) to get guidance and help on troubleshooting in the Web Chat repo for more information before filing a new issue.

<hr />

# How to test with Web Chat's latest bits

Development builds of the `main` branch are published to npm under the `main` tag. To install the latest one, run `npm install botframework-webchat@main`.

# Contributing

See our [Contributing page](https://github.com/microsoft/BotFramework-WebChat/tree/main/.github/CONTRIBUTING.md) for details on how to build the project and our repository guidelines for Pull Requests.

See our [CODE OF CONDUCT page](https://github.com/microsoft/BotFramework-WebChat/blob/main/.github/CODE_OF_CONDUCT.md) for details about the Microsoft Code of Conduct.

# Reporting Security Issues

[View the security documentation](https://github.com/microsoft/BotFramework-WebChat/tree/main/docs/SECURITY.md) to learn more about reporting security issues.

# License

Web Chat is licensed under the [MIT License](https://github.com/microsoft/BotFramework-WebChat/blob/main/LICENSE).
