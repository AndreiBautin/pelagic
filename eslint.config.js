import js from '@eslint/js';
import ts from 'typescript-eslint';
import globals from 'globals';
const restrictions = [
  {
    selector: "CallExpression[callee.object.name='console']",
    message: 'Use the structured logger for level-filtered scalar events.',
  },
  {
    selector:
      "CallExpression[callee.object.name='Math'][callee.property.name='random']",
    message: 'Inject seeded randomness.',
  },
  {
    selector: "NewExpression[callee.name='Date']",
    message: 'Inject elapsed time from the runtime.',
  },
  {
    selector:
      "CallExpression[callee.object.name=/^(Date|performance)$/][callee.property.name='now']",
    message: 'Only runtime may read a clock.',
  },
  {
    selector: "MetaProperty[meta.name='import'][property.name='meta']",
    message: 'Read environment only in config.',
  },
  {
    selector: "MemberExpression[object.name='process'][property.name='env']",
    message: 'Read environment only in config.',
  },
  {
    selector: 'Identifier[name=/^(localStorage|sessionStorage|indexedDB)$/]',
    message:
      'This experience has no persistence; add a dedicated adapter if needed.',
  },
];
export default ts.config(
  { ignores: ['dist/**', 'node_modules/**', 'coverage/**', 'artifacts/**'] },
  js.configs.recommended,
  ...ts.configs.recommended,
  {
    files: ['src/**/*.ts'],
    languageOptions: { globals: globals.browser },
    rules: { 'no-restricted-syntax': ['error', ...restrictions] },
  },
  {
    files: ['src/simulation/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: [
                'three',
                'three/*',
                '**/render/**',
                '**/ui/**',
                '**/platform/**',
              ],
              message:
                'Simulation must run independently of browser and renderer.',
            },
          ],
        },
      ],
      'no-restricted-globals': [
        'error',
        ...['window', 'document', 'navigator', 'fetch'].map((name) => ({
          name,
          message: 'Browser APIs belong outside simulation.',
        })),
      ],
    },
  },
  {
    files: ['src/render/**/*.ts', 'src/platform/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['**/ui/**'],
              message: 'Renderer and platform must not depend on controls.',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['src/platform/persistence.ts'],
    rules: {
      'no-restricted-syntax': [
        'error',
        ...restrictions.filter(
          (rule) => !rule.selector.includes('localStorage'),
        ),
      ],
    },
  },
  ...[
    ['logger', "callee.object.name='console'"],
    ['runtime', 'callee.object.name=/^(Date|performance)$/'],
    ['config', 'MetaProperty'],
  ].map(([file, allowed]) => ({
    files: [`src/platform/${file}.ts`],
    rules: {
      'no-restricted-syntax': [
        'error',
        ...restrictions.filter((rule) => !rule.selector.includes(allowed)),
      ],
    },
  })),
  {
    files: ['tests/**/*.ts', 'scripts/**/*.mjs', 'eslint.config.js'],
    languageOptions: { globals: { ...globals.node, ...globals.browser } },
  },
);
