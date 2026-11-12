// Expo SDK 57 auto-detects pnpm/yarn workspaces. If the listener app's
// metro.config.js differs, copy it here instead (send it and I will align).
const { getDefaultConfig } = require("expo/metro-config");
module.exports = getDefaultConfig(__dirname);
