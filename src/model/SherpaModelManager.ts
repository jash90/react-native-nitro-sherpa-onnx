import { Platform } from 'react-native'
import { NitroModules } from 'react-native-nitro-modules'
import type { SherpaUtils } from '../specs/SherpaUtils.nitro'

// Custom error types for granular error handling
export class SherpaDownloadError extends Error {
  readonly statusCode: number
  readonly url: string

  constructor(statusCode: number, url: string) {
    super(`Download failed with status ${statusCode} from ${url}`)
    this.name = 'SherpaDownloadError'
    this.statusCode = statusCode
    this.url = url
  }
}

export class SherpaExtractionError extends Error {
  readonly cause: unknown

  constructor(message: string, cause?: unknown) {
    super(`Model extraction failed: ${message}`)
    this.name = 'SherpaExtractionError'
    this.cause = cause
  }
}

export class SherpaModelNotReadyError extends Error {
  readonly foundFiles: string[]
  readonly requiredFiles: string[]
  readonly modelDir: string

  constructor(modelDir: string, foundFiles: string[], requiredFiles: string[]) {
    super(
      `Model extraction completed but required files are missing.\n` +
      `Directory: ${modelDir}\n` +
      `Found: ${foundFiles.join(', ') || '(empty)'}\n` +
      `Required: ${requiredFiles.join(', ')}`
    )
    this.name = 'SherpaModelNotReadyError'
    this.modelDir = modelDir
    this.foundFiles = foundFiles
    this.requiredFiles = requiredFiles
  }
}

export class SherpaDownloadCancelledError extends Error {
  readonly modelName: string

  constructor(modelName: string) {
    super(`Download of model "${modelName}" was cancelled`)
    this.name = 'SherpaDownloadCancelledError'
    this.modelName = modelName
  }
}

export type ModelStatus =
  | 'idle'
  | 'downloading'
  | 'extracting'
  | 'ready'
  | 'error'

export interface ModelDownloadProgress {
  status: ModelStatus
  bytesDownloaded: number
  bytesTotal: number
  progress: number // 0-1
}

const REQUIRED_FILES_ASR = ['tokens.txt', 'encoder.onnx', 'decoder.onnx', 'joiner.onnx']
const REQUIRED_FILES_TTS = ['model.onnx', 'tokens.txt']

// Canonical name mappings for ASR model files
const ASR_RENAME_PATTERNS: Array<{ pattern: RegExp; target: string }> = [
  { pattern: /encoder[^/]*\.onnx$/i, target: 'encoder.onnx' },
  { pattern: /decoder[^/]*\.onnx$/i, target: 'decoder.onnx' },
  { pattern: /joiner[^/]*\.onnx$/i, target: 'joiner.onnx' },
]

// Active download jobs — maps modelName to the RNFS job and a JS-side cancel signal.
// The signal is needed because on iOS RNFS's stopDownload() can leave the download
// promise unsettled (cancelByProducingResumeData without a resumable callback).
const activeDownloads = new Map<string, { jobId: number; cancel: () => void }>()

// Lazy-loaded dependencies — user must have these installed
let RNFS: typeof import('react-native-fs')

function getRNFS() {
  if (!RNFS) {
    try {
      RNFS = require('react-native-fs')
    } catch {
      throw new Error(
        'react-native-fs is required for SherpaModelManager. Install it with: npm install react-native-fs'
      )
    }
  }
  return RNFS
}

function getBaseDir(): string {
  const fs = getRNFS()
  return Platform.OS === 'ios' ? fs.LibraryDirectoryPath : fs.DocumentDirectoryPath
}

// Lazy-loaded native utils for archive extraction
let sherpaUtils: SherpaUtils | null = null

function getSherpaUtils(): SherpaUtils {
  if (!sherpaUtils) {
    sherpaUtils = NitroModules.createHybridObject<SherpaUtils>('SherpaUtils')
  }
  return sherpaUtils
}

/**
 * Normalize model files by renaming versioned filenames to canonical names.
 * e.g. `encoder-epoch-99-avg-1.onnx` → `encoder.onnx`
 */
async function normalizeModelFiles(
  dir: string,
  type: 'asr' | 'tts'
): Promise<void> {
  const fs = getRNFS()
  const items = await fs.readDir(dir)

  if (type === 'asr') {
    for (const rule of ASR_RENAME_PATTERNS) {
      // Skip if canonical name already exists
      if (items.some((f) => f.name === rule.target)) continue

      const match = items.find(
        (f) => f.isFile() && rule.pattern.test(f.name) && f.name !== rule.target
      )
      if (match) {
        await fs.moveFile(match.path, `${dir}/${rule.target}`)
      }
    }
  } else {
    // TTS: if model.onnx doesn't exist, rename the largest .onnx file
    if (items.some((f) => f.name === 'model.onnx')) return

    const onnxFiles = items.filter(
      (f) => f.isFile() && f.name.endsWith('.onnx')
    )
    if (onnxFiles.length === 1) {
      await fs.moveFile(onnxFiles[0]!.path, `${dir}/model.onnx`)
    } else if (onnxFiles.length > 1) {
      // Pick the largest .onnx file
      const sorted = onnxFiles.sort((a, b) => b.size - a.size)
      await fs.moveFile(sorted[0]!.path, `${dir}/model.onnx`)
    }
  }
}

/**
 * Infer model type from URL.
 */
function inferModelType(url: string): 'asr' | 'tts' {
  const lower = url.toLowerCase()
  if (lower.includes('tts') || lower.includes('vits') || lower.includes('piper')) {
    return 'tts'
  }
  return 'asr'
}

export const SherpaModelManager = {
  async downloadAndExtractModel(
    url: string,
    modelName: string,
    onProgress?: (progress: ModelDownloadProgress) => void,
    modelType?: 'asr' | 'tts'
  ): Promise<string> {
    const fs = getRNFS()
    const baseModelsDir = `${getBaseDir()}/sherpa-models`
    const modelDir = `${baseModelsDir}/${modelName}`

    const resolvedModelType = modelType ?? inferModelType(url)

    // Check cache — if model is already downloaded and valid, return immediately
    if (await fs.exists(modelDir)) {
      const result = await SherpaModelManager.isModelReady(modelDir, resolvedModelType)
      if (result.ready) {
        onProgress?.({
          status: 'ready',
          bytesDownloaded: 0,
          bytesTotal: 0,
          progress: 1,
        })
        return result.resolvedDir
      }
    }

    const archivePath = `${baseModelsDir}/${modelName}.tar.bz2`

    // Create base directory
    try {
      await fs.mkdir(baseModelsDir)
    } catch {
      // Directory may already exist — that's fine
    }

    // Report downloading
    onProgress?.({
      status: 'downloading',
      bytesDownloaded: 0,
      bytesTotal: 0,
      progress: 0,
    })

    // Download archive — use `begin` callback to capture real contentLength
    // (GitHub releases return contentLength=0 in progress callbacks due to 302 redirect)
    let totalBytes = 0
    const { jobId, promise } = fs.downloadFile({
      fromUrl: url,
      toFile: archivePath,
      progressInterval: 500,
      begin: (res) => {
        totalBytes = res.contentLength
      },
      progress: (res) => {
        const total = res.contentLength > 0 ? res.contentLength : totalBytes
        onProgress?.({
          status: 'downloading',
          bytesDownloaded: res.bytesWritten,
          bytesTotal: total,
          progress: total > 0 ? res.bytesWritten / total : 0,
        })
      },
    })

    let cancel!: () => void
    const cancelled = new Promise<never>((_, reject) => {
      cancel = () => reject(new SherpaDownloadCancelledError(modelName))
    })
    activeDownloads.set(modelName, { jobId, cancel })

    let result: Awaited<typeof promise>
    try {
      result = await Promise.race([promise, cancelled])
    } catch (e) {
      if (e instanceof SherpaDownloadCancelledError) {
        await removeIfExists(archivePath)
      }
      throw e
    } finally {
      if (activeDownloads.get(modelName)?.jobId === jobId) {
        activeDownloads.delete(modelName)
      }
    }

    if (result.statusCode !== 200) {
      // Cleanup failed download
      if (await fs.exists(archivePath)) {
        await fs.unlink(archivePath)
      }
      throw new SherpaDownloadError(result.statusCode, url)
    }

    // Extract archive using native libarchive
    onProgress?.({
      status: 'extracting',
      bytesDownloaded: result.bytesWritten,
      bytesTotal: result.bytesWritten,
      progress: 1,
    })

    try {
      const utils = getSherpaUtils()
      await utils.extractTarBz2(archivePath, baseModelsDir)
    } catch (e) {
      // Cleanup on extraction failure
      if (await fs.exists(archivePath)) {
        await fs.unlink(archivePath)
      }
      const msg = e instanceof Error ? e.message : 'Unknown extraction error'
      throw new SherpaExtractionError(msg, e)
    }

    // Cleanup archive after successful extraction
    if (await fs.exists(archivePath)) {
      await fs.unlink(archivePath)
    }

    // The tar.bz2 archive may contain a top-level directory with a different name
    // than modelName. Try to find the extracted directory.
    let actualModelDir = modelDir

    // If modelDir doesn't exist, scan baseModelsDir for newly created directories
    if (!(await fs.exists(modelDir))) {
      const items = await fs.readDir(baseModelsDir)
      // Look for a directory that could be the extracted model
      const candidates = items.filter(
        (item) => item.isDirectory() && item.name !== modelName
      )
      if (candidates.length > 0) {
        // Use the most recently modified directory
        const sorted = candidates.sort((a, b) => {
          const timeA = a.mtime ? a.mtime.getTime() : 0
          const timeB = b.mtime ? b.mtime.getTime() : 0
          return timeB - timeA
        })

        // Rename the extracted directory to the expected modelName
        const extractedDir = sorted[0]!.path
        try {
          await fs.moveFile(extractedDir, modelDir)
          actualModelDir = modelDir
        } catch {
          // If rename fails, just use the extracted dir as-is
          actualModelDir = extractedDir
        }
      }
    }

    // Normalize model files (rename versioned names → canonical names)
    await normalizeModelFiles(actualModelDir, resolvedModelType)

    const isReady = await SherpaModelManager.isModelReady(actualModelDir, resolvedModelType)
    if (!isReady.ready) {
      // Check subdirectories — some archives have nested structure
      const items = await fs.readDir(actualModelDir)
      let found = false
      for (const item of items) {
        if (item.isDirectory()) {
          await normalizeModelFiles(item.path, resolvedModelType)
          const subReady = await SherpaModelManager.isModelReady(item.path, resolvedModelType)
          if (subReady.ready) {
            actualModelDir = subReady.resolvedDir
            found = true
            break
          }
        }
      }

      if (!found) {
        // List actual files for better error messages
        const allItems = await fs.readDir(actualModelDir)
        const fileNames = allItems.map((f) => f.name)
        const required = resolvedModelType === 'asr' ? REQUIRED_FILES_ASR : REQUIRED_FILES_TTS
        throw new SherpaModelNotReadyError(actualModelDir, fileNames, required)
      }
    } else {
      actualModelDir = isReady.resolvedDir
    }

    onProgress?.({
      status: 'ready',
      bytesDownloaded: result.bytesWritten,
      bytesTotal: result.bytesWritten,
      progress: 1,
    })

    return actualModelDir
  },

  /**
   * Check if a model directory has all required files with non-zero size.
   * Scans one level of subdirectories if files not found directly.
   */
  async isModelReady(
    modelDir: string,
    type: 'asr' | 'tts' = 'asr'
  ): Promise<{ ready: boolean; resolvedDir: string }> {
    const fs = getRNFS()
    const requiredFiles =
      type === 'asr' ? REQUIRED_FILES_ASR : REQUIRED_FILES_TTS

    // Check files directly in modelDir (using stat for size validation)
    const directCheck = await checkFilesInDir(fs, modelDir, requiredFiles)
    if (directCheck) {
      return { ready: true, resolvedDir: modelDir }
    }

    // Scan one level of subdirectories
    try {
      const items = await fs.readDir(modelDir)
      const subdirs = items.filter((item) => item.isDirectory())

      const results = await Promise.all(
        subdirs.map(async (subdir) => {
          const ok = await checkFilesInDir(fs, subdir.path, requiredFiles)
          return ok ? subdir.path : null
        })
      )

      const found = results.find((r) => r !== null)
      if (found) {
        return { ready: true, resolvedDir: found }
      }
    } catch {
      // readDir may fail if modelDir doesn't exist
    }

    return { ready: false, resolvedDir: modelDir }
  },

  /**
   * Cancel an in-progress download.
   */
  cancelDownload(modelName: string): boolean {
    const fs = getRNFS()
    const job = activeDownloads.get(modelName)
    if (job) {
      activeDownloads.delete(modelName)
      job.cancel()
      fs.stopDownload(job.jobId)
      return true
    }
    return false
  },

  async deleteModel(modelDir: string): Promise<void> {
    const fs = getRNFS()
    if (await fs.exists(modelDir)) {
      await fs.unlink(modelDir)
    }
  },

  async getModelSize(modelDir: string, _depth = 0): Promise<number> {
    if (_depth > 10) return 0

    const fs = getRNFS()
    if (!(await fs.exists(modelDir))) return 0

    const items = await fs.readDir(modelDir)
    let total = 0
    for (const item of items) {
      if (item.isFile()) {
        total += item.size
      } else if (item.isDirectory()) {
        total += await SherpaModelManager.getModelSize(item.path, _depth + 1)
      }
    }
    return total
  },

  getModelPath(modelName: string): string {
    return `${getBaseDir()}/sherpa-models/${modelName}`
  },
}

async function removeIfExists(path: string): Promise<void> {
  const fs = getRNFS()
  try {
    if (await fs.exists(path)) {
      await fs.unlink(path)
    }
  } catch {
    // Best-effort cleanup
  }
}

/**
 * Check that all required files exist in a directory with non-zero size.
 */
async function checkFilesInDir(
  fs: typeof import('react-native-fs'),
  dir: string,
  requiredFiles: string[]
): Promise<boolean> {
  try {
    const results = await Promise.all(
      requiredFiles.map(async (file) => {
        const filePath = `${dir}/${file}`
        try {
          const info = await fs.stat(filePath)
          return info.size > 0
        } catch {
          return false
        }
      })
    )
    return results.every(Boolean)
  } catch {
    return false
  }
}
