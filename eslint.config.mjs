import js from '@eslint/js';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  {
    ignores: [
      '**/dist/**',
      '**/node_modules/**',
      '**/coverage/**',
      '**/test-results/**',
      '**/playwright-report/**',
      'referencias/**',
      'data/**',
      'eslint.config.mjs',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
    },
  },
  {
    files: ['packages/engine/src/**/*.ts'],
    rules: {
      'no-console': 'error',
      'no-restricted-imports': [
        'error',
        {
          paths: [
            { name: '@misterfc/world', message: 'packages/engine não pode importar @misterfc/world.' },
            { name: '@misterfc/client', message: 'packages/engine não pode importar @misterfc/client.' },
            { name: 'react', message: 'packages/engine não pode depender de React.' },
            { name: 'react-dom', message: 'packages/engine não pode depender de ReactDOM.' },
            { name: 'fs', message: 'packages/engine é puro e não pode acessar fs.' },
            { name: 'node:fs', message: 'packages/engine é puro e não pode acessar node:fs.' },
            { name: 'fs/promises', message: 'packages/engine é puro e não pode acessar fs/promises.' },
            { name: 'node:fs/promises', message: 'packages/engine é puro e não pode acessar node:fs/promises.' },
            { name: 'path', message: 'packages/engine é puro e não pode acessar path.' },
            { name: 'node:path', message: 'packages/engine é puro e não pode acessar node:path.' },
          ],
          patterns: ['**/world/**', '**/client/**'],
        },
      ],
      'no-restricted-properties': [
        'error',
        {
          object: 'Math',
          property: 'random',
          message: 'Use SeededRng injetado em vez de Math.random() em packages/engine.',
        },
      ],
    },
  },
  {
    files: ['packages/world/src/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [
            { name: '@misterfc/client', message: 'packages/world não pode importar @misterfc/client.' },
            { name: 'react', message: 'packages/world não pode depender de React.' },
            { name: 'react-dom', message: 'packages/world não pode depender de ReactDOM.' },
          ],
          patterns: ['**/client/**'],
        },
      ],
      'no-restricted-syntax': [
        'error',
        {
          selector:
            "AssignmentExpression[left.type='MemberExpression'][left.property.name='balance'][left.object.type='MemberExpression'][left.object.property.name='finances']",
          message:
            'Apenas postFinanceTransaction em packages/world/src/management/ledger.ts pode alterar finances.balance.',
        },
        {
          selector:
            "UpdateExpression[argument.type='MemberExpression'][argument.property.name='balance'][argument.object.type='MemberExpression'][argument.object.property.name='finances']",
          message:
            'Apenas postFinanceTransaction em packages/world/src/management/ledger.ts pode alterar finances.balance.',
        },
      ],
    },
  },
  {
    files: ['packages/world/src/management/ledger.ts'],
    rules: {
      'no-restricted-syntax': 'off',
    },
  },
  {
    files: ['apps/client/src/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-properties': [
        'error',
        {
          object: 'Math',
          property: 'random',
          message: 'Nenhuma lógica probabilística ou Math.random é permitida em apps/client.',
        },
      ],
      'no-restricted-syntax': [
        'error',
        {
          selector:
            "AssignmentExpression[left.type='MemberExpression'][left.property.name='balance'][left.object.type='MemberExpression'][left.object.property.name='finances']",
          message:
            'Apenas postFinanceTransaction em packages/world/src/management/ledger.ts pode alterar finances.balance.',
        },
        {
          selector:
            "UpdateExpression[argument.type='MemberExpression'][argument.property.name='balance'][argument.object.type='MemberExpression'][argument.object.property.name='finances']",
          message:
            'Apenas postFinanceTransaction em packages/world/src/management/ledger.ts pode alterar finances.balance.',
        },
      ],
    },
  },
);
