import { defineConfig } from 'vitest/config';

// The unit tests (tests/*.test.ts): run with `npm test`, and on every pull request (.github/workflows/tests.yml).
// '@/…' is the project's root, as in tsconfig.json.
export default defineConfig({
  resolve: { alias: { '@': new URL('./', import.meta.url).pathname } },
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
  },
});
