import AVFoundation
import ExpoModulesCore
import Photos

public class CleanVideoModule: Module {
  private var folder: URL {
    FileManager.default.temporaryDirectory.appendingPathComponent("clean-videos", isDirectory: true)
  }

  public func definition() -> ModuleDefinition {
    Name("CleanVideo")

    OnCreate {
      // Left behind if the app was closed in the middle of posting.
      try? FileManager.default.removeItem(at: self.folder)
    }

    AsyncFunction("cleanVideo") { (uri: String, start: Double, end: Double) async throws -> String in
      let asset = try await findVideo(uri)
      try FileManager.default.createDirectory(at: self.folder, withIntermediateDirectories: true)
      let file = self.folder.appendingPathComponent(UUID().uuidString).appendingPathExtension("mp4")
      try await cleanVideo(asset, from: start, to: end, savedAs: file)
      return file.absoluteString
    }
  }
}

private func findVideo(_ uri: String) async throws -> AVAsset {
  guard uri.hasPrefix("ph://") else {
    guard let url = URL(string: uri), url.isFileURL else { throw CleanVideoError.notFound }
    return AVURLAsset(url: url)
  }

  let id = String(uri.dropFirst("ph://".count))
  guard let photo = PHAsset.fetchAssets(withLocalIdentifiers: [id], options: nil).firstObject else {
    throw CleanVideoError.notFound
  }
  let options = PHVideoRequestOptions()
  options.deliveryMode = .highQualityFormat
  // A video kept in iCloud is downloaded first.
  options.isNetworkAccessAllowed = true
  return try await withCheckedThrowingContinuation { continuation in
    PHImageManager.default().requestAVAsset(forVideo: photo, options: options) { asset, _, _ in
      if let asset {
        continuation.resume(returning: asset)
      } else {
        continuation.resume(throwing: CleanVideoError.notFound)
      }
    }
  }
}
