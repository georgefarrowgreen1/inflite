// A picture for Ask: a poster, a letter, a page of a book. The camera finds the page and shows what it’s found as it’s held; the picture’s
// straightened, and the words on it are read, all on this iPhone. It’s never written down anywhere, nor put in Photos: it’s held for as long as
// the app’s open, for Ask to look at and for the page to show, and then it’s gone.
import AVFoundation
import CoreImage
import ImageIO
import PhotosUI
import SwiftUI
import UniformTypeIdentifiers
import Vision

/// What came of it, for the page.
struct EyeTaken {
  let pic: String
  /// The words on it, in the order they’d be read.
  let read: String
  let wide: Int
  let high: Int

  var words: [String: Any] { ["pic": pic, "words": read, "wide": wide, "high": high] }
}

@MainActor final class Eye {
  static let shared = Eye()

  /// The newest last. Each is a few hundred kilobytes, and nobody asks about more than the last few.
  private var kept: [(key: String, jpeg: Data)] = []
  private static let most = 12

  private var asked: Once<EyeTaken?>?
  private weak var up: UIViewController?
  /// Which time this is: a picture still being read when they’ve closed it, or signed out, comes to nothing.
  private var nth = 0
  private var photos: EyePhotos?

  private init() {}

  /// Nil when they thought better of it.
  func take(from: EyeFrom) async throws -> EyeTaken? {
    guard asked == nil else { throw BridgeCode.busy }
    if from == .camera { try await Self.mayLook() }
    guard asked == nil else { throw BridgeCode.busy }
    // (the microphone and the camera aren’t both wanted, and one would take the other’s sound)
    Hearing.shared.cancel()
    nth += 1
    let mine = nth
    return try await withCheckedThrowingContinuation { next in
      asked = Once(next)
      let page = from == .camera ? camera(mine) : library(mine)
      guard Screen.show(page) else { return done(mine, .failure(BridgeCode.failed)) }
      up = page
    }
  }

  /// For Ask’s mind, where it can see.
  func image(_ key: String) -> CGImage? {
    guard let jpeg = kept.last(where: { $0.key == key })?.jpeg, let source = CGImageSourceCreateWithData(jpeg as CFData, nil) else { return nil }
    return CGImageSourceCreateImageAtIndex(source, 0, nil)
  }

  /// The page has gone, so nobody’s waiting for it.
  func close() {
    guard asked != nil else { return }
    done(nth, .success(nil))
  }
  /// Someone else is here, or nobody.
  func forget() {
    close()
    kept = []
  }

  private func done(_ mine: Int, _ what: Result<EyeTaken?, Error>) {
    guard mine == nth, let asked else { return }
    nth += 1
    self.asked = nil
    photos?.stop()
    photos = nil
    up?.dismiss(animated: true)
    up = nil
    asked.give(what)
  }

  private func keep(_ page: EyePage) -> EyeTaken {
    let key = "eye:\(UUID().uuidString)"
    kept.append((key, page.jpeg))
    if kept.count > Self.most { kept.removeFirst() }
    Native.shared.take(picture: page.jpeg, key)
    return EyeTaken(pic: key, read: page.read, wide: page.wide, high: page.high)
  }
  private func got(_ mine: Int, _ page: EyePage?) {
    guard mine == nth, asked != nil else { return }
    guard let page else { return done(mine, .failure(BridgeCode.failed)) }
    done(mine, .success(keep(page)))
  }

  // MARK: - The camera

  /// (asked only now, the first time they want it)
  private static func mayLook() async throws {
    guard AVCaptureDevice.default(for: .video) != nil else { throw BridgeCode.off }
    switch AVCaptureDevice.authorizationStatus(for: .video) {
    case .authorized: return
    case .notDetermined: if await AVCaptureDevice.requestAccess(for: .video) { return }
    default: break
    }
    throw BridgeCode.blocked
  }

  private func camera(_ mine: Int) -> UIViewController {
    let look = EyeLook()
    let page = EyeHolder(
      rootView: EyeCameraPage(look: look) { [weak self] in self?.done(mine, .success(nil)) } take: { [weak self] in
        guard let self else { return }
        Task { @MainActor in
          guard let shot = await look.take() else { return }
          let page = await EyeReader.page(shot.photo, wasSeen: shot.wasSeen, screen: shot.screen)
          self.got(mine, page)
        }
      })
    page.modalPresentationStyle = .fullScreen
    page.modalTransitionStyle = .crossDissolve
    page.view.backgroundColor = .black
    return page
  }

  // MARK: - Their photos

  /// (iOS shows them itself and hands over only the one that’s chosen, so there’s nothing to ask)
  private func library(_ mine: Int) -> UIViewController {
    var how = PHPickerConfiguration()
    how.filter = .images
    how.selectionLimit = 1
    // (as it is, and not another copy made of it first)
    how.preferredAssetRepresentationMode = .current
    let picker = PHPickerViewController(configuration: how)
    let photos = EyePhotos { [weak self] photos, given in
      guard let self else { return }
      guard let given else { return self.done(mine, .success(nil)) }
      Task { @MainActor in
        guard let photo = await photos.data(given) else { return self.got(mine, nil) }
        let page = await EyeReader.page(photo, wasSeen: nil, screen: nil)
        self.got(mine, page)
      }
    }
    self.photos = photos
    picker.delegate = photos
    picker.presentationController?.delegate = photos
    return picker
  }
}

/// The app stands upright on a phone, and so does this. The photo’s the right way up however it’s held.
private final class EyeHolder: UIHostingController<EyeCameraPage> {
  override var supportedInterfaceOrientations: UIInterfaceOrientationMask { .portrait }
  override var prefersStatusBarHidden: Bool { false }
  override var preferredStatusBarStyle: UIStatusBarStyle { .lightContent }
}

@MainActor private final class EyePhotos: NSObject, PHPickerViewControllerDelegate, UIAdaptivePresentationControllerDelegate {
  private let chosen: @MainActor (EyePhotos, NSItemProvider?) -> Void
  private var pick = EyePick()
  /// One that’s being fetched, which can take a minute where it’s only in iCloud, and whoever’s waiting for it.
  private var going: Progress?
  private var waiting: Once<Data?>?
  init(_ chosen: @escaping @MainActor (EyePhotos, NSItemProvider?) -> Void) { self.chosen = chosen }

  func picker(_ picker: PHPickerViewController, didFinishPicking results: [PHPickerResult]) {
    let given = results.first?.itemProvider
    does(given == nil ? pick.left() : pick.chose(), given)
  }
  func presentationControllerDidDismiss(_ presentationController: UIPresentationController) { does(pick.left(), nil) }
  private func does(_ next: EyePick.Next, _ given: NSItemProvider?) {
    switch next {
    case .takes: chosen(self, given)
    case .leaves: chosen(self, nil)
    case .nothing: break
    }
  }

  func data(_ given: NSItemProvider) async -> Data? {
    try? await withCheckedThrowingContinuation { (next: CheckedContinuation<Data?, Error>) in
      let one = Once(next)
      waiting = one
      going = Self.fetch(given, one)
    }
  }
  /// (it answers on a thread of its own)
  private nonisolated static func fetch(_ given: NSItemProvider, _ one: Once<Data?>) -> Progress {
    given.loadDataRepresentation(forTypeIdentifier: UTType.image.identifier) { data, _ in one.give(.success(data)) }
  }
  /// Nobody wants it any more, however far it’s got.
  func stop() {
    going?.cancel()
    going = nil
    waiting?.give(.success(nil))
    waiting = nil
  }
}

// MARK: - The camera’s page

/// What the camera’s page shows, as it changes.
@MainActor @Observable private final class EyeLook {
  /// The page it’s found, round from the top left, as parts of the screen.
  private(set) var corners: [EyePoint]?
  private(set) var hasLight = false
  private(set) var isLit = false
  private(set) var isTaking = false
  /// It wouldn’t start.
  private(set) var isBroken = false
  @ObservationIgnored let camera = EyeCamera()
  @ObservationIgnored fileprivate var screen: EyeScreenView?
  @ObservationIgnored private var missed = 0

  struct Shot {
    let photo: Data
    let wasSeen: Bool
    let screen: CGSize
  }

  func start() async {
    camera.found = { [weak self] points in Task { @MainActor in self?.found(points) } }
    guard let hasLight = await camera.start() else {
      isBroken = true
      return
    }
    self.hasLight = hasLight
    // (it can level itself only once there’s a camera to level)
    if let device = camera.device { screen?.level(device) }
  }
  func stop() { camera.stop() }

  func light() {
    isLit.toggle()
    camera.light(isLit)
  }

  func take() async -> Shot? {
    guard !isTaking, !isBroken else { return nil }
    isTaking = true
    let photo = await camera.photo(at: screen?.captureAngle ?? 90) { [weak self] in Task { @MainActor in self?.screen?.hold(true) } }
    guard let photo else {
      screen?.hold(false)
      isTaking = false
      return nil
    }
    camera.stop()
    return Shot(photo: photo, wasSeen: corners != nil, screen: screen?.bounds.size ?? CGSize(width: 1, height: 1))
  }

  /// (the camera’s own points, a tenth of a second apart. One look without it isn’t its going)
  private func found(_ points: [EyePoint]?) {
    guard !isTaking, let screen else { return }
    guard let points, let placed = screen.placed(points) else {
      missed += 1
      if missed > 4 { corners = nil }
      return
    }
    missed = 0
    let next = EyeSums.towards(corners, placed)
    if next != corners { corners = next }
  }
}

private struct EyeCameraPage: View {
  let look: EyeLook
  let close: () -> Void
  let take: () -> Void
  @State private var shots = 0
  @Environment(\.accessibilityReduceMotion) private var still

  var body: some View {
    ZStack {
      Color.black.ignoresSafeArea()
      EyeScreen(look: look).ignoresSafeArea().accessibilityHidden(true)
      EyeMarks(corners: look.corners).ignoresSafeArea().animation(still ? nil : .smooth(duration: 0.16), value: look.corners).accessibilityHidden(true)
      LinearGradient(colors: [.clear, .black.opacity(0.55)], startPoint: .init(x: 0.5, y: 0.72), endPoint: .bottom).ignoresSafeArea().allowsHitTesting(false)
      if look.isBroken {
        Text("The camera isn’t working just now. Close this and try again.").font(.headline).multilineTextAlignment(.center).foregroundStyle(.white).padding(40)
      }
      VStack {
        top
        Spacer()
        shutter
      }
      .padding(.horizontal, 16)
      .padding(.top, 8)
      .padding(.bottom, 28)
    }
    .environment(\.colorScheme, .dark)
    .sensoryFeedback(.impact(weight: .medium), trigger: shots)
    .sensoryFeedback(.selection, trigger: look.corners != nil) { _, now in now }
    .task { await look.start() }
    .onDisappear { look.stop() }
    .accessibilityAction(.escape, close)
  }

  private var top: some View {
    HStack {
      Button(action: close) { round("close") }.accessibilityLabel("Close")
      Spacer()
      if look.hasLight {
        Button { look.light() } label: { round("bolt", isOn: look.isLit) }
          .accessibilityLabel("Light").accessibilityValue(look.isLit ? "On" : "Off").disabled(look.isTaking)
      }
    }
    .buttonStyle(.plain)
  }
  private func round(_ glyph: String, isOn: Bool = false) -> some View {
    Glyph(glyph, size: 20).foregroundStyle(isOn ? Glow.accent : .white).frame(width: 48, height: 48).glass(24, live: true).contentShape(Circle())
  }

  private var shutter: some View {
    Button {
      shots += 1
      take()
    } label: {
      ZStack {
        Circle().stroke(.white, lineWidth: 4)
        Circle().fill(.white).padding(8).scaleEffect(look.isTaking ? 0.82 : 1)
        if look.isTaking { ProgressView().tint(.black) }
      }
      .frame(width: 76, height: 76)
      .contentShape(Circle())
      .animation(still ? nil : .snappy(duration: 0.2), value: look.isTaking)
    }
    .buttonStyle(.plain)
    .disabled(look.isTaking || look.isBroken)
    .accessibilityLabel(look.isTaking ? "Reading it" : "Take the picture")
    .accessibilityHint(look.corners == nil ? "" : "It’s found a page")
  }
}

/// A bracket at each corner of the page, a little way out from it.
private struct EyeMarks: View {
  let corners: [EyePoint]?

  var body: some View {
    GeometryReader { space in
      if let corners {
        EyeCorners(at: EyeFour(corners)).stroke(Glow.accent, style: StrokeStyle(lineWidth: 4, lineCap: .round, lineJoin: .round))
          .shadow(color: .black.opacity(0.35), radius: 3)
          .frame(width: space.size.width, height: space.size.height)
          .transition(.opacity)
      }
    }
    .allowsHitTesting(false)
  }
}

/// Four corners as SwiftUI can move them.
private struct EyeFour: VectorArithmetic {
  var all: [Double]
  init(_ points: [EyePoint]) { all = points.flatMap { [$0.x, $0.y] } }
  private init(all: [Double]) { self.all = all }

  static var zero: EyeFour { EyeFour(all: [Double](repeating: 0, count: 8)) }
  static func + (a: EyeFour, b: EyeFour) -> EyeFour { EyeFour(all: zip(a.all, b.all).map { $0.0 + $0.1 }) }
  static func - (a: EyeFour, b: EyeFour) -> EyeFour { EyeFour(all: zip(a.all, b.all).map { $0.0 - $0.1 }) }
  mutating func scale(by much: Double) { all = all.map { $0 * much } }
  var magnitudeSquared: Double { all.reduce(0) { $0 + $1 * $1 } }

  func points(_ size: CGSize) -> [CGPoint] {
    guard all.count == 8 else { return [] }
    return (0..<4).map { CGPoint(x: CGFloat(all[$0 * 2]) * size.width, y: CGFloat(all[$0 * 2 + 1]) * size.height) }
  }
}

private struct EyeCorners: Shape {
  var at: EyeFour
  var animatableData: EyeFour {
    get { at }
    set { at = newValue }
  }

  func path(in rect: CGRect) -> Path {
    let p = at.points(rect.size)
    var path = Path()
    guard p.count == 4 else { return path }
    for n in 0..<4 {
      let before = Self.towards(p[n], p[(n + 3) % 4]), after = Self.towards(p[n], p[(n + 1) % 4])
      let shortest = min(before.far, after.far), arm = min(30, shortest * 0.3), out: CGFloat = 12
      let corner = CGPoint(x: p[n].x - (before.x + after.x) * out, y: p[n].y - (before.y + after.y) * out)
      let from = CGPoint(x: corner.x + before.x * arm, y: corner.y + before.y * arm), to = CGPoint(x: corner.x + after.x * arm, y: corner.y + after.y * arm)
      path.move(to: from)
      path.addArc(tangent1End: corner, tangent2End: to, radius: min(10, arm / 2))
      path.addLine(to: to)
    }
    return path
  }
  /// Which way it is, one long, and how far.
  private nonisolated static func towards(_ a: CGPoint, _ b: CGPoint) -> (x: CGFloat, y: CGFloat, far: CGFloat) {
    let x = b.x - a.x, y = b.y - a.y, far = max(0.001, (x * x + y * y).squareRoot())
    return (x / far, y / far, far)
  }
}

private struct EyeScreen: UIViewRepresentable {
  let look: EyeLook
  func makeUIView(context: Context) -> EyeScreenView {
    let view = EyeScreenView()
    view.preview?.session = look.camera.session
    view.preview?.videoGravity = .resizeAspectFill
    look.screen = view
    return view
  }
  func updateUIView(_ view: EyeScreenView, context: Context) {}
}

/// What the camera sees.
private final class EyeScreenView: UIView {
  override class var layerClass: AnyClass { AVCaptureVideoPreviewLayer.self }
  var preview: AVCaptureVideoPreviewLayer? { layer as? AVCaptureVideoPreviewLayer }
  private var turns: AVCaptureDevice.RotationCoordinator?

  func level(_ device: AVCaptureDevice) { turns = AVCaptureDevice.RotationCoordinator(device: device, previewLayer: preview) }
  /// How far the photo’s to be turned for the way the phone’s being held.
  var captureAngle: CGFloat { turns?.videoRotationAngleForHorizonLevelCapture ?? 90 }

  /// What was taken stays on the screen while it’s read.
  func hold(_ isHeld: Bool) { preview?.connection?.isEnabled = !isHeld }

  /// From the camera’s points to parts of the screen.
  func placed(_ points: [EyePoint]) -> [EyePoint]? {
    guard let preview, bounds.width > 0, bounds.height > 0 else { return nil }
    let there = points.map { point in
      let p = preview.layerPointConverted(fromCaptureDevicePoint: CGPoint(x: point.x, y: point.y))
      return EyePoint(Double(p.x / bounds.width), Double(p.y / bounds.height))
    }
    return EyeSums.round(there)
  }
}

// MARK: - The camera itself

/// It’s set up, started and stopped on a line of its own, and looks for a page about ten times a second.
private final class EyeCamera: NSObject, @unchecked Sendable, AVCaptureVideoDataOutputSampleBufferDelegate, AVCapturePhotoCaptureDelegate {
  let session = AVCaptureSession()
  private(set) var device: AVCaptureDevice?
  /// The corners of what it’s found, as the camera counts them: from the top left, 0 to 1, on its side.
  var found: (@Sendable ([EyePoint]?) -> Void)?

  private let line = DispatchQueue(label: "inflite.eye", qos: .userInitiated)
  private let looking = DispatchQueue(label: "inflite.eye.looking", qos: .userInitiated)
  private let photos = AVCapturePhotoOutput()
  private let frames = AVCaptureVideoDataOutput()
  private var isSetUp = false
  private var wanted: Once<Data>?
  private var onShot: (@Sendable () -> Void)?
  private var lastLook: CFTimeInterval = 0

  /// Whether it has a light. Nil if there’s no using it.
  func start() async -> Bool? {
    await withCheckedContinuation { next in
      line.async {
        guard self.setUp(), let device = self.device else { return next.resume(returning: nil) }
        self.session.startRunning()
        next.resume(returning: self.session.isRunning ? device.hasTorch && device.isTorchModeSupported(.on) : nil)
      }
    }
  }
  func stop() {
    line.async {
      self.wanted?.give(.failure(BridgeCode.stopped))
      self.wanted = nil
      // (stopping it puts the light out too)
      if self.session.isRunning { self.session.stopRunning() }
    }
  }

  private func setUp() -> Bool {
    if isSetUp { return true }
    // (one that changes lens by itself can see close to: a phone’s main lens can’t focus on a page near enough to fill the screen)
    let kinds: [AVCaptureDevice.DeviceType] = [.builtInTripleCamera, .builtInDualWideCamera, .builtInDualCamera, .builtInWideAngleCamera]
    let found = AVCaptureDevice.DiscoverySession(deviceTypes: kinds, mediaType: .video, position: .back).devices
    guard let device = kinds.lazy.compactMap({ kind in found.first { $0.deviceType == kind } }).first ?? AVCaptureDevice.default(for: .video),
      let input = try? AVCaptureDeviceInput(device: device)
    else { return false }
    session.beginConfiguration()
    defer { session.commitConfiguration() }
    // (it leaves the sound alone: their music goes on)
    session.automaticallyConfiguresApplicationAudioSession = false
    session.sessionPreset = .photo
    guard session.canAddInput(input), session.canAddOutput(photos) else { return false }
    session.addInput(input)
    session.addOutput(photos)
    photos.maxPhotoQualityPrioritization = .balanced
    if session.canAddOutput(frames) {
      frames.alwaysDiscardsLateVideoFrames = true
      frames.setSampleBufferDelegate(self, queue: looking)
      session.addOutput(frames)
    }
    self.device = device
    ready(device)
    isSetUp = true
    return true
  }
  private func ready(_ device: AVCaptureDevice) {
    guard (try? device.lockForConfiguration()) != nil else { return }
    if device.isFocusModeSupported(.continuousAutoFocus) { device.focusMode = .continuousAutoFocus }
    // (with the widest lens first, the ordinary view is where it changes to the next)
    if device.constituentDevices.first?.deviceType == .builtInUltraWideCamera, let first = device.virtualDeviceSwitchOverVideoZoomFactors.first {
      device.videoZoomFactor = min(CGFloat(first.doubleValue), device.activeFormat.videoMaxZoomFactor)
    }
    device.unlockForConfiguration()
  }

  func light(_ isOn: Bool) {
    line.async {
      guard let device = self.device, device.hasTorch, (try? device.lockForConfiguration()) != nil else { return }
      device.torchMode = isOn ? .on : .off
      device.unlockForConfiguration()
    }
  }

  // MARK: Taking it

  func photo(at angle: CGFloat, onShot: @escaping @Sendable () -> Void) async -> Data? {
    try? await withCheckedThrowingContinuation { (next: CheckedContinuation<Data, Error>) in
      let wanted = Once(next)
      line.async {
        guard self.session.isRunning, let way = self.photos.connection(with: .video) else { return wanted.give(.failure(BridgeCode.failed)) }
        self.wanted = wanted
        self.onShot = onShot
        if way.isVideoRotationAngleSupported(angle) { way.videoRotationAngle = angle }
        let how = AVCapturePhotoSettings(format: [AVVideoCodecKey: AVVideoCodecType.jpeg])
        how.photoQualityPrioritization = .balanced
        self.photos.capturePhoto(with: how, delegate: self)
      }
    }
  }
  func photoOutput(_ output: AVCapturePhotoOutput, didCapturePhotoFor resolvedSettings: AVCaptureResolvedPhotoSettings) {
    line.async {
      self.onShot?()
      self.onShot = nil
    }
  }
  func photoOutput(_ output: AVCapturePhotoOutput, didFinishProcessingPhoto photo: AVCapturePhoto, error: Error?) {
    let data = error == nil ? photo.fileDataRepresentation() : nil
    line.async {
      self.wanted?.give(data.map { .success($0) } ?? .failure(BridgeCode.failed))
      self.wanted = nil
    }
  }

  // MARK: Finding the page

  func captureOutput(_ output: AVCaptureOutput, didOutput sampleBuffer: CMSampleBuffer, from connection: AVCaptureConnection) {
    let now = CACurrentMediaTime()
    guard now - lastLook >= 0.1, let picture = CMSampleBufferGetImageBuffer(sampleBuffer) else { return }
    lastLook = now
    let page = EyeReader.corners(VNImageRequestHandler(cvPixelBuffer: picture, options: [:]))
    found?(page?.corners)
  }
}

// MARK: - Reading it

/// A page that’s been taken: straight, no bigger than it need be, and read.
private struct EyePage: Sendable {
  let jpeg: Data
  let read: String
  let wide: Int
  let high: Int
}

private enum EyeReader {
  /// Big enough to read small print from, and no bigger.
  private static let toRead = 3200

  /// `wasSeen`: whether the camera was showing a page as it was taken. Nil for one from their photos.
  static func page(_ photo: Data, wasSeen: Bool?, screen: CGSize?) async -> EyePage? {
    await Task.detached(priority: .userInitiated) { await made(photo, wasSeen: wasSeen, screen: screen) }.value
  }

  private static func made(_ photo: Data, wasSeen: Bool?, screen: CGSize?) async -> EyePage? {
    guard let source = CGImageSourceCreateWithData(photo as CFData, nil), let whole = upright(source) else { return nil }
    let page = cut(whole, isPhotographed: wasSeen != nil || isPhotographed(source), wasSeen: wasSeen == true, screen: screen)
    let words = await words(page)
    let size = EyeSums.fit(page.width, page.height)
    guard let small = sized(page, size), let jpeg = jpeg(small) else { return nil }
    return EyePage(jpeg: jpeg, read: words, wide: size.wide, high: size.high)
  }

  private static func upright(_ source: CGImageSource) -> CGImage? {
    let how: [CFString: Any] = [
      kCGImageSourceCreateThumbnailFromImageAlways: true, kCGImageSourceCreateThumbnailWithTransform: true, kCGImageSourceThumbnailMaxPixelSize: toRead,
      kCGImageSourceShouldCacheImmediately: true,
    ]
    return CGImageSourceCreateThumbnailAtIndex(source, 0, how as CFDictionary)
  }
  /// By a camera, and not off a screen: a box in a picture of a screen isn’t a page to be cut out.
  private static func isPhotographed(_ source: CGImageSource) -> Bool {
    let about = CGImageSourceCopyPropertiesAtIndex(source, 0, nil) as? [CFString: Any]
    return (about?[kCGImagePropertyTIFFDictionary] as? [CFString: Any])?[kCGImagePropertyTIFFMake] != nil
  }

  /// The page by itself, straightened, or else what was on the screen as it was taken.
  private static func cut(_ whole: CGImage, isPhotographed: Bool, wasSeen: Bool, screen: CGSize?) -> CGImage {
    if isPhotographed, let found = corners(VNImageRequestHandler(cgImage: whole, options: [:])), wasSeen || found.sure >= 0.9, let round = EyeSums.round(found.corners),
      let straight = straightened(whole, round)
    {
      return straight
    }
    guard let screen else { return whole }
    let seen = EyeSums.seen(Double(whole.width), Double(whole.height), on: (Double(screen.width), Double(screen.height)))
    return whole.cropping(to: CGRect(x: seen.x, y: seen.y, width: seen.wide, height: seen.high).integral) ?? whole
  }

  /// From the top left, 0 to 1, whichever way up it was given.
  static func corners(_ handler: VNImageRequestHandler) -> (corners: [EyePoint], sure: Double)? {
    let request = VNDetectDocumentSegmentationRequest()
    guard (try? handler.perform([request])) != nil, let page = request.results?.first else { return nil }
    let points = [page.topLeft, page.topRight, page.bottomRight, page.bottomLeft].map { EyePoint(Double($0.x), 1 - Double($0.y)) }, sure = Double(page.confidence)
    return EyeSums.isPage(points, sure: sure) ? (points, sure) : nil
  }

  private static let drawing = CIContext(options: [.cacheIntermediates: false])

  private static func straightened(_ whole: CGImage, _ corners: [EyePoint]) -> CGImage? {
    let wide = Double(whole.width), high = Double(whole.height)
    let at = corners.map { CIVector(x: CGFloat($0.x * wide), y: CGFloat((1 - $0.y) * high)) }
    guard let turn = CIFilter(name: "CIPerspectiveCorrection") else { return nil }
    turn.setValue(CIImage(cgImage: whole), forKey: kCIInputImageKey)
    for (name, corner) in zip(["inputTopLeft", "inputTopRight", "inputBottomRight", "inputBottomLeft"], at) { turn.setValue(corner, forKey: name) }
    guard let out = turn.outputImage, out.extent.width >= 80, out.extent.height >= 80, !out.extent.isInfinite else { return nil }
    return drawing.createCGImage(out, from: out.extent)
  }

  /// The words on it, in the order somebody would read them. None is no fault: a picture needn’t have any.
  private static func words(_ page: CGImage) async -> String {
    if #available(iOS 26.0, *), let said = await paper(page), !said.isEmpty { return said }
    return read(page)
  }

  /// iOS 26’s way, which knows a table and a list when it sees one, and reads square codes. Nil where it couldn’t.
  @available(iOS 26.0, *)
  private static func paper(_ page: CGImage) async -> String? {
    var request = RecognizeDocumentsRequest()
    request.textRecognitionOptions.useLanguageCorrection = true
    request.textRecognitionOptions.automaticallyDetectLanguage = true
    request.barcodeDetectionOptions.enabled = true
    let known = request.supportedRecognitionLanguages
    var wishes: [Locale.Language] = []
    for one in Locale.preferredLanguages + ["en-GB"] {
      let wish = Locale.Language(identifier: one)
      let its = known.first { $0.isEquivalent(to: wish) } ?? known.first { $0.languageCode == wish.languageCode && $0.script == wish.script }
      if let its, !wishes.contains(its) { wishes.append(its) }
    }
    if !wishes.isEmpty { request.textRecognitionOptions.recognitionLanguages = wishes }
    guard let found = try? await request.perform(on: page, orientation: nil), let paper = found.first?.document else { return nil }

    let lines: [EyeLine] = paper.text.lines.compactMap { line in
      guard let best = line.topCandidates(1).first, best.confidence >= 0.3 else { return nil }
      return place(line.boundingRegion, best.string)
    }
    var blocks: [EyeBlock] = []
    for table in paper.tables {
      var cells: [EyeBlock.Cell] = []
      for cell in table.rows.joined() { cells.append(EyeBlock.Cell(row: cell.rowRange.lowerBound, column: cell.columnRange.lowerBound, text: cell.content.text.transcript)) }
      if let text = EyeBlock.table(cells) { blocks.append(block(text, table.boundingRegion)) }
    }
    for list in paper.lists {
      let items = list.items.map { (mark: $0.markerString, text: $0.itemString) }
      if let text = EyeBlock.list(items) { blocks.append(block(text, list.boundingRegion)) }
    }
    return EyeSums.words(lines, blocks: blocks, codes: paper.barcodes.compactMap(\.payloadString))
  }
  /// (from the top left, as everything here is)
  @available(iOS 26.0, *)
  private static func place(_ region: NormalizedRegion, _ text: String) -> EyeLine {
    let box = region.boundingBox.cgRect
    return EyeLine(text: text, x: Double(box.minX), y: 1 - Double(box.maxY), wide: Double(box.width), high: Double(box.height))
  }
  @available(iOS 26.0, *)
  private static func block(_ text: String, _ region: NormalizedRegion) -> EyeBlock {
    let its = place(region, "")
    return EyeBlock(text, x: its.x, y: its.y, wide: its.wide, high: its.high)
  }

  /// The way before iOS 26, and wherever that finds nothing.
  private static func read(_ page: CGImage) -> String {
    let request = VNRecognizeTextRequest()
    request.recognitionLevel = .accurate
    request.usesLanguageCorrection = true
    request.automaticallyDetectsLanguage = true
    let theirs = Locale.preferredLanguages, known = (try? request.supportedRecognitionLanguages()) ?? []
    let wishes = theirs.filter { known.contains($0) }
    request.recognitionLanguages = wishes + (wishes.contains("en-GB") || !known.contains("en-GB") ? [] : ["en-GB"])
    if request.recognitionLanguages.isEmpty { request.recognitionLanguages = ["en-US"] }
    guard (try? VNImageRequestHandler(cgImage: page, options: [:]).perform([request])) != nil else { return "" }
    let lines: [EyeLine] = (request.results ?? []).compactMap { line in
      guard let best = line.topCandidates(1).first, best.confidence >= 0.3 else { return nil }
      let box = line.boundingBox
      return EyeLine(text: best.string, x: Double(box.minX), y: 1 - Double(box.maxY), wide: Double(box.width), high: Double(box.height))
    }
    return EyeSums.words(lines)
  }

  private static func sized(_ page: CGImage, _ size: (wide: Int, high: Int)) -> CGImage? {
    guard
      let paper = CGContext(
        data: nil, width: size.wide, height: size.high, bitsPerComponent: 8, bytesPerRow: 0, space: CGColorSpace(name: CGColorSpace.sRGB) ?? CGColorSpaceCreateDeviceRGB(),
        bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue)
    else { return nil }
    let all = CGRect(x: 0, y: 0, width: size.wide, height: size.high)
    // (what’s clear in a picture is paper, not black)
    paper.setFillColor(red: 1, green: 1, blue: 1, alpha: 1)
    paper.fill(all)
    paper.interpolationQuality = .high
    paper.draw(page, in: all)
    return paper.makeImage()
  }
  /// (made afresh, so nothing of where or when it was taken goes with it)
  private static func jpeg(_ page: CGImage) -> Data? {
    let out = NSMutableData()
    guard let to = CGImageDestinationCreateWithData(out, UTType.jpeg.identifier as CFString, 1, nil) else { return nil }
    CGImageDestinationAddImage(to, page, [kCGImageDestinationLossyCompressionQuality: 0.82] as CFDictionary)
    return CGImageDestinationFinalize(to) ? out as Data : nil
  }
}
