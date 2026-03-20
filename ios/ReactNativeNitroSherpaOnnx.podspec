require 'json'

package = JSON.parse(File.read(File.join(__dir__, '..', 'package.json')))

Pod::Spec.new do |s|
  s.name         = 'ReactNativeNitroSherpaOnnx'
  s.version      = package['version']
  s.summary      = package['description']
  s.homepage     = 'https://github.com/AnonDev/react-native-nitro-sherpa-onnx'
  s.license      = package['license']
  s.authors      = 'AnonDev'
  s.platforms    = { :ios => '15.0' }
  s.source       = { :git => '.', :tag => s.version.to_s }

  s.source_files = [
    '../cpp/**/*.{cpp,hpp,h}',
    '../nitrogen/generated/ios/**/*.{cpp,hpp,h,mm,swift}',
    '../nitrogen/generated/shared/**/*.{cpp,hpp,h}'
  ]

  s.public_header_files = '../cpp/**/*.{hpp,h}'

  # Pre-extracted static libraries (simulator slice for dev, device slice for release)
  s.vendored_libraries = [
    'Frameworks/libs/libsherpa-onnx.a',
    'Frameworks/libs/libonnxruntime.a'
  ]

  s.preserve_paths = [
    'Frameworks/**/*'
  ]

  s.pod_target_xcconfig = {
    'HEADER_SEARCH_PATHS' => [
      '"$(PODS_TARGET_SRCROOT)/../cpp"',
      '"$(PODS_TARGET_SRCROOT)/../nitrogen/generated/shared/c++"',
      '"$(PODS_TARGET_SRCROOT)/../nitrogen/generated/ios"',
      '"$(PODS_TARGET_SRCROOT)/Frameworks/sherpa-onnx.xcframework/Headers"',
      '"$(PODS_TARGET_SRCROOT)/Frameworks/onnxruntime.xcframework/Headers"'
    ].join(' '),
    'CLANG_CXX_LANGUAGE_STANDARD' => 'c++20',
    'GCC_PREPROCESSOR_DEFINITIONS' => '$(inherited)'
  }

  s.libraries = 'c++', 'archive'

  s.dependency 'React-Core'
  s.dependency 'NitroModules'
end
