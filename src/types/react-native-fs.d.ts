declare module 'react-native-fs' {
  interface DownloadProgressCallbackResult {
    jobId: number
    contentLength: number
    bytesWritten: number
  }

  interface DownloadBeginCallbackResult {
    jobId: number
    statusCode: number
    contentLength: number
    headers: Record<string, string>
  }

  interface DownloadFileOptions {
    fromUrl: string
    toFile: string
    progressInterval?: number
    begin?: (res: DownloadBeginCallbackResult) => void
    progress?: (res: DownloadProgressCallbackResult) => void
  }

  interface DownloadResult {
    jobId: number
    statusCode: number
    bytesWritten: number
  }

  interface StatResult {
    name: string
    path: string
    size: number
    mode: number
    ctime: number
    mtime: number
    isFile: () => boolean
    isDirectory: () => boolean
  }

  export const DocumentDirectoryPath: string
  export const LibraryDirectoryPath: string
  export const CachesDirectoryPath: string
  export const TemporaryDirectoryPath: string

  export function mkdir(filepath: string, options?: object): Promise<void>
  export function exists(filepath: string): Promise<boolean>
  export function stat(filepath: string): Promise<StatResult>
  export function readDir(dirpath: string): Promise<Array<{ name: string; path: string; size: number; mtime?: Date; isFile: () => boolean; isDirectory: () => boolean }>>
  export function unlink(filepath: string): Promise<void>
  export function moveFile(filepath: string, destPath: string): Promise<void>
  export function downloadFile(options: DownloadFileOptions): { jobId: number; promise: Promise<DownloadResult> }
  export function stopDownload(jobId: number): void
}
