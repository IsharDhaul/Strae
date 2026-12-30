// Trims a video and leaves out everything but its picture and sound. iPhones keep the location in two
// places: the file's own details, and a hidden track beside the picture. So only the picture and sound
// are copied into the new file, which is then opened again to check. Cutting without encoding again
// would be faster, but it can leave the trimmed-off part inside the file.
//
// No Expo in here, so pipeline/video/clean-video.test.ts can run it on a Mac.

import AVFoundation

enum CleanVideoError: LocalizedError {
  case notFound, nothingToKeep, notSaved, detailsLeft

  // These can end up in a log, so they never say which video it was.
  var errorDescription: String? {
    switch self {
    case .notFound: return "The video could not be opened"
    case .nothingToKeep: return "There is no video between the two ends of the trim"
    case .notSaved: return "The trimmed video could not be saved"
    case .detailsLeft: return "Personal details were still in the trimmed video"
    }
  }
}

func cleanVideo(_ asset: AVAsset, from start: Double, to end: Double, savedAs file: URL) async throws {
  do {
    try await export(asset, from: start, to: end, savedAs: file)
    guard try await hasOnlyPictureAndSound(file) else { throw CleanVideoError.detailsLeft }
  } catch {
    try? FileManager.default.removeItem(at: file)
    throw error
  }
}

private func export(_ asset: AVAsset, from start: Double, to end: Double, savedAs file: URL) async throws {
  guard let picture = try await asset.loadTracks(withMediaType: .video).first else { throw CleanVideoError.notFound }
  let wanted = CMTimeRange(
    start: CMTime(seconds: start, preferredTimescale: 600), end: CMTime(seconds: end, preferredTimescale: 600))
  let kept = try await picture.load(.timeRange).intersection(wanted)
  guard kept.duration.seconds > 0 else { throw CleanVideoError.nothingToKeep }

  let composition = AVMutableComposition()
  guard let newPicture = composition.addMutableTrack(withMediaType: .video, preferredTrackID: kCMPersistentTrackID_Invalid)
  else { throw CleanVideoError.notSaved }
  try newPicture.insertTimeRange(kept, of: picture, at: .zero)

  for sound in try await asset.loadTracks(withMediaType: .audio) {
    // Newer iPhones add a second, spatial copy of the sound that is switched off.
    let (isEnabled, range) = try await sound.load(.isEnabled, .timeRange)
    let part = range.intersection(kept)
    guard isEnabled, part.duration.seconds > 0 else { continue }
    guard let newSound = composition.addMutableTrack(withMediaType: .audio, preferredTrackID: kCMPersistentTrackID_Invalid)
    else { throw CleanVideoError.notSaved }
    try newSound.insertTimeRange(part, of: sound, at: part.start - kept.start)
  }

  guard let session = AVAssetExportSession(asset: composition, presetName: AVAssetExportPresetHighestQuality) else {
    throw CleanVideoError.notSaved
  }
  session.videoComposition = try await upright(picture, in: newPicture, for: kept.duration)
  session.outputURL = file
  session.outputFileType = .mp4
  session.shouldOptimizeForNetworkUse = true
  session.metadata = []
  session.metadataItemFilter = .forSharing()
  await session.export()
  guard session.status == .completed else { throw session.error ?? CleanVideoError.notSaved }
}

/// Turns the picture the way it is meant to be seen, at 1080p or less, in the colors every screen can show.
private func upright(_ picture: AVAssetTrack, in track: AVCompositionTrack, for duration: CMTime) async throws
  -> AVVideoComposition
{
  let (size, turn, rate) = try await picture.load(.naturalSize, .preferredTransform, .nominalFrameRate)
  let seen = CGRect(origin: .zero, size: size).applying(turn)
  let scale = min(1, 1920 / max(seen.width, seen.height), 1080 / min(seen.width, seen.height))
  // Video encoders need even numbers.
  let even = { (length: CGFloat) in max(2, (length * scale / 2).rounded() * 2) }

  let layer = AVMutableVideoCompositionLayerInstruction(assetTrack: track)
  layer.setTransform(
    turn
      .concatenating(CGAffineTransform(translationX: -seen.minX, y: -seen.minY))
      .concatenating(CGAffineTransform(scaleX: even(seen.width) / seen.width, y: even(seen.height) / seen.height)),
    at: .zero)
  let instruction = AVMutableVideoCompositionInstruction()
  instruction.timeRange = CMTimeRange(start: .zero, duration: duration)
  instruction.layerInstructions = [layer]

  let result = AVMutableVideoComposition()
  result.instructions = [instruction]
  result.renderSize = CGSize(width: even(seen.width), height: even(seen.height))
  result.frameDuration = CMTime(seconds: 1 / Double(rate > 0 ? min(rate, 60) : 30), preferredTimescale: 60_000)
  // iPhones film in HDR. Without these, its colors would come out pale.
  result.colorPrimaries = AVVideoColorPrimaries_ITU_R_709_2
  result.colorTransferFunction = AVVideoTransferFunction_ITU_R_709_2
  result.colorYCbCrMatrix = AVVideoYCbCrMatrix_ITU_R_709_2
  return result
}

func hasOnlyPictureAndSound(_ file: URL) async throws -> Bool {
  let asset = AVURLAsset(url: file)
  var details = try await asset.load(.metadata)
  for format in try await asset.load(.availableMetadataFormats) {
    details += try await asset.loadMetadata(for: format)
  }
  let tracks = try await asset.load(.tracks)
  for track in tracks {
    details += try await track.load(.metadata)
  }
  return details.isEmpty && !tracks.isEmpty && tracks.allSatisfy { $0.mediaType == .video || $0.mediaType == .audio }
}
