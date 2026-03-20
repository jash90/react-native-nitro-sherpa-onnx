import type { HybridObject } from 'react-native-nitro-modules'

/**
 * 0 = greedy_search
 * 1 = modified_beam_search
 */
export enum DecodingMethod {
  GREEDY_SEARCH = 0,
  MODIFIED_BEAM_SEARCH = 1,
}

export interface ASRConfig {
  modelDir: string
  numThreads: number
  decodingMethod: DecodingMethod
}

export interface SherpaASR
  extends HybridObject<{ ios: 'c++'; android: 'c++' }> {
  initialize(config: ASRConfig): Promise<void>
  transcribeFile(audioPath: string): Promise<string>
  startStreaming(): void
  feedAudioChunk(samples: ArrayBuffer): void
  stopStreaming(): Promise<string>
  readonly isInitialized: boolean
  release(): void
}
