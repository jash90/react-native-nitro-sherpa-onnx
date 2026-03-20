import type { HybridObject } from 'react-native-nitro-modules'

export interface SherpaUtils
  extends HybridObject<{ ios: 'c++'; android: 'c++' }> {
  extractTarBz2(archivePath: string, destDir: string): Promise<void>
}
