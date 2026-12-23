const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  {
    // Supabase functions run on Deno, not in the app, so the app's rules do not fit them.
    ignores: ['dist/*', 'supabase/functions/*'],
  },
]);
