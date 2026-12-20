const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
// Keep the two optional local desktop checkouts out of Metro's module graph.
config.resolver.blockList = [
  ...[config.resolver.blockList].flat().filter(Boolean),
  /[/\\]otofy-pc-version(?:-docs)?[/\\]/,
];
module.exports = config;
