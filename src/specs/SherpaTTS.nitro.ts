import type { HybridObject } from 'react-native-nitro-modules'

export interface TTSConfig {
  modelDir: string
  numThreads: number
  noiseScale: number
  speedScale: number
}

export interface SherpaTTS
  extends HybridObject<{ ios: 'c++'; android: 'c++' }> {
  initialize(config: TTSConfig): Promise<void>
  synthesize(text: string, outputPath: string): Promise<void>
  readonly isInitialized: boolean
  release(): void
}
