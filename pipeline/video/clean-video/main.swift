// Makes test videos, cleans them with the app's own code, and says what is in a video. Only
// clean-video.test.ts runs it, on a Mac. The location in the test videos is made up: open sea.
//
//   make <kind> <file>, clean <from> <start> <end> <to>, look <file>

import AVFoundation
import CoreImage

let place = "+00.0000-030.0000+000.000/"
let seconds = 8
let framesPerSecond: Int32 = 30

struct Kind {
  var width = 1280, height = 720
  var isTurned = false, isHDR = false, hasSound = true
}
let kinds: [String: Kind] = [
  "landscape": Kind(),
  // The way an iPhone films upright: a sideways picture, and a note that says to turn it.
  "turned": Kind(isTurned: true),
  // The way most editing apps save an upright video.
  "upright": Kind(width: 1080, height: 1920),
  "hdr": Kind(width: 2560, height: 1440, isTurned: true, isHDR: true),
  "silent": Kind(hasSound: false),
]

func detail(_ id: AVMetadataIdentifier, _ value: String) -> AVMetadataItem {
  let item = AVMutableMetadataItem()
  item.identifier = id
  item.dataType = kCMMetadataBaseDataType_UTF8 as String
  item.value = value as NSString
  return item
}

func locationDetail() -> AVMetadataItem {
  let item = AVMutableMetadataItem()
  item.identifier = .quickTimeMetadataLocationISO6709
  item.dataType = kCMMetadataDataType_QuickTimeMetadataLocation_ISO6709 as String
  item.value = place as NSString
  return item
}

/// The first half of each row is red and the second is blue, so a wrong turn shows.
func frame(_ kind: Kind, from pool: CVPixelBufferPool) -> CVPixelBuffer {
  var made: CVPixelBuffer?
  CVPixelBufferPoolCreatePixelBuffer(nil, pool, &made)
  let buffer = made!
  CVPixelBufferLockBaseAddress(buffer, [])
  // Brightness, blue difference and red difference, in 10-bit HLG or 8-bit ordinary color.
  let halves = kind.isHDR ? [(400, 440, 700), (300, 720, 450)] : [(63, 102, 240), (32, 240, 118)]
  for row in 0..<kind.height {
    for column in 0..<kind.width {
      let half = halves[column < kind.width / 2 ? 0 : 1]
      func put(_ plane: Int, _ index: Int, _ line: Int, _ value: Int) {
        let start = CVPixelBufferGetBaseAddressOfPlane(buffer, plane)! + line * CVPixelBufferGetBytesPerRowOfPlane(buffer, plane)
        if kind.isHDR {
          start.assumingMemoryBound(to: UInt16.self)[index] = UInt16(value << 6)
        } else {
          start.assumingMemoryBound(to: UInt8.self)[index] = UInt8(value)
        }
      }
      put(0, column, row, half.0)
      if row % 2 == 0, column % 2 == 0 {
        put(1, column, row / 2, half.1)
        put(1, column + 1, row / 2, half.2)
      }
    }
  }
  CVPixelBufferUnlockBaseAddress(buffer, [])
  return buffer
}

func tone(_ second: Int) -> CMSampleBuffer {
  let rate = 44100
  var about = AudioStreamBasicDescription(
    mSampleRate: Double(rate), mFormatID: kAudioFormatLinearPCM,
    mFormatFlags: kAudioFormatFlagIsSignedInteger | kAudioFormatFlagIsPacked, mBytesPerPacket: 2, mFramesPerPacket: 1,
    mBytesPerFrame: 2, mChannelsPerFrame: 1, mBitsPerChannel: 16, mReserved: 0)
  var format: CMAudioFormatDescription?
  CMAudioFormatDescriptionCreate(
    allocator: nil, asbd: &about, layoutSize: 0, layout: nil, magicCookieSize: 0, magicCookie: nil, extensions: nil,
    formatDescriptionOut: &format)
  let samples = (0..<rate).map { Int16(12000 * sin(2 * .pi * 440 * Double($0) / Double(rate))) }
  var block: CMBlockBuffer?
  CMBlockBufferCreateWithMemoryBlock(
    allocator: nil, memoryBlock: nil, blockLength: rate * 2, blockAllocator: nil, customBlockSource: nil, offsetToData: 0,
    dataLength: rate * 2, flags: kCMBlockBufferAssureMemoryNowFlag, blockBufferOut: &block)
  CMBlockBufferReplaceDataBytes(with: samples, blockBuffer: block!, offsetIntoDestination: 0, dataLength: rate * 2)
  var sample: CMSampleBuffer?
  CMAudioSampleBufferCreateReadyWithPacketDescriptions(
    allocator: nil, dataBuffer: block!, formatDescription: format!, sampleCount: rate,
    presentationTimeStamp: CMTime(value: Int64(second), timescale: 1), packetDescriptions: nil, sampleBufferOut: &sample)
  return sample!
}

func make(_ kind: Kind, _ file: URL) async throws {
  let writer = try AVAssetWriter(outputURL: file, fileType: .mov)
  writer.metadata = [
    locationDetail(), detail(.quickTimeMetadataMake, "Sample Maker"), detail(.quickTimeMetadataModel, "Sample Model"),
    detail(.quickTimeMetadataCreationDate, "2020-01-02T03:04:05+0000"),
  ]

  var settings: [String: Any] = [
    AVVideoCodecKey: kind.isHDR ? AVVideoCodecType.hevc : AVVideoCodecType.h264,
    AVVideoWidthKey: kind.width, AVVideoHeightKey: kind.height,
    AVVideoColorPropertiesKey: [
      AVVideoColorPrimariesKey: kind.isHDR ? AVVideoColorPrimaries_ITU_R_2020 : AVVideoColorPrimaries_ITU_R_709_2,
      AVVideoTransferFunctionKey: kind.isHDR ? AVVideoTransferFunction_ITU_R_2100_HLG : AVVideoTransferFunction_ITU_R_709_2,
      AVVideoYCbCrMatrixKey: kind.isHDR ? AVVideoYCbCrMatrix_ITU_R_2020 : AVVideoYCbCrMatrix_ITU_R_709_2,
    ],
  ]
  if kind.isHDR {
    settings[AVVideoCompressionPropertiesKey] = [AVVideoProfileLevelKey: kVTProfileLevel_HEVC_Main10_AutoLevel as String]
  }
  let picture = AVAssetWriterInput(mediaType: .video, outputSettings: settings)
  if kind.isTurned {
    picture.transform = CGAffineTransform(a: 0, b: 1, c: -1, d: 0, tx: CGFloat(kind.height), ty: 0)
  }
  let frames = AVAssetWriterInputPixelBufferAdaptor(
    assetWriterInput: picture,
    sourcePixelBufferAttributes: [
      kCVPixelBufferPixelFormatTypeKey as String: kind.isHDR
        ? kCVPixelFormatType_420YpCbCr10BiPlanarVideoRange : kCVPixelFormatType_420YpCbCr8BiPlanarVideoRange,
      kCVPixelBufferWidthKey as String: kind.width, kCVPixelBufferHeightKey as String: kind.height,
    ])
  writer.add(picture)

  let sound = AVAssetWriterInput(
    mediaType: .audio,
    outputSettings: [AVFormatIDKey: kAudioFormatMPEG4AAC, AVSampleRateKey: 44100, AVNumberOfChannelsKey: 1])
  if kind.hasSound { writer.add(sound) }

  // The hidden track beside the picture where iPhones write the location too.
  let first = AVTimedMetadataGroup(
    items: [locationDetail()], timeRange: CMTimeRange(start: .zero, duration: CMTime(value: Int64(seconds), timescale: 1)))
  let hidden = AVAssetWriterInput(mediaType: .metadata, outputSettings: nil, sourceFormatHint: first.copyFormatDescription())
  let groups = AVAssetWriterInputMetadataAdaptor(assetWriterInput: hidden)
  writer.add(hidden)

  guard writer.startWriting() else { throw writer.error! }
  writer.startSession(atSourceTime: .zero)
  func ready(_ input: AVAssetWriterInput) async throws {
    while !input.isReadyForMoreMediaData {
      if let error = writer.error { throw error }
      try await Task.sleep(nanoseconds: 2_000_000)
    }
  }
  try await ready(hidden)
  groups.append(first)
  hidden.markAsFinished()
  let image = frame(kind, from: frames.pixelBufferPool!)
  // Side by side, because the writer may hold up one until it has more of the other.
  async let soundDone: Void = {
    guard kind.hasSound else { return }
    for second in 0..<seconds {
      try await ready(sound)
      sound.append(tone(second))
    }
    sound.markAsFinished()
  }()
  for number in 0..<Int64(seconds) * Int64(framesPerSecond) {
    try await ready(picture)
    frames.append(image, withPresentationTime: CMTime(value: number, timescale: framesPerSecond))
  }
  picture.markAsFinished()
  try await soundDone
  await writer.finishWriting()
  if let error = writer.error { throw error }
}

func loudest(_ asset: AVAsset, _ track: AVAssetTrack) throws -> Int {
  let reader = try AVAssetReader(asset: asset)
  let output = AVAssetReaderTrackOutput(
    track: track,
    outputSettings: [
      AVFormatIDKey: kAudioFormatLinearPCM, AVLinearPCMBitDepthKey: 16, AVLinearPCMIsFloatKey: false,
      AVLinearPCMIsBigEndianKey: false, AVLinearPCMIsNonInterleaved: false,
    ])
  reader.add(output)
  reader.startReading()
  var peak = 0
  while let sample = output.copyNextSampleBuffer() {
    guard let data = try sample.dataBuffer?.dataBytes() else { continue }
    data.withUnsafeBytes { bytes in
      for value in bytes.bindMemory(to: Int16.self) { peak = max(peak, abs(Int(value))) }
    }
  }
  return peak
}

/// Red, green and blue from 0 to 255 near the top, bottom, left and right, as an ordinary screen shows them.
func colors(_ asset: AVAsset) async throws -> [[Int]] {
  let maker = AVAssetImageGenerator(asset: asset)
  maker.appliesPreferredTrackTransform = true
  maker.dynamicRangePolicy = .forceSDR
  let image = CIImage(cgImage: try await maker.image(at: CMTime(value: 1, timescale: 1)).image)
  let context = CIContext()
  // Core Image counts from the bottom.
  return [(0.4, 0.9), (0.4, 0.1), (0.1, 0.4), (0.9, 0.4)].map { across, up in
    let (x, y) = (image.extent.width * across, image.extent.height * up)
    var pixel = [UInt8](repeating: 0, count: 4)
    context.render(
      image, toBitmap: &pixel, rowBytes: 4, bounds: CGRect(x: x.rounded(), y: y.rounded(), width: 1, height: 1),
      format: .RGBA8, colorSpace: CGColorSpace(name: CGColorSpace.sRGB))
    return pixel[0..<3].map(Int.init)
  }
}

func look(_ file: URL) async throws -> [String: Any] {
  let asset = AVURLAsset(url: file)
  let picture = try await asset.loadTracks(withMediaType: .video)[0]
  let (size, turn, formats) = try await picture.load(.naturalSize, .preferredTransform, .formatDescriptions)
  let seen = CGRect(origin: .zero, size: size).applying(turn)
  let sounds = try await asset.loadTracks(withMediaType: .audio)
  let bytes = try Data(contentsOf: file)
  let clues = [place, "+00.0000", "location", "\u{A9}xyz", "mebx", "Sample M", "2020-01-02"]
  return [
    "width": Int(seen.width), "height": Int(seen.height),
    "seconds": try await asset.load(.duration).seconds,
    "loudest": try sounds.map { try loudest(asset, $0) }.max() ?? NSNull(),
    "transfer": formats[0].extensions[.transferFunction].map { "\($0.propertyListRepresentation)" } ?? "none",
    "colors": try await colors(asset),
    "isClean": try await hasOnlyPictureAndSound(file),
    // "\u{A9}xyz" is one byte and three letters in the file, not UTF-8.
    "clues": clues.filter { bytes.range(of: $0.data(using: .isoLatin1)!) != nil },
  ]
}

let words = Array(CommandLine.arguments.dropFirst())
func file(_ index: Int) -> URL { URL(fileURLWithPath: words[index]) }
switch words[0] {
case "make": try await make(kinds[words[1]]!, file(2))
case "clean": try await cleanVideo(AVURLAsset(url: file(1)), from: Double(words[2])!, to: Double(words[3])!, savedAs: file(4))
case "look": 
  let found = try await look(file(1))
  print(String(decoding: try JSONSerialization.data(withJSONObject: found), as: UTF8.self))
default: fatalError("Unknown command")
}
