// The preview is installed alongside the development client and has its own data.
module.exports = ({ config }) => {
  if (process.env.OTOFY_VARIANT !== 'preview') return config;
  return {
    ...config,
    name: 'Otofy Preview',
    scheme: 'otofy-preview',
    android: { ...config.android, package: 'com.otofy.mobile.preview' },
    plugins: config.plugins.filter(plugin => plugin !== 'expo-dev-client'),
  };
};
