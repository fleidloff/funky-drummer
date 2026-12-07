import nextVitals from 'eslint-config-next/core-web-vitals';
import nextTs from 'eslint-config-next/typescript';

const config = [
  ...nextVitals,
  ...nextTs,
  { ignores: ['.next/**', 'out/**', 'next-env.d.ts', 'docs/**'] },
  {
    files: ['src/engine/**', 'src/state.ts'],
    rules: {
      'no-restricted-imports': ['error', { patterns: ['**/audio/**', 'react', 'next', 'next/*'] }],
    },
  },
  {
    files: ['src/engine/**'],
    rules: {
      'no-restricted-globals': ['error', 'window', 'document', 'navigator', 'localStorage', 'AudioContext', 'location', 'history'],
    },
  },
];

export default config;
