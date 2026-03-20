require 'json'

package = JSON.parse(File.read(File.join(__dir__, 'package.json')))

Pod::Spec.new do |s|
  s.name         = 'ReactNativeNitroSherpaOnnx'
  s.version      = package['version']
  s.summary      = package['description']
  s.homepage     = 'https://github.com/AnonDev/react-native-nitro-sherpa-onnx'
  s.license      = package['license']
  s.authors      = 'AnonDev'
  s.platforms    = { :ios => '15.0' }
  s.source       = { :git => '.', :tag => s.version.to_s }

  # All source files: C++ implementation + nitrogen generated
  s.source_files = [
    'cpp/**/*.{cpp,hpp,h}',
    'nitrogen/generated/shared/**/*.{cpp,hpp,h}',
    'nitrogen/generated/ios/**/*.{cpp,hpp,h,mm,swift}',
  ]

  # Only expose implementation headers as public — keep nitrogen internals private
  s.public_header_files = [
    'cpp/**/*.{hpp,h}',
    'nitrogen/generated/ios/ReactNativeNitroSherpaOnnx-Swift-Cxx-Bridge.hpp',
  ]

  s.private_header_files = [
    'nitrogen/generated/ios/c++/**/*.{h,hpp}',
    'nitrogen/generated/shared/**/views/**/*',
  ]

  # Pre-extracted static libraries
  s.vendored_libraries = [
    'ios/Frameworks/libs/libsherpa-onnx.a',
    'ios/Frameworks/libs/libonnxruntime.a'
  ]

  s.preserve_paths = [
    'ios/Frameworks/**/*'
  ]

  s.pod_target_xcconfig = {
    'HEADER_SEARCH_PATHS' => [
      '$(inherited)',
      '"$(PODS_TARGET_SRCROOT)/cpp"',
      '"$(PODS_TARGET_SRCROOT)/nitrogen/generated/shared/c++"',
      '"$(PODS_TARGET_SRCROOT)/nitrogen/generated/ios"',
      '"$(PODS_TARGET_SRCROOT)/ios/Frameworks/sherpa-onnx.xcframework/Headers"',
      '"$(PODS_TARGET_SRCROOT)/ios/Frameworks/onnxruntime.xcframework/Headers"',
      '"$(PODS_ROOT)/Headers/Public"',
      '"$(PODS_ROOT)/Headers/Public/NitroModules"',
      '"/opt/homebrew/opt/libarchive/include"',
      '"/usr/local/opt/libarchive/include"'
    ].join(' '),
    'CLANG_CXX_LANGUAGE_STANDARD' => 'c++20',
    'SWIFT_OBJC_INTEROP_MODE' => 'objcxx',
    'DEFINES_MODULE' => 'YES',
    'GCC_PREPROCESSOR_DEFINITIONS' => '$(inherited)'
  }

  s.libraries = 'c++', 'archive'

  s.dependency 'React-Core'
  s.dependency 'NitroModules'
end
