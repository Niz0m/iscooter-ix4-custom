// Lint : erreurs réelles seulement (variable inconnue, import inutile, code mort), pas de règles de style.
import js from '@eslint/js';
import globals from 'globals';

export default [
  { ignores: ['node_modules/', '_site/', 'captures/', 'outils/', 'playwright-report/', 'test-results/', '.lighthouseci/'] },
  js.configs.recommended,
  {
    files: ['app/**/*.js'],
    languageOptions: { ecmaVersion: 2024, sourceType: 'module', globals: { ...globals.browser } },
    rules: { 'no-unused-vars': ['error', { args: 'none', caughtErrors: 'none' }], 'no-empty': ['error', { allowEmptyCatch: true }] },
  },
  { files: ['app/sw.js'], languageOptions: { sourceType: 'script', globals: { ...globals.serviceworker } } },
  { files: ['tests/**/*.mjs', 'e2e/**/*.mjs', 'eslint.config.js', 'playwright.config.js'], languageOptions: { ecmaVersion: 2024, sourceType: 'module', globals: { ...globals.node } } },
  { files: ['e2e/**/*.mjs'], languageOptions: { globals: { ...globals.browser } } }, // code passé à page.evaluate : tourne dans la page
];
