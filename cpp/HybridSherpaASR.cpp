#include "HybridSherpaASR.hpp"
#include <NitroModules/Promise.hpp>
#include <NitroModules/ArrayBuffer.hpp>
#include <stdexcept>
#include <fstream>
#include <vector>
#include <cstring>
#include <memory>

namespace margelo::nitro::sherpaonnx {

HybridSherpaASR::~HybridSherpaASR() {
  release();
}

void HybridSherpaASR::ensureInitialized() const {
  if (!initialized_ || !recognizer_) {
    throw std::runtime_error("SherpaASR not initialized. Call initialize() first.");
  }
}

void HybridSherpaASR::releaseStream() {
  if (stream_) {
    SherpaOnnxDestroyOnlineStream(stream_);
    stream_ = nullptr;
  }
}

void HybridSherpaASR::releaseRecognizer() {
  releaseStream();
  if (recognizer_) {
    SherpaOnnxDestroyOnlineRecognizer(recognizer_);
    recognizer_ = nullptr;
  }
  initialized_ = false;
}

static void validateFileExists(const std::string& path, const std::string& description) {
  std::ifstream f(path);
  if (!f.good()) {
    throw std::runtime_error("Model file not found: " + description + " (" + path + ")");
  }
}

std::shared_ptr<Promise<void>> HybridSherpaASR::initialize(const ASRConfig& config) {
  return Promise<void>::async([this, config]() {
    releaseRecognizer();

    SherpaOnnxOnlineRecognizerConfig c;
    memset(&c, 0, sizeof(c));

    std::string encoderPath = config.modelDir + "/encoder.onnx";
    std::string decoderPath = config.modelDir + "/decoder.onnx";
    std::string joinerPath = config.modelDir + "/joiner.onnx";
    std::string tokensPath = config.modelDir + "/tokens.txt";

    // Validate all required model files exist before passing to sherpa-onnx
    validateFileExists(encoderPath, "encoder.onnx");
    validateFileExists(decoderPath, "decoder.onnx");
    validateFileExists(joinerPath, "joiner.onnx");
    validateFileExists(tokensPath, "tokens.txt");

    c.model_config.transducer.encoder = encoderPath.c_str();
    c.model_config.transducer.decoder = decoderPath.c_str();
    c.model_config.transducer.joiner = joinerPath.c_str();
    c.model_config.tokens = tokensPath.c_str();
    c.model_config.num_threads = static_cast<int32_t>(config.numThreads);
    c.model_config.provider = "cpu";
    c.model_config.debug = 0;

    // Map DecodingMethod enum to string
    const char* method = config.decodingMethod == DecodingMethod::GREEDY_SEARCH
                             ? "greedy_search"
                             : "modified_beam_search";
    c.decoding_method = method;
    c.max_active_paths = 4;

    c.feat_config.sample_rate = 16000;
    c.feat_config.feature_dim = 80;

    c.enable_endpoint = 1;
    c.rule1_min_trailing_silence = 2.4f;
    c.rule2_min_trailing_silence = 1.2f;
    c.rule3_min_utterance_length = 20.0f;

    recognizer_ = SherpaOnnxCreateOnlineRecognizer(&c);
    if (!recognizer_) {
      throw std::runtime_error("Failed to create SherpaOnnx online recognizer. Check model paths.");
    }

    initialized_ = true;
  });
}

// RAII wrapper for SherpaOnnxOnlineStream
struct StreamDeleter {
  void operator()(const SherpaOnnxOnlineStream* s) const {
    if (s) SherpaOnnxDestroyOnlineStream(s);
  }
};
using UniqueStream = std::unique_ptr<const SherpaOnnxOnlineStream, StreamDeleter>;

// Parse WAV header dynamically to find the "data" chunk offset and size
static bool findWavDataChunk(std::ifstream& file, size_t& dataOffset, size_t& dataSize) {
  file.seekg(0);

  char riff[4];
  file.read(riff, 4);
  if (std::memcmp(riff, "RIFF", 4) != 0) return false;

  file.seekg(4, std::ios::cur); // skip file size
  char wave[4];
  file.read(wave, 4);
  if (std::memcmp(wave, "WAVE", 4) != 0) return false;

  // Iterate through chunks to find "data"
  while (file.good()) {
    char chunkId[4];
    file.read(chunkId, 4);
    if (!file.good()) return false;

    uint32_t chunkSize;
    file.read(reinterpret_cast<char*>(&chunkSize), 4);
    if (!file.good()) return false;

    if (std::memcmp(chunkId, "data", 4) == 0) {
      dataOffset = static_cast<size_t>(file.tellg());
      dataSize = chunkSize;
      return true;
    }

    // Skip this chunk (align to 2-byte boundary)
    uint32_t skipSize = chunkSize + (chunkSize % 2);
    file.seekg(skipSize, std::ios::cur);
  }

  return false;
}

std::shared_ptr<Promise<std::string>> HybridSherpaASR::transcribeFile(const std::string& audioPath) {
  return Promise<std::string>::async([this, audioPath]() -> std::string {
    ensureInitialized();

    std::ifstream file(audioPath, std::ios::binary);
    if (!file.is_open()) {
      throw std::runtime_error("Cannot open audio file: " + audioPath);
    }

    // Parse WAV header to find data chunk
    size_t dataOffset = 0;
    size_t dataSize = 0;
    if (!findWavDataChunk(file, dataOffset, dataSize)) {
      throw std::runtime_error(
          "Invalid WAV file: could not find 'data' chunk in " + audioPath +
          ". Only PCM (format 1) and IEEE float (format 3) WAV files are supported.");
    }

    file.seekg(dataOffset);
    std::vector<char> rawData(dataSize);
    file.read(rawData.data(), static_cast<std::streamsize>(dataSize));
    file.close();

    // Convert int16 PCM to float32
    size_t numSamples = rawData.size() / 2;
    std::vector<float> samples(numSamples);
    const int16_t* pcm = reinterpret_cast<const int16_t*>(rawData.data());
    for (size_t i = 0; i < numSamples; i++) {
      samples[i] = static_cast<float>(pcm[i]) / 32768.0f;
    }

    // Create stream with RAII — automatically destroyed even on exception
    UniqueStream stream(SherpaOnnxCreateOnlineStream(recognizer_));
    if (!stream) {
      throw std::runtime_error("Failed to create online stream for transcription.");
    }

    SherpaOnnxOnlineStreamAcceptWaveform(stream.get(), 16000, samples.data(),
                                          static_cast<int32_t>(numSamples));
    SherpaOnnxOnlineStreamInputFinished(stream.get());

    while (SherpaOnnxIsOnlineStreamReady(recognizer_, stream.get())) {
      SherpaOnnxDecodeOnlineStream(recognizer_, stream.get());
    }

    const SherpaOnnxOnlineRecognizerResult* result =
        SherpaOnnxGetOnlineStreamResult(recognizer_, stream.get());

    std::string text;
    if (result && result->text) {
      text = result->text;
    }

    SherpaOnnxDestroyOnlineRecognizerResult(result);
    // stream is automatically destroyed by UniqueStream RAII

    return text;
  });
}

void HybridSherpaASR::startStreaming() {
  ensureInitialized();
  releaseStream();
  stream_ = SherpaOnnxCreateOnlineStream(recognizer_);
  if (!stream_) {
    throw std::runtime_error("Failed to create online stream.");
  }
}

void HybridSherpaASR::feedAudioChunk(const std::shared_ptr<ArrayBuffer>& samples) {
  ensureInitialized();
  if (!stream_) {
    throw std::runtime_error("Streaming not started. Call startStreaming() first.");
  }

  if (!samples || !samples->data()) {
    throw std::runtime_error("Invalid audio data: null buffer.");
  }

  // Validate buffer size is aligned to float32 (4 bytes) — caller must provide float32 PCM @ 16kHz
  if (samples->size() % sizeof(float) != 0) {
    throw std::runtime_error(
        "Invalid audio data: buffer size (" + std::to_string(samples->size()) +
        " bytes) is not a multiple of sizeof(float). Expected float32 PCM audio at 16kHz.");
  }

  const float* data = reinterpret_cast<const float*>(samples->data());
  int32_t numSamples = static_cast<int32_t>(samples->size() / sizeof(float));

  SherpaOnnxOnlineStreamAcceptWaveform(stream_, 16000, data, numSamples);

  while (SherpaOnnxIsOnlineStreamReady(recognizer_, stream_)) {
    SherpaOnnxDecodeOnlineStream(recognizer_, stream_);
  }
}

std::shared_ptr<Promise<std::string>> HybridSherpaASR::stopStreaming() {
  return Promise<std::string>::async([this]() -> std::string {
    ensureInitialized();
    if (!stream_) {
      throw std::runtime_error("Streaming not started.");
    }

    SherpaOnnxOnlineStreamInputFinished(stream_);

    while (SherpaOnnxIsOnlineStreamReady(recognizer_, stream_)) {
      SherpaOnnxDecodeOnlineStream(recognizer_, stream_);
    }

    const SherpaOnnxOnlineRecognizerResult* result =
        SherpaOnnxGetOnlineStreamResult(recognizer_, stream_);

    std::string text;
    if (result && result->text) {
      text = result->text;
    }

    SherpaOnnxDestroyOnlineRecognizerResult(result);
    releaseStream();

    return text;
  });
}

bool HybridSherpaASR::getIsInitialized() {
  return initialized_;
}

void HybridSherpaASR::release() {
  releaseRecognizer();
}

} // namespace margelo::nitro::sherpaonnx
