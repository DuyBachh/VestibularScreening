import AVFoundation
import CoreImage
import CoreVideo
import Darwin
import Foundation
import Vision

enum ProbeError: Error {
    case usage, noVideoTrack, cannotReadTrack, invalidTimestamp, missingFrame, incompleteRead
}

func log(_ message: String) {
    FileHandle.standardError.write(Data((message + "\n").utf8))
}

func coordinates(_ region: VNFaceLandmarkRegion2D?, face: CGRect) -> String {
    guard let region, region.pointCount == 1, let point = region.normalizedPoints.first,
          (0...1).contains(point.x), (0...1).contains(point.y) else { return "," }
    let x = face.minX + point.x * face.width
    let y = face.minY + point.y * face.height
    return "\(x),\(y)"
}

func analyze(_ url: URL) async throws {
    let asset = AVURLAsset(url: url)
    guard let track = try await asset.loadTracks(withMediaType: .video).first else {
        throw ProbeError.noVideoTrack
    }
    let transform = try await track.load(.preferredTransform)
    let nominalFPS = try await track.load(.nominalFrameRate)
    let reader = try AVAssetReader(asset: asset)
    let output = AVAssetReaderTrackOutput(track: track, outputSettings: [
        kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA
    ])
    output.alwaysCopiesSampleData = false
    guard reader.canAdd(output) else { throw ProbeError.cannotReadTrack }
    reader.add(output)
    guard reader.startReading() else { throw reader.error ?? ProbeError.cannotReadTrack }

    let request = VNDetectFaceLandmarksRequest()
    var first: CMTime?
    var previous: CMTime?
    var intervals: [Double] = []
    var frames = 0
    var bothEyes = 0
    print("frame,time_ms,left_x,left_y,right_x,right_y,status")
    while let buffer = output.copyNextSampleBuffer() {
        try autoreleasepool {
            let time = CMSampleBufferGetPresentationTimeStamp(buffer)
            guard time.seconds.isFinite, previous.map({ CMTimeCompare(time, $0) > 0 }) ?? true else {
                throw ProbeError.invalidTimestamp
            }
            if let previous { intervals.append(CMTimeSubtract(time, previous).seconds * 1_000) }
            if first == nil { first = time }
            previous = time
            guard let pixels = CMSampleBufferGetImageBuffer(buffer), let first else {
                throw ProbeError.missingFrame
            }
            let rotated = CIImage(cvPixelBuffer: pixels).transformed(by: transform)
            let image = rotated.transformed(by: CGAffineTransform(
                translationX: -rotated.extent.minX, y: -rotated.extent.minY
            ))
            try VNImageRequestHandler(ciImage: image, options: [:]).perform([request])
            let faces = request.results ?? []
            let face = faces.count == 1 ? faces.first : nil
            let left = face.map { coordinates($0.landmarks?.leftPupil, face: $0.boundingBox) } ?? ","
            let right = face.map { coordinates($0.landmarks?.rightPupil, face: $0.boundingBox) } ?? ","
            let status: String
            if faces.isEmpty { status = "no_face" }
            else if faces.count > 1 { status = "multiple_faces" }
            else if left == "," || right == "," { status = "missing_landmark" }
            else { status = "both_landmarks"; bothEyes += 1 }
            let elapsed = CMTimeSubtract(time, first).seconds * 1_000
            print("\(frames),\(elapsed),\(left),\(right),\(status)")
            frames += 1
        }
    }
    guard reader.status == .completed, !intervals.isEmpty else {
        throw reader.error ?? ProbeError.incompleteRead
    }
    let sorted = intervals.sorted()
    let median = (sorted[(sorted.count - 1) / 2] + sorted[sorted.count / 2]) / 2
    log("frames=\(frames) both_pupils=\(bothEyes) nominal_fps=\(nominalFPS) median_fps=\(1000 / median) max_gap_ms=\(sorted.last ?? 0)")
}

do {
    guard CommandLine.arguments.count == 2 else { throw ProbeError.usage }
    try await analyze(URL(fileURLWithPath: CommandLine.arguments[1]))
} catch {
    log("Phase 0 failed: \(error). Usage: swift scripts/phase0-video-trace.swift clip.mov")
    exit(EXIT_FAILURE)
}
