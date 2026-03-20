const { createRunOncePlugin, withDangerousMod } = require('@expo/config-plugins')
const fs = require('fs')
const path = require('path')

function withSherpaOnnx(config) {
  return withDangerousMod(config, [
    'ios',
    (cfg) => {
      const podfile = path.join(cfg.modRequest.platformProjectRoot, 'Podfile')
      let contents = fs.readFileSync(podfile, 'utf-8')

      if (!contents.includes('ReactNativeNitroSherpaOnnx')) {
        const target = "use_react_native!("
        const idx = contents.indexOf(target)
        if (idx !== -1) {
          let depth = 0
          let insertIdx = idx
          for (let i = idx; i < contents.length; i++) {
            if (contents[i] === '(') depth++
            if (contents[i] === ')') {
              depth--
              if (depth === 0) {
                insertIdx = i + 1
                break
              }
            }
          }

          const podLine = `\n\n  # sherpa-onnx native module\n  pod 'ReactNativeNitroSherpaOnnx', :path => File.join(File.dirname(\`node --print "require.resolve('react-native-nitro-sherpa-onnx/package.json')"\`), 'ios')\n`
          contents = contents.slice(0, insertIdx) + podLine + contents.slice(insertIdx)
          fs.writeFileSync(podfile, contents)
        }
      }

      return cfg
    },
  ])
}

const pkg = require('./package.json')
module.exports = createRunOncePlugin(withSherpaOnnx, pkg.name, pkg.version)
