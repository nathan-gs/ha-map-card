import globals from "globals";
import pluginJs from "@eslint/js";
import jsdoc from 'eslint-plugin-jsdoc';


export default [
  {languageOptions: { globals: globals.browser }},
  pluginJs.configs.recommended,
  jsdoc.configs['flat/recommended'],
  {
    plugins: {
      jsdoc,
    },
    rules: {
      'jsdoc/require-returns-description': 0,
      'jsdoc/require-param-description': 0,
      'no-unused-expressions': 2,
      'no-var': 2,
      'prefer-const': 2,
      'array-callback-return': 2
    }
  },
  {
    // The browser tests and their config run in Node.
    files: ['e2e/**/*.mjs', 'playwright.config.mjs'],
    languageOptions: { globals: globals.node }
  },
  {
    files: ['**/*.test.js', 'e2e/**/*.spec.mjs'],
    rules: {
      // Helpers inside tests don't need doc comments.
      'jsdoc/require-jsdoc': 0,
      // Jest reads `@jest-environment` from a file's leading docblock.
      'jsdoc/check-tag-names': [1, { definedTags: ['jest-environment'] }]
    }
  }
];
