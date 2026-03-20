import { useState, useCallback, useRef, useEffect } from 'react'
import { NitroModules } from 'react-native-nitro-modules'
import type { SherpaASR, ASRConfig } from '../specs/SherpaASR.nitro'

interface UseSherpaASRReturn {
  isInitialized: boolean
  isStreaming: boolean
  transcript: string
  partialTranscript: string
  error: string | null
  initialize: (config: ASRConfig) => Promise<void>
  transcribeFile: (audioPath: string) => Promise<string>
  startStreaming: () => void
  feedAudioChunk: (samples: ArrayBuffer) => void
  stopStreaming: () => Promise<string>
  release: () => void
}

export function useSherpaASR(): UseSherpaASRReturn {
  const asrRef = useRef<SherpaASR | null>(null)
  const [isInitialized, setIsInitialized] = useState(false)
  const [isStreaming, setIsStreaming] = useState(false)
  const [transcript, setTranscript] = useState('')
  const [partialTranscript, setPartialTranscript] = useState('')
  const [error, setError] = useState<string | null>(null)

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      asrRef.current?.release()
      asrRef.current = null
    }
  }, [])

  const initialize = useCallback(async (config: ASRConfig) => {
    try {
      setError(null)
      if (!asrRef.current) {
        asrRef.current = NitroModules.createHybridObject<SherpaASR>('SherpaASR')
      }
      await asrRef.current.initialize(config)
      setIsInitialized(true)
    } catch (e) {
      const message = e instanceof Error ? e.message : 'ASR initialization failed'
      setError(message)
      throw e
    }
  }, [])

  const transcribeFile = useCallback(async (audioPath: string): Promise<string> => {
    if (!asrRef.current) throw new Error('ASR not initialized')
    try {
      setError(null)
      const text = await asrRef.current.transcribeFile(audioPath)
      setTranscript(text)
      return text
    } catch (e) {
      const message = e instanceof Error ? e.message : 'Transcription failed'
      setError(message)
      throw e
    }
  }, [])

  const startStreaming = useCallback(() => {
    if (!asrRef.current) throw new Error('ASR not initialized')
    asrRef.current.startStreaming()
    setIsStreaming(true)
    setPartialTranscript('')
  }, [])

  const feedAudioChunk = useCallback((samples: ArrayBuffer) => {
    if (!asrRef.current) throw new Error('ASR not initialized')
    asrRef.current.feedAudioChunk(samples)
  }, [])

  const stopStreaming = useCallback(async (): Promise<string> => {
    if (!asrRef.current) throw new Error('ASR not initialized')
    try {
      const text = await asrRef.current.stopStreaming()
      setIsStreaming(false)
      setTranscript(text)
      setPartialTranscript('')
      return text
    } catch (e) {
      setIsStreaming(false)
      const message = e instanceof Error ? e.message : 'Stop streaming failed'
      setError(message)
      throw e
    }
  }, [])

  const release = useCallback(() => {
    asrRef.current?.release()
    asrRef.current = null
    setIsInitialized(false)
    setIsStreaming(false)
    setTranscript('')
    setPartialTranscript('')
  }, [])

  return {
    isInitialized,
    isStreaming,
    transcript,
    partialTranscript,
    error,
    initialize,
    transcribeFile,
    startStreaming,
    feedAudioChunk,
    stopStreaming,
    release,
  }
}
