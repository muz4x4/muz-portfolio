import reactHooks from 'eslint-plugin-react-hooks';
import tseslint from 'typescript-eslint';

/**
 * Which folders each folder may import from (CLAUDE.md, section 8).
 * Anything not listed is an error, so a screen can never reach a price provider directly.
 */
const LAYERS = {
  domain: [],
  providers: ['domain'],
  imports: ['domain'],
  storage: ['domain'],
  backup: ['domain', 'storage'],
  services: ['domain', 'imports', 'providers', 'storage', 'backup'],
  ui: [],
  features: ['services', 'domain', 'ui'],
};

const layerRules = Object.entries(LAYERS).map(([layer, allowed]) => ({
  files: [`src/${layer}/**/*.{ts,tsx}`],
  rules: {
    'no-restricted-imports': [
      'error',
      {
        patterns: Object.keys(LAYERS)
          .filter((other) => other !== layer && !allowed.includes(other))
          .map((other) => ({
            group: [`**/${other}/**`],
            message: `src/${layer} may not import from src/${other}. See CLAUDE.md, section 8.`,
          })),
      },
    ],
  },
}));

export default tseslint.config(
  { ignores: ['dist', 'node_modules', 'tests/api-test.html'] },
  ...tseslint.configs.strict,
  {
    files: ['src/**/*.{ts,tsx}'],
    plugins: { 'react-hooks': reactHooks },
    rules: {
      ...reactHooks.configs.recommended.rules,
      'no-console': 'error',
      '@typescript-eslint/no-non-null-assertion': 'error',
      '@typescript-eslint/no-unused-vars': ['error', { varsIgnorePattern: '^_', argsIgnorePattern: '^_' }],
    },
  },
  ...layerRules,
);
