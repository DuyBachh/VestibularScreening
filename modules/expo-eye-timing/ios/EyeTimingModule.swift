import AVFoundation
import CoreMedia
import CoreVideo
import ExpoModulesCore
import Foundation
import Vision

public final class EyeTimingModule: Module {
  private let capture = TimingCapture()

  public func definition() -> ModuleDefinition {
    Name("ExpoEyeTiming")

    AsyncFunction("start") {
      try self.capture.start()
    }.runOnQueue(capture.queue)

    AsyncFunction("markCue") { (position: Double) in
      try self.capture.markCue(position)
    }.runOnQueue(capture.queue)

    AsyncFunction("stop") {
      self.capture.stop()
    }.runOnQueue(capture.queue)

    AsyncFunction("liveFrames") {
      self.capture.liveFrames()
    }.runOnQueue(capture.queue)

    OnDestroy {
      let capture = self.capture
      capture.queue.async { _ = capture.stop() }
    }
  }
}

private enum TimingError: LocalizedError {
  case unavailable, alreadyRunning, inactive, invalidPosition

  var errorDescription: String? {
    switch self {
    case .unavailable: return "Front camera unavailable or access denied."
    case .alreadyRunning: return "A timing probe is already running."
    case .inactive: return "The timing probe is not running."
    case .invalidPosition: return "Cue position must be inside the display span."
    }
  }
}

private final class TimingCapture: NSObject, AVCaptureVideoDataOutputSampleBufferDelegate {
  let queue = DispatchQueue(label: "org.vestibularscreening.eye-timing")
  private let host = CMClockGetHostTimeClock()
  private var session: AVCaptureSession?
  private var deadline: DispatchWorkItem?
  private var frames: [Double] = []
  private var eyes: [[String: Double]] = []
  private var processingTimes: [Double] = []
  private var cues: [[String: Double]] = []
  private let landmarksRequest = VNDetectFaceLandmarksRequest()

  func start() throws {
    guard session == nil else { throw TimingError.alreadyRunning }
    guard AVCaptureDevice.authorizationStatus(for: .video) == .authorized,
          let camera = AVCaptureDevice.default(.builtInWideAngleCamera, for: .video, position: .front)
    else { throw TimingError.unavailable }

    let input = try AVCaptureDeviceInput(device: camera)
    let output = AVCaptureVideoDataOutput()
    output.alwaysDiscardsLateVideoFrames = true
    if output.availableVideoPixelFormatTypes.contains(kCVPixelFormatType_420YpCbCr8BiPlanarFullRange) {
      output.videoSettings = [kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_420YpCbCr8BiPlanarFullRange]
    }
    let next = AVCaptureSession()
    next.beginConfiguration()
    if next.canSetSessionPreset(.vga640x480) { next.sessionPreset = .vga640x480 }
    guard next.canAddInput(input) else {
      next.commitConfiguration()
      throw TimingError.unavailable
    }
    next.addInput(input)
    guard next.canAddOutput(output) else {
      next.commitConfiguration()
      throw TimingError.unavailable
    }
    next.addOutput(output)
    if let connection = output.connection(with: .video) {
      if #available(iOS 17.0, *) {
        if connection.isVideoRotationAngleSupported(90) { connection.videoRotationAngle = 90 }
      } else if connection.isVideoOrientationSupported {
        connection.videoOrientation = .portrait
      }
      if connection.isVideoMirroringSupported {
        connection.automaticallyAdjustsVideoMirroring = false
        connection.isVideoMirrored = false
      }
    }
    output.setSampleBufferDelegate(self, queue: queue)
    next.commitConfiguration()

    frames = []
    eyes = []
    processingTimes = []
    cues = []
    session = next
    next.startRunning()
    guard next.isRunning else {
      session = nil
      throw TimingError.unavailable
    }
    let timeout = DispatchWorkItem { [weak self] in self?.closeCamera() }
    deadline = timeout
    queue.asyncAfter(deadline: .now() + 15, execute: timeout)
  }

  func markCue(_ position: Double) throws {
    guard session?.isRunning == true else { throw TimingError.inactive }
    guard position.isFinite, (-1.0...1.0).contains(position) else { throw TimingError.invalidPosition }
    cues.append(["timeMs": CMClockGetTime(host).seconds * 1000, "position": position])
  }

  func stop() -> [String: Any] {
    closeCamera()
    let result: [String: Any] = ["frameTimesMs": frames, "cues": cues, "eyeFrames": eyes, "visionTimesMs": processingTimes]
    frames = []
    eyes = []
    processingTimes = []
    cues = []
    return result
  }

  func liveFrames() -> [String: Any] {
    ["nowMs": CMClockGetTime(host).seconds * 1_000, "frames": Array(eyes.suffix(90))]
  }

  private func closeCamera() {
    deadline?.cancel()
    deadline = nil
    let active = session
    session = nil
    active?.stopRunning()
  }

  func captureOutput(_ output: AVCaptureOutput, didOutput buffer: CMSampleBuffer, from connection: AVCaptureConnection) {
    guard let session, let clock = session.synchronizationClock,
          session.outputs.contains(where: { $0 === output }) else { return }
    let time = CMSyncConvertTime(CMSampleBufferGetPresentationTimeStamp(buffer), from: clock, to: host).seconds * 1000
    guard time.isFinite, frames.last.map({ time > $0 }) ?? true, frames.count < 1200 else { return }
    frames.append(time)
    var sample: [String: Double] = ["timeMs": time]
    if let pixels = CMSampleBufferGetImageBuffer(buffer) {
      sample["brightness"] = brightness(pixels)
      let startedAt = CMClockGetTime(host)
      do {
        try VNImageRequestHandler(cvPixelBuffer: pixels, orientation: .up).perform([landmarksRequest])
        if let faces = landmarksRequest.results, faces.count == 1, let face = faces.first {
          sample["faceX"] = Double(face.boundingBox.midX)
          sample["faceY"] = Double(face.boundingBox.midY)
          if let landmarks = face.landmarks {
            sample["leftX"] = relativePupilX(landmarks.leftPupil, eye: landmarks.leftEye)
            sample["rightX"] = relativePupilX(landmarks.rightPupil, eye: landmarks.rightEye)
          }
        }
      } catch {
        // Keep the timestamp and leave coordinates absent for failed detections.
      }
      let duration = CMTimeSubtract(CMClockGetTime(host), startedAt).seconds * 1_000
      if duration.isFinite, duration >= 0 { processingTimes.append(duration) }
    }
    eyes.append(sample)
  }

  private func brightness(_ pixels: CVPixelBuffer) -> Double? {
    guard CVPixelBufferGetPixelFormatType(pixels) == kCVPixelFormatType_420YpCbCr8BiPlanarFullRange,
          CVPixelBufferLockBaseAddress(pixels, .readOnly) == kCVReturnSuccess else { return nil }
    defer { CVPixelBufferUnlockBaseAddress(pixels, .readOnly) }
    guard let base = CVPixelBufferGetBaseAddressOfPlane(pixels, 0) else { return nil }
    let width = CVPixelBufferGetWidthOfPlane(pixels, 0)
    let height = CVPixelBufferGetHeightOfPlane(pixels, 0)
    let stride = CVPixelBufferGetBytesPerRowOfPlane(pixels, 0)
    let values = base.assumingMemoryBound(to: UInt8.self)
    var sum = 0
    var count = 0
    for y in strideIndices(height) {
      for x in strideIndices(width) {
        sum += Int(values[y * stride + x])
        count += 1
      }
    }
    return count > 0 ? Double(sum) / Double(count * 255) : nil
  }

  private func strideIndices(_ extent: Int) -> StrideTo<Int> {
    Swift.stride(from: extent / 4, to: extent * 3 / 4, by: 8)
  }

  private func relativePupilX(_ pupil: VNFaceLandmarkRegion2D?, eye: VNFaceLandmarkRegion2D?) -> Double? {
    guard let point = pupil?.normalizedPoints.first, let outline = eye?.normalizedPoints,
          let minX = outline.map(\.x).min(), let maxX = outline.map(\.x).max(),
          maxX > minX, point.x >= minX, point.x <= maxX else { return nil }
    return Double((point.x - minX) / (maxX - minX))
  }
}
