import { useCallback, useRef } from 'react'
import { useSherpaModel } from './useSherpaModel'
import { useSherpaASR } from './useSherpaASR'
import type { ModelStatus } from '../model/SherpaModelManager'
import type { ASRConfig } from '../specs/SherpaASR.nitro'

export interface UseSherpaASREngineReturn {
  model: {
    status: ModelStatus
    progress: number
    error: string | null
    modelSize: number | null
  }
  isInitialized: boolean
  isStreaming: boolean
  transcript: string
  error: string | null
  downloadModel: (url: string, modelName: string) => Promise<string>
  cancelDownload: (modelName: string) => void
  initialize: (config: Omit<ASRConfig, 'modelDir'>) => Promise<void>
  transcribeFile: (audioPath: string) => Promise<string>
  startStreaming: () => void
  feedAudioChunk: (samples: ArrayBuffer) => void
  stopStreaming: () => Promise<string>
  release: () => void
  deleteModel: () => Promise<void>
}

export function useSherpaASREngine(): UseSherpaASREngineReturn {
  const modelHook = useSherpaModel()
  const asrHook = useSherpaASR()
  // A ref (not state) so callbacks captured before a re-render still see the dir
  // (e.g. `await downloadModel(); await initialize()` in one handler)
  const modelDirRef = useRef<string | null>(null)

  const downloadModel = useCallback(
    async (url: string, modelName: string): Promise<string> => {
      const dir = await modelHook.download(url, modelName, 'asr')
      modelDirRef.current = dir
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
    async (config: Omit<ASRConfig, 'modelDir'>): Promise<void> => {
      const modelDir = modelDirRef.current
      if (!modelDir) {
        throw new Error('Model not downloaded yet. Call downloadModel() first.')
      }
      await asrHook.initialize({ ...config, modelDir })
    },
    [asrHook.initialize]
  )

  const transcribeFile = useCallback(
    async (audioPath: string): Promise<string> => {
      return asrHook.transcribeFile(audioPath)
    },
    [asrHook.transcribeFile]
  )

  const startStreaming = useCallback(() => {
    asrHook.startStreaming()
  }, [asrHook.startStreaming])

  const feedAudioChunk = useCallback(
    (samples: ArrayBuffer) => {
      asrHook.feedAudioChunk(samples)
    },
    [asrHook.feedAudioChunk]
  )

  const stopStreaming = useCallback(async (): Promise<string> => {
    return asrHook.stopStreaming()
  }, [asrHook.stopStreaming])

  const release = useCallback(() => {
    asrHook.release()
  }, [asrHook.release])

  const deleteModel = useCallback(async (): Promise<void> => {
    const modelDir = modelDirRef.current
    if (!modelDir) return
    asrHook.release()
    await modelHook.deleteModel(modelDir)
    modelDirRef.current = null
  }, [modelHook.deleteModel, asrHook.release])

  return {
    model: {
      status: modelHook.status,
      progress: modelHook.progress,
      error: modelHook.error,
      modelSize: modelHook.modelSize,
    },
    isInitialized: asrHook.isInitialized,
    isStreaming: asrHook.isStreaming,
    transcript: asrHook.transcript,
    error: asrHook.error,
    downloadModel,
    cancelDownload,
    initialize,
    transcribeFile,
    startStreaming,
    feedAudioChunk,
    stopStreaming,
    release,
    deleteModel,
  }
}
