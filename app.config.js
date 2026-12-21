const { withAppBuildGradle } = require('expo/config-plugins');

module.exports = ({ config }) => {
  const variant = process.env.OTOFY_VARIANT;
  if (variant !== 'preview' && variant !== 'beta') return config;
  const beta = variant === 'beta';
  return {
    ...config,
    name: beta ? 'Otofy Beta' : 'Otofy',
    version: beta ? '0.2.0-beta.3' : config.version,
    scheme: 'otofy-' + variant,
    android: {
      ...config.android,
      package: 'com.otofy.mobile.' + variant,
      allowBackup: false,
      blockedPermissions: ['SYSTEM_ALERT_WINDOW', 'READ_EXTERNAL_STORAGE', 'WRITE_EXTERNAL_STORAGE']
        .map(permission => 'android.permission.' + permission),
    },
    plugins: [...config.plugins.filter(plugin => plugin !== 'expo-dev-client'), unsignedBeta],
  };
};

// Never let Expo's default debug key sign the beta release.
function unsignedBeta(config) {
  return withAppBuildGradle(config, mod => {
    const marker = '// Otofy beta signing';
    if (!mod.modResults.contents.includes(marker)) {
      mod.modResults.contents += `
${marker}
if (android.defaultConfig.applicationId == "com.otofy.mobile.beta") {
    android.buildTypes.release.signingConfig = null
}
`;
    }
    return mod;
  });
}
