const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

// GramJS (telegram) ব্রাউজারে চালাতে node-core polyfill
config.resolver.extraNodeModules = {
  crypto: require.resolve('crypto-browserify'),
  stream: require.resolve('stream-browserify'),
  buffer: require.resolve('buffer/'),
  process: require.resolve('process/browser'),
  util: require.resolve('util/'),
  assert: require.resolve('assert/'),
  events: require.resolve('events/'),
  path: require.resolve('path-browserify'),
  os: require.resolve('os-browserify/browser'),
  constants: require.resolve('constants-browserify'),
  zlib: require.resolve('browserify-zlib'),
};

module.exports = config;