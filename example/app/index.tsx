import React, { useState } from 'react'
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  Alert,
} from 'react-native'
import RNFS from 'react-native-fs'
import { useSherpaModel, useSherpaASR, useSherpaTTS, DecodingMethod } from 'react-native-nitro-sherpa-onnx'

const ASR_MODEL_URL =
  'https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/sherpa-onnx-streaming-zipformer-bilingual-zh-en-2023-02-20.tar.bz2'
const TTS_MODEL_URL =
  'https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/vits-piper-en_US-amy-low.tar.bz2'

const ASR_MODEL_NAME = 'streaming-zipformer'
const TTS_MODEL_NAME = 'vits-piper-amy'

function getDownloadButtonLabel(status: string, readyLabel: string, defaultLabel: string): string {
  switch (status) {
    case 'ready': return readyLabel
    case 'error': return 'Retry Download'
    default: return defaultLabel
  }
}

export default function App() {
  const asrModel = useSherpaModel()
  const ttsModel = useSherpaModel()
  const asr = useSherpaASR()
  const tts = useSherpaTTS()
  const [asrModelDir, setAsrModelDir] = useState<string | null>(null)
  const [ttsModelDir, setTtsModelDir] = useState<string | null>(null)
  const [ttsOutputPath, setTtsOutputPath] = useState<string | null>(null)
  const [isTranscribing, setIsTranscribing] = useState(false)

  const handleDownloadASRModel = async () => {
    try {
      const dir = await asrModel.download(ASR_MODEL_URL, ASR_MODEL_NAME, 'asr')
      setAsrModelDir(dir)
    } catch (e) {
      Alert.alert('Error', `ASR model download failed: ${e}`)
    }
  }

  const handleDownloadTTSModel = async () => {
    try {
      const dir = await ttsModel.download(TTS_MODEL_URL, TTS_MODEL_NAME, 'tts')
      setTtsModelDir(dir)
    } catch (e) {
      Alert.alert('Error', `TTS model download failed: ${e}`)
    }
  }

  const handleCancelASR = () => asrModel.cancelDownload(ASR_MODEL_NAME)
  const handleCancelTTS = () => ttsModel.cancelDownload(TTS_MODEL_NAME)

  const handleInitASR = async () => {
    if (!asrModelDir) return
    try {
      await asr.initialize({
        modelDir: asrModelDir,
        numThreads: 2,
        decodingMethod: DecodingMethod.GREEDY_SEARCH,
      })
      Alert.alert('Success', 'ASR initialized!')
    } catch (e) {
      Alert.alert('Error', `ASR init failed: ${e}`)
    }
  }

  const handleInitTTS = async () => {
    if (!ttsModelDir) return
    try {
      await tts.initialize({
        modelDir: ttsModelDir,
        numThreads: 2,
        noiseScale: 0.667,
        speedScale: 1.0,
      })
      Alert.alert('Success', 'TTS initialized!')
    } catch (e) {
      Alert.alert('Error', `TTS init failed: ${e}`)
    }
  }

  const handleSynthesize = async () => {
    if (!tts.isInitialized) return
    try {
      const outputPath = `${RNFS.CachesDirectoryPath}/tts_output.wav`
      await tts.synthesize('Hello, this is a test of sherpa onnx text to speech.', outputPath)
      setTtsOutputPath(outputPath)
      Alert.alert('Done', `Audio saved to: ${outputPath}`)
    } catch (e) {
      Alert.alert('Error', `Synthesis failed: ${e}`)
    }
  }

  const handleTranscribe = async () => {
    if (!asr.isInitialized || !ttsOutputPath) return
    setIsTranscribing(true)
    try {
      await asr.transcribeFile(ttsOutputPath)
    } catch (e) {
      Alert.alert('Error', `Transcription failed: ${e}`)
    } finally {
      setIsTranscribing(false)
    }
  }

  const isAsrBusy = asrModel.status === 'downloading' || asrModel.status === 'extracting'
  const isTtsBusy = ttsModel.status === 'downloading' || ttsModel.status === 'extracting'

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.title}>Sherpa-ONNX Demo</Text>

      {/* ASR Model Section */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>ASR (Speech Recognition)</Text>

        <TouchableOpacity
          style={[styles.button, asrModel.status === 'ready' && styles.ready]}
          onPress={isAsrBusy ? handleCancelASR : handleDownloadASRModel}
          disabled={asrModel.status === 'extracting'}
        >
          {isAsrBusy ? (
            <View style={styles.row}>
              <ActivityIndicator color="#fff" size="small" />
              <Text style={styles.buttonText}>
                {asrModel.status === 'extracting'
                  ? 'Extracting...'
                  : `${Math.round(asrModel.progress * 100)}% — Tap to Cancel`}
              </Text>
            </View>
          ) : (
            <Text style={styles.buttonText}>
              {getDownloadButtonLabel(asrModel.status, 'ASR Model Ready ✓', 'Download ASR Model')}
            </Text>
          )}
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.button, !asrModelDir && styles.disabled]}
          onPress={handleInitASR}
          disabled={!asrModelDir || asr.isInitialized}
        >
          <Text style={styles.buttonText}>
            {asr.isInitialized ? 'ASR Initialized ✓' : 'Initialize ASR'}
          </Text>
        </TouchableOpacity>

        {/* Transcribe TTS output button */}
        <TouchableOpacity
          style={[
            styles.button,
            styles.accent,
            (!asr.isInitialized || !ttsOutputPath) && styles.disabled,
          ]}
          onPress={handleTranscribe}
          disabled={!asr.isInitialized || !ttsOutputPath || isTranscribing}
        >
          {isTranscribing ? (
            <View style={styles.row}>
              <ActivityIndicator color="#fff" size="small" />
              <Text style={styles.buttonText}>Transcribing...</Text>
            </View>
          ) : (
            <Text style={styles.buttonText}>Transcribe TTS Output</Text>
          )}
        </TouchableOpacity>

        {asr.transcript ? (
          <View style={styles.resultBox}>
            <Text style={styles.resultLabel}>Transcript:</Text>
            <Text style={styles.resultText}>{asr.transcript}</Text>
          </View>
        ) : null}
      </View>

      {/* TTS Section */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>TTS (Text-to-Speech)</Text>

        <TouchableOpacity
          style={[styles.button, ttsModel.status === 'ready' && styles.ready]}
          onPress={isTtsBusy ? handleCancelTTS : handleDownloadTTSModel}
          disabled={ttsModel.status === 'extracting'}
        >
          {isTtsBusy ? (
            <View style={styles.row}>
              <ActivityIndicator color="#fff" size="small" />
              <Text style={styles.buttonText}>
                {ttsModel.status === 'extracting'
                  ? 'Extracting...'
                  : `${Math.round(ttsModel.progress * 100)}% — Tap to Cancel`}
              </Text>
            </View>
          ) : (
            <Text style={styles.buttonText}>
              {getDownloadButtonLabel(ttsModel.status, 'TTS Model Ready ✓', 'Download TTS Model')}
            </Text>
          )}
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.button, !ttsModelDir && styles.disabled]}
          onPress={handleInitTTS}
          disabled={!ttsModelDir || tts.isInitialized}
        >
          <Text style={styles.buttonText}>
            {tts.isInitialized ? 'TTS Initialized ✓' : 'Initialize TTS'}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.button, styles.accent, !tts.isInitialized && styles.disabled]}
          onPress={handleSynthesize}
          disabled={!tts.isInitialized || tts.isSynthesizing}
        >
          {tts.isSynthesizing ? (
            <ActivityIndicator color="#fff" size="small" />
          ) : (
            <Text style={styles.buttonText}>Synthesize Speech</Text>
          )}
        </TouchableOpacity>

        {tts.outputPath ? (
          <View style={styles.resultBox}>
            <Text style={styles.resultLabel}>Output:</Text>
            <Text style={styles.resultText}>{tts.outputPath}</Text>
          </View>
        ) : null}
      </View>

      {/* Errors */}
      {(asrModel.error || ttsModel.error || asr.error || tts.error) ? (
        <View style={styles.errorBox}>
          <Text style={styles.errorText}>
            {asrModel.error || ttsModel.error || asr.error || tts.error}
          </Text>
        </View>
      ) : null}
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0f0f0f' },
  content: { padding: 24, paddingTop: 60 },
  title: { fontSize: 28, fontWeight: '700', color: '#fff', marginBottom: 24 },
  section: {
    backgroundColor: '#1a1a1a',
    borderRadius: 16,
    padding: 20,
    marginBottom: 20,
  },
  sectionTitle: { fontSize: 18, fontWeight: '600', color: '#ccc', marginBottom: 16 },
  button: {
    backgroundColor: '#333',
    borderRadius: 12,
    padding: 14,
    alignItems: 'center',
    marginBottom: 10,
  },
  accent: { backgroundColor: '#2563eb' },
  ready: { backgroundColor: '#166534' },
  disabled: { opacity: 0.4 },
  buttonText: { color: '#fff', fontSize: 16, fontWeight: '600' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  resultBox: {
    backgroundColor: '#0d0d0d',
    borderRadius: 8,
    padding: 12,
    marginTop: 8,
  },
  resultLabel: { color: '#888', fontSize: 12, marginBottom: 4 },
  resultText: { color: '#eee', fontSize: 14 },
  errorBox: {
    backgroundColor: '#3b1111',
    borderRadius: 8,
    padding: 12,
    marginTop: 8,
  },
  errorText: { color: '#ff6b6b', fontSize: 13 },
})
