#pragma once

#include "HybridSherpaUtilsSpec.hpp"
#include <memory>
#include <string>

namespace margelo::nitro::sherpaonnx {

class HybridSherpaUtils : public HybridSherpaUtilsSpec {
public:
  HybridSherpaUtils() : HybridObject(TAG) {}

  // HybridSherpaUtilsSpec interface
  std::shared_ptr<Promise<void>> extractTarBz2(const std::string& archivePath,
                                                const std::string& destDir) override;
};

} // namespace margelo::nitro::sherpaonnx
