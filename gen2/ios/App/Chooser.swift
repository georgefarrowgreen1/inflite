// A file the page asks for, chosen from where it was asked: Photos, the camera, a scan or Files, in a small list standing at whatever they pressed.
// WebKit has a menu of its own for that and puts it where the page was last touched. Under a page of the app’s own it never is, so it came up in a
// corner. A page that’s been touched itself still has WebKit’s. What’s chosen is copied for the page to read, and goes when the page does.
import AVFoundation
import PhotosUI
import SwiftUI
import UIKit
import UniformTypeIdentifiers
import VisionKit
import WebKit

/// Where something of the app’s own was last pressed, in the window.
@MainActor enum LastPress {
  private static var finger: (at: CGPoint, when: Date)?
  /// Nil when nothing says where it was.
  private(set) static var spot: CGRect?

  /// A finger’s come down, or gone up. One on the page itself is WebKit’s to answer.
  static func touched(_ touch: UITouch) {
    finger = (touch.location(in: nil), Date())
    if let view = touch.view { Web.shared.touched(in: view) }
  }
  /// The page is being told that something’s been pressed.
  static func pressed() {
    if let finger, Date().timeIntervalSince(finger.when) < ChooseSums.soon {
      // (clear of the finger, and about as tall as a button is)
      spot = CGRect(x: finger.at.x - 4, y: finger.at.y - 26, width: 8, height: 52)
    } else if let on = UIAccessibility.focusedElement(using: nil) as? NSObject, let window = Screen.window, !on.accessibilityFrame.isEmpty {
      spot = window.convert(on.accessibilityFrame, from: window.screen.coordinateSpace)
    } else {
      spot = nil
    }
  }
}

@MainActor final class Chooser: NSObject {
  static let shared = Chooser()
  /// Only from iOS 18.4 does WebKit let an app answer (`webView(_:runOpenPanelWith:…)`, App/WebScreen.swift).
  static var can: Bool { if #available(iOS 18.4, *) { true } else { false } }

  /// Notes what the file field that’s been pressed asks for, as WebKit tells an app only whether it’s several, and whether it’s a folder. It’s apart from the
  /// page’s own code, and neither can see the other’s.
  static let world = WKContentWorld.world(name: "files")
  static let watches = """
    addEventListener('click', (e) => {
      const on = e.composedPath()[0];
      if (on instanceof HTMLInputElement && on.type === 'file') globalThis.asked = { accept: on.dataset.wants || on.accept, capture: on.getAttribute('capture') };
    }, true);
    """
  /// (one that wasn’t on the page when it was pressed isn’t heard, and mustn’t be taken for the one before)
  static let reads = "const its = globalThis.asked; globalThis.asked = undefined; return its ?? {};"

  /// Whoever’s waiting. WebKit ends the app if it’s never answered, or twice.
  private var give: (@MainActor ([URL]?) -> Void)?
  private var want = FileWant()
  /// Which time this is: what’s still coming once it’s over comes to nothing.
  private var nth = 0
  private var floor: ChooserFloor?
  private struct Going {
    let all: Progress
    var bar: UIView?
  }
  private var going: Going?

  /// `spot`: where what they pressed is. Nil when they thought better of it.
  func choose(_ want: FileWant, by spot: CGRect?, then give: @escaping @MainActor ([URL]?) -> Void) {
    done(nil)
    Self.tidy(all: false)
    self.want = want
    self.give = give
    let ways = want.ways(camera: UIImagePickerController.isSourceTypeAvailable(.camera), scan: VNDocumentCameraViewController.isSupported)
    guard let floor = ChooserFloor(over: Screen.window) else { return done(nil) }
    self.floor = floor
    if ways.count == 1 { open(ways[0]) } else { ask(ways, by: spot) }
  }

  /// The page that asked has gone, and whatever it had was only ever for it.
  func pageGone() {
    done(nil)
    Self.tidy(all: true)
  }

  private func done(_ files: [URL]?) {
    nth += 1
    floor?.end()
    floor = nil
    if let going {
      Downloads.came(going.bar)
      if files == nil { going.all.cancel() }
    }
    going = nil
    guard let give else { return }
    self.give = nil
    give(files)
  }

  // MARK: - Which

  private func ask(_ ways: [FileFrom], by spot: CGRect?) {
    guard let floor else { return done(nil) }
    let mine = nth
    let list = UIHostingController(
      rootView: ChooserList(ways: ways) { [weak self] from in
        guard let self, self.nth == mine, let floor = self.floor else { return }
        floor.dismiss(animated: true) { if self.nth == mine { self.open(from) } }
      })
    list.view.backgroundColor = .clear
    list.sizingOptions = .preferredContentSize
    list.preferredContentSize = list.sizeThatFits(in: CGSize(width: 320, height: 800))
    list.modalPresentationStyle = .popover
    let room = floor.view.bounds
    if let its = list.popoverPresentationController {
      its.delegate = self
      its.sourceView = floor.view
      its.sourceRect = spot ?? CGRect(x: room.midX, y: room.maxY * 0.7, width: 1, height: 1)
      its.permittedArrowDirections = spot == nil ? [] : [.up, .down]
    }
    floor.present(list, animated: true)
  }

  private func open(_ from: FileFrom) {
    switch from {
    case .photos: show(photos())
    case .files: show(files())
    case .camera, .scan:
      let mine = nth
      Task { @MainActor in
        do { try await Eye.mayLook() } catch { return refused(mine) }
        guard nth == mine else { return }
        // (the microphone and the camera aren’t both wanted, and one would take the other’s sound)
        Hearing.shared.cancel()
        show(from == .camera ? camera() : scanner())
      }
    }
  }
  private func show(_ page: UIViewController) {
    guard let floor else { return done(nil) }
    // (pulled down is thought better of, whichever it is)
    page.presentationController?.delegate = self
    floor.present(page, animated: true)
  }

  /// They’ve said no to the camera before, and iOS only asks once.
  private func refused(_ mine: Int) {
    guard nth == mine, let floor else { return }
    let a = UIAlertController(title: "InFlite can’t use the camera", message: "You can turn it on for InFlite in Settings.", preferredStyle: .alert)
    a.addAction(UIAlertAction(title: "Not now", style: .cancel) { [weak self] _ in self?.done(nil) })
    a.addAction(
      UIAlertAction(title: "Settings", style: .default) { [weak self] _ in
        self?.done(nil)
        Screen.openSettings()
      })
    floor.present(a, animated: true)
  }

  // MARK: - Each of them

  /// (iOS shows them itself and hands over only what’s chosen, so there’s nothing to ask)
  private func photos() -> UIViewController {
    var how = PHPickerConfiguration()
    how.filter = want.pictures == want.films ? .any(of: [.images, .videos]) : want.films ? .videos : .images
    how.selectionLimit = want.many ? 0 : 1
    // (as JPEG and H.264, as WebKit has them: whoever’s sent one may not have an iPhone)
    how.preferredAssetRepresentationMode = .compatible
    let page = PHPickerViewController(configuration: how)
    page.delegate = self
    return page
  }

  private func files() -> UIViewController {
    let page = UIDocumentPickerViewController(forOpeningContentTypes: want.folders ? [.folder] : Self.types(want), asCopy: !want.folders)
    page.allowsMultipleSelection = want.many
    page.shouldShowFileExtensions = true
    page.delegate = self
    return page
  }
  private static func types(_ want: FileWant) -> [UTType] {
    guard !want.kinds.isEmpty, !want.byEnding else { return [.item] }
    let all = want.kinds.map { kind -> UTType? in
      switch kind {
      case "image/*": .image
      case "video/*": .movie
      case "audio/*": .audio
      case "text/*": .text
      default: UTType(mimeType: kind)
      }
    }
    // (one that isn’t known here is no reason to hide it)
    return all.contains(nil) ? [.item] : all.compactMap { $0 }
  }

  private func camera() -> UIViewController {
    let page = UIImagePickerController()
    page.sourceType = .camera
    page.mediaTypes = (want.pictures ? [UTType.image.identifier] : []) + (want.films ? [UTType.movie.identifier] : [])
    page.videoQuality = .typeHigh
    if want.camera == .them, UIImagePickerController.isCameraDeviceAvailable(.front) { page.cameraDevice = .front }
    page.modalPresentationStyle = .fullScreen
    page.delegate = self
    return page
  }

  private func scanner() -> UIViewController {
    let page = VNDocumentCameraViewController()
    page.modalPresentationStyle = .fullScreen
    page.delegate = self
    return page
  }

  // MARK: - What they chose

  /// It’s chosen, and is being got ready: a moment, or a minute where a photo’s only in iCloud. After half a second it says so, with a way to stop it.
  private func brings(_ name: String, _ all: Progress, _ work: @escaping @Sendable () async -> [URL]) {
    guard give != nil, going == nil else { return }
    floor?.end()
    floor = nil
    going = Going(all: all)
    let mine = nth, asked = all.totalUnitCount
    Task { @MainActor in
      let got = await work()
      guard nth == mine else { return }
      done(got.isEmpty ? nil : got)
      if got.count < asked { Screen.say(got.isEmpty ? "That couldn’t be added" : "Some of those couldn’t be added", "Check your connection and that there’s room on this iPhone, then try again.") }
    }
    Task { @MainActor in
      try? await Task.sleep(for: .milliseconds(500))
      guard nth == mine, going != nil else { return }
      going?.bar = Downloads.coming(name, all) { [weak self] in self?.done(nil) }
    }
  }

  // MARK: - The copies

  private nonisolated static let folder = FileManager.default.temporaryDirectory.appendingPathComponent("chosen", isDirectory: true)

  /// All of them, or those that have been there longer than anything waits.
  nonisolated static func tidy(all: Bool) {
    let disk = FileManager.default
    if all {
      try? disk.removeItem(at: folder)
      return
    }
    for one in (try? disk.contentsOfDirectory(at: folder, includingPropertiesForKeys: [.creationDateKey])) ?? [] {
      if let made = try? one.resourceValues(forKeys: [.creationDateKey]).creationDate, ChooseSums.isOld(made, now: Date()) { try? disk.removeItem(at: one) }
    }
  }
  /// Somewhere for one, with a folder to itself, so that two of a name are two files.
  private nonisolated static func place(_ name: String) -> URL? {
    let own = folder.appendingPathComponent(UUID().uuidString, isDirectory: true)
    guard (try? FileManager.default.createDirectory(at: own, withIntermediateDirectories: true)) != nil else { return nil }
    return own.appendingPathComponent(WebRules.fileName(name))
  }
  private nonisolated static func keep(_ file: URL, as name: String? = nil, moves: Bool) -> URL? {
    guard let to = place(name ?? file.lastPathComponent) else { return nil }
    do {
      if moves { try FileManager.default.moveItem(at: file, to: to) } else { try FileManager.default.copyItem(at: file, to: to) }
      return to
    } catch {
      try? FileManager.default.removeItem(at: to.deletingLastPathComponent())
      return nil
    }
  }

  /// One from Files. A document that’s really a folder, as some of Apple’s are, goes as a zip, since a page takes only files.
  private nonisolated static func opened(_ file: URL, folders: Bool) -> URL? {
    let isLent = file.startAccessingSecurityScopedResource()
    defer { if isLent { file.stopAccessingSecurityScopedResource() } }
    guard (try? file.resourceValues(forKeys: [.isDirectoryKey]).isDirectory) == true else { return keep(file, moves: !folders) }
    var got: URL?
    NSFileCoordinator().coordinate(readingItemAt: file, options: folders ? [] : .forUploading, error: nil) { at in
      got = keep(at, as: file.lastPathComponent + (folders ? "" : ".zip"), moves: false)
    }
    return got
  }

  /// One from Photos, which can take a while where it’s only in iCloud.
  private nonisolated static func fetched(_ given: NSItemProvider, _ all: Progress) async -> URL? {
    let kind = given.hasItemConformingToTypeIdentifier(UTType.image.identifier) ? UTType.image : .movie
    return await withCheckedContinuation { next in
      // (it’s only there until this has been said, and it’s said on a thread of its own)
      let its = given.loadFileRepresentation(forTypeIdentifier: kind.identifier) { file, _ in next.resume(returning: file.flatMap { keep($0, moves: true) }) }
      all.addChild(its, withPendingUnitCount: 1)
    }
  }

  private nonisolated static func pdf(_ scan: ChooserScan) -> URL? {
    guard let to = place(ChooseSums.name("Scan", "pdf", Date())) else { return nil }
    let made = UIGraphicsPDFRenderer(bounds: CGRect(x: 0, y: 0, width: 595.28, height: 841.89))
    let isWritten: Void? = try? made.writePDF(to: to) { paper in
      for n in 0..<scan.its.pageCount {
        autoreleasepool {
          let photo = scan.its.imageOfPage(at: n)
          // (as a JPEG it’s a tenth of the size, and the words on it are as clear)
          let light = photo.jpegData(compressionQuality: 0.7).flatMap { UIImage(data: $0) } ?? photo
          let size = ChooseSums.page(wide: photo.size.width, high: photo.size.height), sheet = CGRect(x: 0, y: 0, width: size.wide, height: size.high)
          paper.beginPage(withBounds: sheet, pageInfo: [:])
          light.draw(in: sheet)
        }
      }
    }
    return isWritten == nil ? nil : to
  }
}

/// (it’s only read, and only by whoever’s making the PDF)
private struct ChooserScan: @unchecked Sendable { let its: VNDocumentCameraScan }
private struct ChooserGiven: @unchecked Sendable { let all: [NSItemProvider] }

extension Chooser: UIPopoverPresentationControllerDelegate {
  /// At what they pressed, and not up from the foot of the screen as a phone would have it.
  func adaptivePresentationStyle(for controller: UIPresentationController, traitCollection: UITraitCollection) -> UIModalPresentationStyle { .none }
  func presentationControllerDidDismiss(_ presentationController: UIPresentationController) { if going == nil { done(nil) } }
}

extension Chooser: PHPickerViewControllerDelegate {
  func picker(_ picker: PHPickerViewController, didFinishPicking results: [PHPickerResult]) {
    guard give != nil, going == nil else { return }
    let given = ChooserGiven(all: results.map(\.itemProvider)), n = given.all.count
    guard n > 0 else { return done(nil) }
    let all = Progress(totalUnitCount: Int64(n))
    brings(n == 1 ? "it from Photos" : "\(n) from Photos", all) {
      var got: [URL] = []
      // (one after another, in the order they were chosen)
      for one in given.all where !all.isCancelled { if let file = await Self.fetched(one, all) { got.append(file) } }
      return got
    }
  }
}

extension Chooser: UIDocumentPickerDelegate {
  func documentPicker(_ controller: UIDocumentPickerViewController, didPickDocumentsAt urls: [URL]) {
    guard !urls.isEmpty else { return done(nil) }
    let all = Progress(totalUnitCount: Int64(urls.count)), folders = want.folders
    brings(urls.count == 1 ? urls[0].lastPathComponent : "\(urls.count) files", all) {
      await Task.detached(priority: .userInitiated) {
        urls.compactMap { one -> URL? in
          defer { all.completedUnitCount += 1 }
          return all.isCancelled ? nil : Self.opened(one, folders: folders)
        }
      }.value
    }
  }
  func documentPickerWasCancelled(_ controller: UIDocumentPickerViewController) { done(nil) }
}

extension Chooser: UIImagePickerControllerDelegate, UINavigationControllerDelegate {
  func imagePickerController(_ picker: UIImagePickerController, didFinishPickingMediaWithInfo info: [UIImagePickerController.InfoKey: Any]) {
    let all = Progress(totalUnitCount: 1), film = info[.mediaURL] as? URL, photo = info[.originalImage] as? UIImage
    guard film != nil || photo != nil else { return done(nil) }
    brings(film == nil ? "your photo" : "your video", all) {
      await Task.detached(priority: .userInitiated) { () -> [URL] in
        if let film { return Self.keep(film, as: ChooseSums.name("Video", film.pathExtension.lowercased(), Date()), moves: true).map { [$0] } ?? [] }
        guard let jpeg = photo?.jpegData(compressionQuality: 0.9), let to = Self.place(ChooseSums.name("Photo", "jpg", Date())), (try? jpeg.write(to: to)) != nil else { return [] }
        return [to]
      }.value
    }
  }
  func imagePickerControllerDidCancel(_ picker: UIImagePickerController) { done(nil) }
}

extension Chooser: VNDocumentCameraViewControllerDelegate {
  func documentCameraViewController(_ controller: VNDocumentCameraViewController, didFinishWith scan: VNDocumentCameraScan) {
    guard scan.pageCount > 0 else { return done(nil) }
    let its = ChooserScan(its: scan)
    brings("your scan", Progress(totalUnitCount: 1)) { await Task.detached(priority: .userInitiated) { Self.pdf(its).map { [$0] } ?? [] }.value }
  }
  func documentCameraViewControllerDidCancel(_ controller: VNDocumentCameraViewController) { done(nil) }
  func documentCameraViewController(_ controller: VNDocumentCameraViewController, didFailWithError error: Error) {
    done(nil)
    Screen.say("That scan didn’t work", "Try it again.")
  }
}

// MARK: - What it stands on

/// A clear window over the app’s own, for as long as something’s being chosen. The sheet they pressed in may shut, or be said again, while they choose: standing
/// on that, this would go with it.
@MainActor private final class ChooserFloor: UIViewController {
  private var window: UIWindow?
  private weak var under: UIWindow?
  override var preferredStatusBarStyle: UIStatusBarStyle { StatusWords.shared.isWhite ? .lightContent : .default }

  init?(over under: UIWindow?) {
    guard let under, let scene = under.windowScene else { return nil }
    super.init(nibName: nil, bundle: nil)
    self.under = under
    let over = UIWindow(windowScene: scene)
    over.windowLevel = UIWindow.Level(rawValue: 2)
    over.backgroundColor = .clear
    over.overrideUserInterfaceStyle = under.overrideUserInterfaceStyle
    over.tintColor = UIColor(Glow.words)
    over.rootViewController = self
    over.isHidden = false
    window = over
  }
  required init?(coder: NSCoder) { nil }

  override func viewDidLoad() {
    super.viewDidLoad()
    view.backgroundColor = .clear
  }

  /// Whatever’s on it goes away as it does, and then it does too. What’s under it can be pressed at once.
  func end() {
    guard let over = window else { return }
    window = nil
    over.isUserInteractionEnabled = false
    under?.makeKey()
    if presentedViewController != nil { dismiss(animated: true) }
    Task { @MainActor in
      try? await Task.sleep(for: .milliseconds(600))
      over.isHidden = true
      over.rootViewController = nil
    }
  }
}

private struct ChooserList: View {
  let ways: [FileFrom]
  let pick: (FileFrom) -> Void
  @ScaledMetric(relativeTo: .body) private var wide: CGFloat = 210

  var body: some View {
    VStack(spacing: 0) {
      ForEach(ways, id: \.self) { way in
        Button { pick(way) } label: {
          HStack(spacing: 14) {
            Image(systemName: way.symbol).font(.system(size: 19, weight: .medium)).frame(width: 28)
            Text(way.label).font(.body.weight(.medium)).frame(maxWidth: .infinity, alignment: .leading)
          }
          .foregroundStyle(Ink.main)
          .padding(.horizontal, 18)
          .padding(.vertical, 8)
          .frame(minHeight: 48)
          .contentShape(Rectangle())
        }
        .buttonStyle(Pressing(small: 0.985))
        .accessibilityIdentifier("from:\(way.rawValue)")
      }
    }
    .padding(.vertical, 8)
    .frame(width: min(wide, 320))
  }
}
