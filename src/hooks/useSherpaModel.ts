import { useState, useCallback } from 'react'
import {
  SherpaModelManager,
  type ModelStatus,
  type ModelDownloadProgress,
} from '../model/SherpaModelManager'

interface UseSherpaModelReturn {
  status: ModelStatus
  progress: number
  error: string | null
  download: (url: string, modelName: string) => Promise<string>
  checkReady: (modelDir: string, type?: 'asr' | 'tts') => Promise<boolean>
  deleteModel: (modelDir: string) => Promise<void>
  modelSize: number | null
}

export function useSherpaModel(): UseSherpaModelReturn {
  const [status, setStatus] = useState<ModelStatus>('idle')
  const [progress, setProgress] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const [modelSize, setModelSize] = useState<number | null>(null)

  const download = useCallback(
    async (url: string, modelName: string): Promise<string> => {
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
          }
        )

        const size = await SherpaModelManager.getModelSize(modelDir)
        setModelSize(size)
        setStatus('ready')
        return modelDir
      } catch (e) {
        const message = e instanceof Error ? e.message : 'Unknown error'
        setError(message)
        setStatus('error')
        throw e
      }
    },
    []
  )

  const checkReady = useCallback(
    async (modelDir: string, type: 'asr' | 'tts' = 'asr'): Promise<boolean> => {
      const ready = await SherpaModelManager.isModelReady(modelDir, type)
      if (ready) {
        setStatus('ready')
        const size = await SherpaModelManager.getModelSize(modelDir)
        setModelSize(size)
      }
      return ready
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
    checkReady,
    deleteModel: deleteModelFn,
    modelSize,
  }
}
