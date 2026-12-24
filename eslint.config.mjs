// Lint (npm run lint, and the Tests workflow): Next.js's recommended rules
import { defineConfig, globalIgnores } from 'eslint/config';
import nextVitals from 'eslint-config-next/core-web-vitals';

export default defineConfig([
  ...nextVitals,
  {
    // Advice for the React Compiler, which this site doesn't use: shown as warnings, not failures
    rules: {
      'react-hooks/set-state-in-effect': 'warn',
      'react-hooks/refs': 'warn',
      'react-hooks/purity': 'warn',
      'react-hooks/immutability': 'warn',
      'react-hooks/preserve-manual-memoization': 'warn',
    },
  },
  {
    // The lesson's parts share refs through `now` (components/lesson/useLesson.ts): setting one is what they're for
    files: ['components/lesson/**'],
    rules: { 'react-hooks/immutability': 'off' },
  },
  globalIgnores(['.next/**', 'out/**', 'build/**', 'next-env.d.ts', 'public/**', 'node_modules/**']),
]);
