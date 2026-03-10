const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

// Fix for Firebase 9+ resolution issues
config.resolver.resolverMainFields = ['browser', 'main', 'module'];

module.exports = config;
