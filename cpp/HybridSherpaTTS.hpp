#pragma once

#include "HybridSherpaTTSSpec.hpp"
#include "sherpa-onnx/c-api/c-api.h"
#include <memory>
#include <string>

namespace margelo::nitro::sherpaonnx {

class HybridSherpaTTS : public HybridSherpaTTSSpec {
public:
  HybridSherpaTTS() : HybridObject(TAG) {}
  ~HybridSherpaTTS() override;

  // HybridSherpaTTSSpec interface
  std::shared_ptr<Promise<void>> initialize(const TTSConfig& config) override;
  std::shared_ptr<Promise<void>> synthesize(const std::string& text,
                                             const std::string& outputPath) override;
  bool getIsInitialized() override;
  void release() override;

private:
  const SherpaOnnxOfflineTts* tts_ = nullptr;
  bool initialized_ = false;
  double speedScale_ = 1.0;

  void ensureInitialized() const;
};

} // namespace margelo::nitro::sherpaonnx
