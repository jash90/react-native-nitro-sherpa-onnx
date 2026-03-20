#include "HybridSherpaUtils.hpp"
#include <NitroModules/Promise.hpp>
#include <stdexcept>
#include <string>
#include <sys/stat.h>
#include <archive.h>
#include <archive_entry.h>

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

std::shared_ptr<Promise<void>> HybridSherpaUtils::extractTarBz2(
    const std::string& archivePath, const std::string& destDir) {
  return Promise<void>::async([archivePath, destDir]() {
    struct archive* a = archive_read_new();
    if (!a) {
      throw std::runtime_error("Failed to create archive reader");
    }

    archive_read_support_filter_bzip2(a);
    archive_read_support_filter_gzip(a);
    archive_read_support_filter_xz(a);
    archive_read_support_format_tar(a);
    archive_read_support_format_zip(a);

    int r = archive_read_open_filename(a, archivePath.c_str(), 10240);
    if (r != ARCHIVE_OK) {
      std::string err = "Failed to open archive: ";
      err += archive_error_string(a);
      archive_read_free(a);
      throw std::runtime_error(err);
    }

    struct archive_entry* entry;
    while (archive_read_next_header(a, &entry) == ARCHIVE_OK) {
      const char* entryPath = archive_entry_pathname(entry);
      if (!entryPath) {
        archive_read_data_skip(a);
        continue;
      }

      std::string fullPath = destDir + "/" + std::string(entryPath);

      mode_t type = archive_entry_filetype(entry);

      if (type == AE_IFDIR) {
        mkdirRecursive(fullPath);
        archive_read_data_skip(a);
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
          archive_read_data_skip(a);
          continue;
        }

        const void* buff;
        size_t size;
        la_int64_t offset;

        while (archive_read_data_block(a, &buff, &size, &offset) == ARCHIVE_OK) {
          fwrite(buff, 1, size, f);
        }

        fclose(f);
      } else {
        archive_read_data_skip(a);
      }
    }

    archive_read_close(a);
    archive_read_free(a);
  });
}

} // namespace margelo::nitro::sherpaonnx
