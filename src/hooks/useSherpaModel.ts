import { useState, useCallback } from 'react'
import {
  SherpaModelManager,
  SherpaDownloadCancelledError,
  type ModelStatus,
  type ModelDownloadProgress,
} from '../model/SherpaModelManager'

interface UseSherpaModelReturn {
  status: ModelStatus
  progress: number
  error: string | null
  download: (url: string, modelName: string, modelType?: 'asr' | 'tts') => Promise<string>
  cancelDownload: (modelName: string) => void
  checkReady: (modelDir: string, type?: 'asr' | 'tts') => Promise<{ ready: boolean; resolvedDir: string }>
  deleteModel: (modelDir: string) => Promise<void>
  modelSize: number | null
}

export function useSherpaModel(): UseSherpaModelReturn {
  const [status, setStatus] = useState<ModelStatus>('idle')
  const [progress, setProgress] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const [modelSize, setModelSize] = useState<number | null>(null)

  const download = useCallback(
    async (url: string, modelName: string, modelType?: 'asr' | 'tts'): Promise<string> => {
      setError(null)
      setProgress(0)
      setStatus('downloading')

      try {
        const modelDir = await SherpaModelManager.downloadAndExtractModel(
          url,
          modelName,
          (p: ModelDownloadProgress) => {
            setStatus(p.status)
            setProgress(p.progress)
          },
          modelType
        )

        const size = await SherpaModelManager.getModelSize(modelDir)
        setModelSize(size)
        setStatus('ready')
        return modelDir
      } catch (e) {
        setProgress(0)
        if (e instanceof SherpaDownloadCancelledError) {
          setError(null)
          setStatus('idle')
        } else {
          setError(e instanceof Error ? e.message : 'Unknown error')
          setStatus('error')
        }
        throw e
      }
    },
    []
  )

  const cancelDownload = useCallback((modelName: string) => {
    // Only reset state when a download was actually stopped
    if (SherpaModelManager.cancelDownload(modelName)) {
      setStatus('idle')
      setProgress(0)
      setError(null)
    }
  }, [])

  const checkReady = useCallback(
    async (modelDir: string, type: 'asr' | 'tts' = 'asr') => {
      const result = await SherpaModelManager.isModelReady(modelDir, type)
      if (result.ready) {
        setStatus('ready')
        const size = await SherpaModelManager.getModelSize(result.resolvedDir)
        setModelSize(size)
      }
      return result
    },
    []
  )

  const deleteModelFn = useCallback(async (modelDir: string): Promise<void> => {
    await SherpaModelManager.deleteModel(modelDir)
    setStatus('idle')
    setModelSize(null)
  }, [])

  return {
    status,
    progress,
    error,
    download,
    cancelDownload,
    checkReady,
    deleteModel: deleteModelFn,
    modelSize,
  }
}
