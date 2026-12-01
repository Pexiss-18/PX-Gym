// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require("eslint/config");
const expoConfig = require("eslint-config-expo/flat");

module.exports = defineConfig([
  expoConfig,
  { ignores: ["dist/*", "coverage/*", ".expo/*", "expo-env.d.ts"] },
  {
    // Configuração em CommonJS (Node).
    files: ["*.config.{js,ts}", "scripts/*.mjs"],
    rules: { "@typescript-eslint/no-require-imports": "off" },
    languageOptions: { globals: { __dirname: "readonly", require: "readonly", module: "writable", process: "readonly", console: "readonly" } },
  },
  {
    // @px/core/testing só existe pro Jest (moduleNameMapper) e pro tsconfig.test.json.
    files: ["**/__tests__/**"],
    rules: {
      "import/no-unresolved": "off",
      "@typescript-eslint/no-require-imports": "off",
      "react-hooks/set-state-in-effect": "off",
    },
  },
]);
