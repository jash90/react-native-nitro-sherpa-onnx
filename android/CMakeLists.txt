cmake_minimum_required(VERSION 3.22)
project(ReactNativeNitroSherpaOnnx)

set(CMAKE_CXX_STANDARD 20)
set(CMAKE_CXX_STANDARD_REQUIRED ON)

set(PACKAGE_NAME "ReactNativeNitroSherpaOnnx")

# Find required packages
find_package(fbjni REQUIRED)
find_package(ReactAndroid REQUIRED)
find_package(react-native-nitro-modules REQUIRED)

# sherpa-onnx prebuilt library
# Option 1: Prebuilt .so in android/libs/
set(SHERPA_ONNX_LIB_DIR "${CMAKE_CURRENT_SOURCE_DIR}/libs/${ANDROID_ABI}")
if(EXISTS "${SHERPA_ONNX_LIB_DIR}/libsherpa-onnx-c-api.so")
  add_library(sherpa-onnx-c-api SHARED IMPORTED)
  set_target_properties(sherpa-onnx-c-api PROPERTIES
    IMPORTED_LOCATION "${SHERPA_ONNX_LIB_DIR}/libsherpa-onnx-c-api.so"
  )
  set(SHERPA_ONNX_INCLUDE_DIR "${CMAKE_CURRENT_SOURCE_DIR}/libs/include")
else()
  # Option 2: FetchContent from sherpa-onnx release
  message(STATUS "sherpa-onnx prebuilt not found in libs/, using FetchContent")
  include(FetchContent)
  FetchContent_Declare(
    sherpa_onnx
    URL https://github.com/k2-fsa/sherpa-onnx/releases/download/v1.10.30/sherpa-onnx-v1.10.30-android.tar.bz2
    DOWNLOAD_EXTRACT_TIMESTAMP TRUE
  )
  FetchContent_MakeAvailable(sherpa_onnx)
  set(SHERPA_ONNX_INCLUDE_DIR "${sherpa_onnx_SOURCE_DIR}/include")

  add_library(sherpa-onnx-c-api SHARED IMPORTED)
  set_target_properties(sherpa-onnx-c-api PROPERTIES
    IMPORTED_LOCATION "${sherpa_onnx_SOURCE_DIR}/lib/${ANDROID_ABI}/libsherpa-onnx-c-api.so"
  )
endif()

# Include Nitrogen autolinking cmake
include("${CMAKE_CURRENT_SOURCE_DIR}/../nitrogen/generated/android/${PACKAGE_NAME}+autolinking.cmake")

# Collect C++ source files
file(GLOB CPP_SOURCES
  "${CMAKE_CURRENT_SOURCE_DIR}/../cpp/*.cpp"
)

# Main library
add_library(${PACKAGE_NAME} SHARED
  src/main/cpp/cpp-adapter.cpp
  ${CPP_SOURCES}
)

target_include_directories(${PACKAGE_NAME} PRIVATE
  "${CMAKE_CURRENT_SOURCE_DIR}/../cpp"
  "${SHERPA_ONNX_INCLUDE_DIR}"
)

target_link_libraries(${PACKAGE_NAME}
  fbjni::fbjni
  ReactAndroid::jsi
  ReactAndroid::reactnativejni
  react-native-nitro-modules::NitroModules
  sherpa-onnx-c-api
  android
  log
  archive
)
