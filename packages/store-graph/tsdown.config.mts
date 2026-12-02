import { defineConfig } from 'tsdown';

import { createDualFormatConfigs } from '../../tsdown.base.config.mts';

export default defineConfig(
  createDualFormatConfigs({
    'botframework-webchat-store-graph': './src/index.ts',
    'botframework-webchat-store-graph-valibot': './src/valibot.ts'
  })
);
