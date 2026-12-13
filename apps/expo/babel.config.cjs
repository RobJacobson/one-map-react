module.exports = (api) => {
  api.cache(true);
  return {
    presets: ["babel-preset-expo"],
    // oxlint-disable-next-line typescript/no-require-imports -- Babel loads the plugin from this CommonJS configuration.
    plugins: [require("../../scripts/inline-fixture-base.cjs")],
  };
};
