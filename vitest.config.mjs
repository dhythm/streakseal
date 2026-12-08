import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    env: { STREAKSEAL_DATA_DIR: 'memory://' },
    fileParallelism: false,
    hookTimeout: 60000,
    testTimeout: 60000,
  },
});
