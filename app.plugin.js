const { createRunOncePlugin } = require('@expo/config-plugins')

function withSherpaOnnx(config) {
  // Native module is auto-linked via react-native.config.js and the root podspec.
  // No manual Podfile modifications needed.
  return config
}

const pkg = require('./package.json')
module.exports = createRunOncePlugin(withSherpaOnnx, pkg.name, pkg.version)
