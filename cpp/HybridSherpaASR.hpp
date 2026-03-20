#pragma once

#include "HybridSherpaASRSpec.hpp"
#include "sherpa-onnx/c-api/c-api.h"
#include <memory>
#include <string>

namespace margelo::nitro::sherpaonnx {

class HybridSherpaASR : public HybridSherpaASRSpec {
public:
  HybridSherpaASR() : HybridObject(TAG) {}
  ~HybridSherpaASR() override;

  // HybridSherpaASRSpec interface
  std::shared_ptr<Promise<void>> initialize(const ASRConfig& config) override;
  std::shared_ptr<Promise<std::string>> transcribeFile(const std::string& audioPath) override;
  void startStreaming() override;
  void feedAudioChunk(const std::shared_ptr<ArrayBuffer>& samples) override;
  std::shared_ptr<Promise<std::string>> stopStreaming() override;
  bool getIsInitialized() override;
  void release() override;

private:
  const SherpaOnnxOnlineRecognizer* recognizer_ = nullptr;
  const SherpaOnnxOnlineStream* stream_ = nullptr;
  bool initialized_ = false;

  void ensureInitialized() const;
  void releaseStream();
  void releaseRecognizer();
};

} // namespace margelo::nitro::sherpaonnx
