package com.sherpaonnx

import com.facebook.jni.HybridData
import com.facebook.proguard.annotations.DoNotStrip
import com.margelo.nitro.core.NitroModules

@DoNotStrip
class OnLoad {
  companion object {
    init {
      try {
        System.loadLibrary("ReactNativeNitroSherpaOnnx")
      } catch (e: UnsatisfiedLinkError) {
        throw RuntimeException("Failed to load ReactNativeNitroSherpaOnnx native library", e)
      }
    }
  }
}
