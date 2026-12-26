const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  {
    // Supabase functions run on Deno, and pipeline scripts and the website's build on Node, not in
    // the app, so the app's rules do not fit them.
    ignores: ['dist/*', 'pipeline/*', 'site/*', 'supabase/functions/*'],
  },
]);
