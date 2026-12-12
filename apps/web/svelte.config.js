import { env } from 'node:process';

import adapter from '@sveltejs/adapter-static';

export default {
  kit: {
    adapter: adapter(),
    paths: { base: env.PAGES_BASE_PATH ?? '' },
    version: { name: env.GITHUB_SHA },
  },
};
