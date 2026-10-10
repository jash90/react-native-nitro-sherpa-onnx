#include "HybridSherpaTTS.hpp"
#include <NitroModules/Promise.hpp>
#include <stdexcept>
#include <fstream>
#include <cstring>
#include <cmath>

namespace margelo::nitro::sherpaonnx {

HybridSherpaTTS::~HybridSherpaTTS() {
  release();
}

void HybridSherpaTTS::ensureInitialized() const {
  if (!initialized_ || !tts_) {
    throw std::runtime_error("SherpaTTS not initialized. Call initialize() first.");
  }
}

std::shared_ptr<Promise<void>> HybridSherpaTTS::initialize(const TTSConfig& config) {
  return Promise<void>::async([this, config]() {
    if (tts_) {
      SherpaOnnxDestroyOfflineTts(tts_);
      tts_ = nullptr;
      initialized_ = false;
    }

    SherpaOnnxOfflineTtsConfig c;
    memset(&c, 0, sizeof(c));

    std::string modelPath = config.modelDir + "/model.onnx";
    std::string tokensPath = config.modelDir + "/tokens.txt";
    std::string lexiconPath = config.modelDir + "/lexicon.txt";
    std::string dataDirPath = config.modelDir + "/espeak-ng-data";

    // Validate required model files exist before passing to sherpa-onnx
    {
      std::ifstream testModel(modelPath);
      if (!testModel.good()) {
        throw std::runtime_error("Model file not found: model.onnx (" + modelPath + ")");
      }
    }
    {
      std::ifstream testTokens(tokensPath);
      if (!testTokens.good()) {
        throw std::runtime_error("Model file not found: tokens.txt (" + tokensPath + ")");
      }
    }

    c.model.vits.model = modelPath.c_str();
    c.model.vits.tokens = tokensPath.c_str();
    c.model.vits.lexicon = lexiconPath.c_str();
    c.model.vits.data_dir = dataDirPath.c_str();
    c.model.vits.noise_scale = static_cast<float>(config.noiseScale);
    c.model.vits.noise_scale_w = 0.8f;
    c.model.vits.length_scale = 1.0f / static_cast<float>(config.speedScale);
    c.model.num_threads = static_cast<int32_t>(config.numThreads);
    c.model.provider = "cpu";
    c.model.debug = 0;

    speedScale_ = config.speedScale;

    tts_ = SherpaOnnxCreateOfflineTts(&c);
    if (!tts_) {
      throw std::runtime_error("Failed to create SherpaOnnx offline TTS. Check model paths.");
    }

    initialized_ = true;
  });
}

static void writeWav(const std::string& path, const float* samples,
                     int32_t numSamples, int32_t sampleRate) {
  std::ofstream file(path, std::ios::binary);
  if (!file.is_open()) {
    throw std::runtime_error("Cannot create output file: " + path);
  }

  int16_t bitsPerSample = 16;
  int16_t numChannels = 1;
  int32_t byteRate = sampleRate * numChannels * bitsPerSample / 8;
  int16_t blockAlign = numChannels * bitsPerSample / 8;
  int32_t dataSize = numSamples * blockAlign;
  int32_t chunkSize = 36 + dataSize;

  file.write("RIFF", 4);
  file.write(reinterpret_cast<const char*>(&chunkSize), 4);
  file.write("WAVE", 4);
  file.write("fmt ", 4);
  int32_t subchunk1Size = 16;
  file.write(reinterpret_cast<const char*>(&subchunk1Size), 4);
  int16_t audioFormat = 1;
  file.write(reinterpret_cast<const char*>(&audioFormat), 2);
  file.write(reinterpret_cast<const char*>(&numChannels), 2);
  file.write(reinterpret_cast<const char*>(&sampleRate), 4);
  file.write(reinterpret_cast<const char*>(&byteRate), 4);
  file.write(reinterpret_cast<const char*>(&blockAlign), 2);
  file.write(reinterpret_cast<const char*>(&bitsPerSample), 2);
  file.write("data", 4);
  file.write(reinterpret_cast<const char*>(&dataSize), 4);

  // Peak normalization: find max amplitude and scale to prevent clipping distortion
  float maxAmp = 0.0f;
  // Non-finite samples (NaN/Inf) are ignored here and written as silence below:
  // casting NaN to int16_t is undefined behavior and NaN slips past the clamp.
  for (int32_t i = 0; i < numSamples; i++) {
    float absVal = std::fabs(samples[i]);
    if (std::isfinite(absVal) && absVal > maxAmp) maxAmp = absVal;
  }
  float scale = (maxAmp > 1.0f) ? (1.0f / maxAmp) : 1.0f;

  for (int32_t i = 0; i < numSamples; i++) {
    float s = std::isfinite(samples[i]) ? samples[i] * scale : 0.0f;
    if (s > 1.0f) s = 1.0f;
    if (s < -1.0f) s = -1.0f;
    int16_t pcm = static_cast<int16_t>(s * 32767.0f);
    file.write(reinterpret_cast<const char*>(&pcm), 2);
  }

  file.close();
}

std::shared_ptr<Promise<void>> HybridSherpaTTS::synthesize(
    const std::string& text, const std::string& outputPath) {
  return Promise<void>::async([this, text, outputPath]() {
    ensureInitialized();

    int32_t sid = 0;
    float speed = static_cast<float>(speedScale_);

    const SherpaOnnxGeneratedAudio* audio =
        SherpaOnnxOfflineTtsGenerate(tts_, text.c_str(), sid, speed);

    if (!audio || !audio->samples || audio->n <= 0) {
      if (audio) SherpaOnnxDestroyOfflineTtsGeneratedAudio(audio);
      throw std::runtime_error("TTS synthesis failed for input text.");
    }

    writeWav(outputPath, audio->samples, audio->n, audio->sample_rate);
    SherpaOnnxDestroyOfflineTtsGeneratedAudio(audio);
  });
}

bool HybridSherpaTTS::getIsInitialized() {
  return initialized_;
}

void HybridSherpaTTS::release() {
  if (tts_) {
    SherpaOnnxDestroyOfflineTts(tts_);
    tts_ = nullptr;
  }
  initialized_ = false;
}

} // namespace margelo::nitro::sherpaonnx
