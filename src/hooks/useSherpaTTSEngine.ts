import { useState, useCallback } from 'react'
import { useSherpaModel } from './useSherpaModel'
import { useSherpaTTS } from './useSherpaTTS'
import type { ModelStatus } from '../model/SherpaModelManager'
import type { TTSConfig } from '../specs/SherpaTTS.nitro'

export interface UseSherpaTTSEngineReturn {
  model: {
    status: ModelStatus
    progress: number
    error: string | null
    modelSize: number | null
  }
  isInitialized: boolean
  isSynthesizing: boolean
  outputPath: string | null
  error: string | null
  downloadModel: (url: string, modelName: string) => Promise<string>
  cancelDownload: (modelName: string) => void
  initialize: (config: Omit<TTSConfig, 'modelDir'>) => Promise<void>
  synthesize: (text: string, outputPath: string) => Promise<void>
  release: () => void
  deleteModel: () => Promise<void>
}

export function useSherpaTTSEngine(): UseSherpaTTSEngineReturn {
  const modelHook = useSherpaModel()
  const ttsHook = useSherpaTTS()
  const [modelDir, setModelDir] = useState<string | null>(null)

  const downloadModel = useCallback(
    async (url: string, modelName: string): Promise<string> => {
      const dir = await modelHook.download(url, modelName, 'tts')
      setModelDir(dir)
      return dir
    },
    [modelHook.download]
  )

  const cancelDownload = useCallback(
    (modelName: string) => {
      modelHook.cancelDownload(modelName)
    },
    [modelHook.cancelDownload]
  )

  const initialize = useCallback(
    async (config: Omit<TTSConfig, 'modelDir'>): Promise<void> => {
      if (!modelDir) {
        throw new Error('Model not downloaded yet. Call downloadModel() first.')
      }
      await ttsHook.initialize({ ...config, modelDir })
    },
    [modelDir, ttsHook.initialize]
  )

  const synthesize = useCallback(
    async (text: string, outputPath: string): Promise<void> => {
      await ttsHook.synthesize(text, outputPath)
    },
    [ttsHook.synthesize]
  )

  const release = useCallback(() => {
    ttsHook.release()
  }, [ttsHook.release])

  const deleteModel = useCallback(async (): Promise<void> => {
    if (!modelDir) return
    ttsHook.release()
    await modelHook.deleteModel(modelDir)
    setModelDir(null)
  }, [modelDir, modelHook.deleteModel, ttsHook.release])

  return {
    model: {
      status: modelHook.status,
      progress: modelHook.progress,
      error: modelHook.error,
      modelSize: modelHook.modelSize,
    },
    isInitialized: ttsHook.isInitialized,
    isSynthesizing: ttsHook.isSynthesizing,
    outputPath: ttsHook.outputPath,
    error: ttsHook.error,
    downloadModel,
    cancelDownload,
    initialize,
    synthesize,
    release,
    deleteModel,
  }
}
