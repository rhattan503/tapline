import { defineConfig } from 'vitest/config';

// Needs the Firebase emulators: run with `npm run test:rules`, never plain `vitest`.
export default defineConfig({
  test: { include: ['tests/rules/**/*.test.ts'], fileParallelism: false, testTimeout: 20000, hookTimeout: 30000 },
});
