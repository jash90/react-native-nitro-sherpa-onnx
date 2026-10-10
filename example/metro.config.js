const { getDefaultConfig } = require('expo/metro-config')
const path = require('path')

const projectRoot = __dirname
const monorepoRoot = path.resolve(projectRoot, '..')

const config = getDefaultConfig(projectRoot)

config.watchFolders = [monorepoRoot]

config.resolver.nodeModulesPaths = [
  path.resolve(projectRoot, 'node_modules'),
  path.resolve(monorepoRoot, 'node_modules'),
]

// Force single instances of React / RN / Nitro — prevent pnpm/monorepo duplicates.
// Package dirs come from real resolution (works with hoisted installs too).
const resolvePackageDir = (name) =>
  path.dirname(
    require.resolve(`${name}/package.json`, { paths: [projectRoot, monorepoRoot] })
  )

const singletonPackages = {
  react: resolvePackageDir('react'),
  'react-native': resolvePackageDir('react-native'),
  // JS side must match the natively autolinked copy from the app's node_modules
  'react-native-nitro-modules': resolvePackageDir('react-native-nitro-modules'),
}

config.resolver.extraNodeModules = singletonPackages

const isSingletonImport = (moduleName) =>
  Object.keys(singletonPackages).some(
    (name) => moduleName === name || moduleName.startsWith(`${name}/`)
  )

const defaultResolveRequest = config.resolver.resolveRequest
const resolve = (context, moduleName, platform) =>
  defaultResolveRequest
    ? defaultResolveRequest(context, moduleName, platform)
    : context.resolveRequest(context, moduleName, platform)

config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (isSingletonImport(moduleName)) {
    // Resolve bare and sub-path imports (e.g. `react/jsx-runtime`) as if they were
    // imported from the example app, so the library never picks up its own copy.
    return resolve(
      { ...context, originModulePath: path.join(projectRoot, 'package.json') },
      moduleName,
      platform
    )
  }
  return resolve(context, moduleName, platform)
}

module.exports = config
