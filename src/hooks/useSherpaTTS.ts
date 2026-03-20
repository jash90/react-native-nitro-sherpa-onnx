import { useState, useCallback, useRef, useEffect } from 'react'
import { NitroModules } from 'react-native-nitro-modules'
import type { SherpaTTS, TTSConfig } from '../specs/SherpaTTS.nitro'

interface UseSherpaTTSReturn {
  isInitialized: boolean
  isSynthesizing: boolean
  outputPath: string | null
  error: string | null
  initialize: (config: TTSConfig) => Promise<void>
  synthesize: (text: string, outputPath: string) => Promise<void>
  release: () => void
}

export function useSherpaTTS(): UseSherpaTTSReturn {
  const ttsRef = useRef<SherpaTTS | null>(null)
  const [isInitialized, setIsInitialized] = useState(false)
  const [isSynthesizing, setIsSynthesizing] = useState(false)
  const [outputPath, setOutputPath] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      ttsRef.current?.release()
      ttsRef.current = null
    }
  }, [])

  const initialize = useCallback(async (config: TTSConfig) => {
    try {
      setError(null)
      if (!ttsRef.current) {
        ttsRef.current = NitroModules.createHybridObject<SherpaTTS>('SherpaTTS')
      }
      await ttsRef.current.initialize(config)
      setIsInitialized(true)
    } catch (e) {
      // Clear stale reference on init failure to prevent crashes
      ttsRef.current = null
      setIsInitialized(false)
      const message = e instanceof Error ? e.message : 'TTS initialization failed'
      setError(message)
      throw e
    }
  }, [])

  const synthesize = useCallback(
    async (text: string, path: string): Promise<void> => {
      if (!ttsRef.current) throw new Error('TTS not initialized')
      try {
        setError(null)
        setIsSynthesizing(true)
        await ttsRef.current.synthesize(text, path)
        setOutputPath(path)
      } catch (e) {
        const message = e instanceof Error ? e.message : 'Synthesis failed'
        setError(message)
        throw e
      } finally {
        setIsSynthesizing(false)
      }
    },
    []
  )

  const release = useCallback(() => {
    ttsRef.current?.release()
    ttsRef.current = null
    setIsInitialized(false)
    setOutputPath(null)
  }, [])

  return {
    isInitialized,
    isSynthesizing,
    outputPath,
    error,
    initialize,
    synthesize,
    release,
  }
}
