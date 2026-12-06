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
  // GramJS-এর Node-only অংশ (TCP/net socket, localStorage) — রানটাইমে ব্যবহৃত হয় না,
  // কিন্তু static import থাকে; তাই খালি স্টাব দিলাম।
  // fs আলাদা শিম — বড় ফাইল টুকরো টুকরো পড়তে Expo FileSystem ব্যবহার করে।
  fs: require.resolve('./shims/fs.js'),
  net: require.resolve('./shims/empty.js'),
  tls: require.resolve('./shims/empty.js'),
  http: require.resolve('./shims/empty.js'),
  https: require.resolve('./shims/empty.js'),
  dns: require.resolve('./shims/empty.js'),
  child_process: require.resolve('./shims/empty.js'),
  worker_threads: require.resolve('./shims/empty.js'),
};

module.exports = config;