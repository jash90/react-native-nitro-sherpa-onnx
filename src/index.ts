// Specs / Types
export { DecodingMethod } from './specs/SherpaASR.nitro'
export type { SherpaASR, ASRConfig } from './specs/SherpaASR.nitro'
export type { SherpaTTS, TTSConfig } from './specs/SherpaTTS.nitro'
export type { SherpaUtils } from './specs/SherpaUtils.nitro'

// Model management
export {
  SherpaModelManager,
  SherpaDownloadError,
  SherpaDownloadCancelledError,
  SherpaExtractionError,
  SherpaModelNotReadyError,
  type ModelStatus,
  type ModelDownloadProgress,
} from './model/SherpaModelManager'

// Hooks
export { useSherpaModel } from './hooks/useSherpaModel'
export { useSherpaASR } from './hooks/useSherpaASR'
export { useSherpaTTS } from './hooks/useSherpaTTS'

// Unified engine hooks
export { useSherpaTTSEngine } from './hooks/useSherpaTTSEngine'
export type { UseSherpaTTSEngineReturn } from './hooks/useSherpaTTSEngine'
export { useSherpaASREngine } from './hooks/useSherpaASREngine'
export type { UseSherpaASREngineReturn } from './hooks/useSherpaASREngine'
