#include "HybridSherpaUtils.hpp"
#include <NitroModules/Promise.hpp>
#include <stdexcept>
#include <string>
#include <sys/stat.h>
#include <archive.h>
#include <archive_entry.h>
#include <memory>
#include <cstdio>

namespace margelo::nitro::sherpaonnx {

static void mkdirRecursive(const std::string& path) {
  std::string current;
  for (size_t i = 0; i < path.size(); ++i) {
    current += path[i];
    if (path[i] == '/' || i == path.size() - 1) {
      mkdir(current.c_str(), 0755);
    }
  }
}

// Validate that an archive entry path is safe (no path traversal)
static bool isSafeEntryPath(const std::string& entryPath) {
  // Reject absolute paths
  if (!entryPath.empty() && entryPath[0] == '/') {
    return false;
  }
  // Reject paths containing ".." components
  size_t len = entryPath.size();
  for (size_t i = 0; i < len; ++i) {
    if (entryPath[i] == '.') {
      if (i + 1 < len && entryPath[i + 1] == '.') {
        // Check if ".." is a full path component
        bool atStart = (i == 0 || entryPath[i - 1] == '/');
        bool atEnd = (i + 2 >= len || entryPath[i + 2] == '/');
        if (atStart && atEnd) {
          return false;
        }
      }
    }
  }
  return true;
}

// RAII wrapper for libarchive reader
struct ArchiveDeleter {
  void operator()(struct archive* a) const {
    if (a) {
      archive_read_close(a);
      archive_read_free(a);
    }
  }
};
using UniqueArchive = std::unique_ptr<struct archive, ArchiveDeleter>;

std::shared_ptr<Promise<void>> HybridSherpaUtils::extractTarBz2(
    const std::string& archivePath, const std::string& destDir) {
  return Promise<void>::async([archivePath, destDir]() {
    struct archive* rawA = archive_read_new();
    if (!rawA) {
      throw std::runtime_error("Failed to create archive reader");
    }
    // RAII ensures cleanup on any code path (normal or exception)
    UniqueArchive a(rawA);

    archive_read_support_filter_bzip2(a.get());
    archive_read_support_filter_gzip(a.get());
    archive_read_support_filter_xz(a.get());
    archive_read_support_format_tar(a.get());
    archive_read_support_format_zip(a.get());

    int r = archive_read_open_filename(a.get(), archivePath.c_str(), 10240);
    if (r != ARCHIVE_OK) {
      std::string err = "Failed to open archive: ";
      err += archive_error_string(a.get());
      throw std::runtime_error(err);
    }

    struct archive_entry* entry;
    while (archive_read_next_header(a.get(), &entry) == ARCHIVE_OK) {
      const char* entryPathRaw = archive_entry_pathname(entry);
      if (!entryPathRaw) {
        archive_read_data_skip(a.get());
        continue;
      }

      std::string entryPath(entryPathRaw);

      // Path traversal protection: reject unsafe paths
      if (!isSafeEntryPath(entryPath)) {
        archive_read_data_skip(a.get());
        continue;
      }

      std::string fullPath = destDir + "/" + entryPath;

      mode_t type = archive_entry_filetype(entry);

      if (type == AE_IFDIR) {
        mkdirRecursive(fullPath);
        archive_read_data_skip(a.get());
        continue;
      }

      if (type == AE_IFREG) {
        // Ensure parent directory exists
        std::string parentDir = fullPath.substr(0, fullPath.find_last_of('/'));
        if (!parentDir.empty()) {
          mkdirRecursive(parentDir);
        }

        FILE* f = fopen(fullPath.c_str(), "wb");
        if (!f) {
          archive_read_data_skip(a.get());
          continue;
        }

        const void* buff;
        size_t size;
        la_int64_t offset;

        bool writeFailed = false;
        while (archive_read_data_block(a.get(), &buff, &size, &offset) == ARCHIVE_OK) {
          if (fwrite(buff, 1, size, f) != size) {
            writeFailed = true;
            break;
          }
        }

        fclose(f);
        if (writeFailed) {
          // Short write (e.g. disk full): never leave a truncated model file behind
          std::remove(fullPath.c_str());
          throw std::runtime_error("Failed to write extracted file: " + fullPath);
        }
      } else {
        archive_read_data_skip(a.get());
      }
    }
    // UniqueArchive RAII handles archive_read_close + archive_read_free
  });
}

} // namespace margelo::nitro::sherpaonnx
