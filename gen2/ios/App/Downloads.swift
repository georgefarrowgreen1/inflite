import QuickLook
import SwiftUI
import UIKit
import WebKit

/// Files the page gives: each is saved to a temporary folder and shown, from where it can be shared, saved or printed.
/// It’s deleted once it’s been looked at. One that takes a moment says that it’s coming, how far it’s got, and can be stopped.
@MainActor final class Downloads: NSObject, WKDownloadDelegate {
  private struct Going {
    let download: WKDownload
    let address: URL?
    var file: URL?
    var bar: ComingBar?
  }
  private var going: [ObjectIdentifier: Going] = [:]
  /// Each for as long as its own preview is up: a preview holds on to neither what it shows nor who it tells.
  private var shown: [ObjectIdentifier: Shown] = [:]
  private lazy var bars: UIStackView = {
    let all = UIStackView()
    all.axis = .vertical
    all.spacing = 8
    all.translatesAutoresizingMaskIntoConstraints = false
    all.widthAnchor.constraint(lessThanOrEqualToConstant: 480).isActive = true
    return all
  }()

  private static let folder = FileManager.default.temporaryDirectory.appendingPathComponent("downloads", isDirectory: true)
  /// How long one has before it says that it’s coming. Most are here by then.
  private static let moment = Duration.milliseconds(500)
  private static weak var one: Downloads?

  override init() {
    super.init()
    Self.one = self
  }

  /// Anything the last time left behind, and anything on its way.
  static func tidy() {
    if let one { for id in Array(one.going.keys) { one.stop(id) } }
    try? FileManager.default.removeItem(at: folder)
  }

  func take(_ download: WKDownload) {
    let address = download.originalRequest?.url
    // (pressed twice: it’s on its way already)
    if going.values.contains(where: { WebRules.isSameFile($0.address, address) }) {
      download.cancel { _ in }
      return
    }
    download.delegate = self
    let id = ObjectIdentifier(download)
    going[id] = Going(download: download, address: address)
    Task { [weak self] in
      try? await Task.sleep(for: Self.moment)
      self?.say(download)
    }
  }

  func download(_ download: WKDownload, decideDestinationUsing response: URLResponse, suggestedFilename: String) async -> URL? {
    let id = ObjectIdentifier(download)
    // (stopped before it had begun to come)
    guard going[id] != nil else { return nil }
    let folder = Self.folder.appendingPathComponent(UUID().uuidString, isDirectory: true)
    let status = (response as? HTTPURLResponse)?.statusCode ?? 200
    guard status < 400, (try? FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)) != nil else {
      end(id)
      Self.failed()
      return nil
    }
    let file = folder.appendingPathComponent(WebRules.fileName(suggestedFilename))
    going[id]?.file = file
    going[id]?.bar?.name = file.lastPathComponent
    return file
  }

  func downloadDidFinish(_ download: WKDownload) {
    guard let file = end(ObjectIdentifier(download))?.file else { return }
    let look = QLPreviewController(), id = ObjectIdentifier(look)
    let one = Shown(file) { [weak self] in self?.shown[id] = nil }
    look.dataSource = one
    look.delegate = one
    shown[id] = one
    // (nothing to show it over, so nothing would ever say that it’s been looked at)
    if !Screen.show(look) { one.done() }
  }

  func download(_ download: WKDownload, didFailWithError error: Error, resumeData: Data?) {
    guard let was = end(ObjectIdentifier(download)) else { return }
    if let file = was.file { Self.forget(file) }
    if (error as? URLError)?.code != .cancelled { Self.failed() }
  }

  /// Not on its way any more, however that came about.
  @discardableResult private func end(_ id: ObjectIdentifier) -> Going? {
    guard let was = going.removeValue(forKey: id) else { return nil }
    was.bar?.removeFromSuperview()
    if bars.arrangedSubviews.isEmpty { bars.removeFromSuperview() }
    return was
  }

  private func stop(_ id: ObjectIdentifier) {
    guard let was = end(id) else { return }
    let file = was.file
    was.download.cancel { _ in if let file { Downloads.forget(file) } }
  }

  /// Over whatever’s there, since a page of the app’s own covers the one that gave it.
  private func say(_ download: WKDownload) {
    let id = ObjectIdentifier(download)
    guard let its = going[id], its.bar == nil, let window = Screen.window else { return }
    let bar = ComingBar(download.progress) { [weak self] in self?.stop(id) }
    bar.name = its.file?.lastPathComponent
    going[id]?.bar = bar
    put(bar, over: window)
  }

  /// Something else that takes a moment, said in the same place until it’s come: what they chose for the page (App/Chooser.swift).
  static func coming(_ name: String, _ progress: Progress, stops: @escaping () -> Void) -> UIView? {
    guard let one, let window = Screen.window else { return nil }
    let bar = ComingBar(progress, stops: stops)
    bar.name = name
    one.put(bar, over: window)
    return bar
  }
  static func came(_ bar: UIView?) {
    guard let bar else { return }
    bar.removeFromSuperview()
    if let one, one.bars.arrangedSubviews.isEmpty { one.bars.removeFromSuperview() }
  }

  private func put(_ bar: ComingBar, over window: UIWindow) {
    if bars.superview !== window {
      bars.removeFromSuperview()
      window.addSubview(bars)
      let sides = window.safeAreaLayoutGuide
      let wide = bars.widthAnchor.constraint(equalTo: sides.widthAnchor, constant: -32)
      wide.priority = .defaultHigh
      NSLayoutConstraint.activate([
        wide, bars.centerXAnchor.constraint(equalTo: sides.centerXAnchor),
        // (clear of the bar along the bottom)
        bars.bottomAnchor.constraint(equalTo: sides.bottomAnchor, constant: -84),
      ])
    }
    window.bringSubviewToFront(bars)
    bars.addArrangedSubview(bar)
    UIAccessibility.post(notification: .announcement, argument: bar.says)
  }

  fileprivate nonisolated static func forget(_ file: URL) { try? FileManager.default.removeItem(at: file.deletingLastPathComponent()) }
  private static func failed() { Screen.say("That file couldn’t be saved", "Check your connection and try again.") }
}

/// One that’s on its way: its name, how far it’s got, and Stop.
private final class ComingBar: UIVisualEffectView {
  private let words = UILabel()
  private let stops: () -> Void
  var name: String? { didSet { words.text = says } }
  var says: String { name.map { "Getting \($0)" } ?? "Getting your file" }

  init(_ progress: Progress, stops: @escaping () -> Void) {
    self.stops = stops
    super.init(effect: UIBlurEffect(style: .systemThickMaterial))
    layer.cornerRadius = 22
    layer.cornerCurve = .continuous
    clipsToBounds = true

    words.text = says
    words.font = .preferredFont(forTextStyle: .subheadline)
    words.adjustsFontForContentSizeCategory = true
    words.textColor = .label
    words.numberOfLines = 2
    words.lineBreakMode = .byTruncatingMiddle

    // (it follows how far it’s got by itself. How long it is may never be said, and then it stays empty)
    let along = UIProgressView(progressViewStyle: .default)
    along.observedProgress = progress
    along.progressTintColor = UIColor(Glow.accent)
    along.accessibilityLabel = "How far it’s got"

    let stop = UIButton(type: .system)
    stop.setTitle("Stop", for: .normal)
    stop.titleLabel?.font = .preferredFont(forTextStyle: .headline)
    stop.titleLabel?.adjustsFontForContentSizeCategory = true
    stop.tintColor = UIColor(Glow.words)
    stop.addAction(UIAction { [weak self] _ in self?.stops() }, for: .touchUpInside)
    stop.setContentHuggingPriority(.required, for: .horizontal)
    stop.setContentCompressionResistancePriority(.required, for: .horizontal)

    let left = UIStackView(arrangedSubviews: [words, along])
    left.axis = .vertical
    left.spacing = 8
    let all = UIStackView(arrangedSubviews: [left, stop])
    all.alignment = .center
    all.spacing = 16
    all.translatesAutoresizingMaskIntoConstraints = false
    contentView.addSubview(all)
    NSLayoutConstraint.activate([
      all.leadingAnchor.constraint(equalTo: contentView.leadingAnchor, constant: 18), all.trailingAnchor.constraint(equalTo: contentView.trailingAnchor, constant: -18),
      all.topAnchor.constraint(equalTo: contentView.topAnchor, constant: 10), all.bottomAnchor.constraint(equalTo: contentView.bottomAnchor, constant: -10),
      stop.heightAnchor.constraint(greaterThanOrEqualToConstant: 44), stop.widthAnchor.constraint(greaterThanOrEqualToConstant: 44),
    ])
  }

  required init?(coder: NSCoder) { nil }
}

/// One file, for as long as it’s being looked at.
private final class Shown: NSObject, QLPreviewControllerDataSource, QLPreviewControllerDelegate {
  private let file: URL
  private let gone: () -> Void
  init(_ file: URL, gone: @escaping () -> Void) {
    self.file = file
    self.gone = gone
  }

  func done() {
    Downloads.forget(file)
    gone()
  }

  func numberOfPreviewItems(in controller: QLPreviewController) -> Int { 1 }
  func previewController(_ controller: QLPreviewController, previewItemAt index: Int) -> QLPreviewItem { file as NSURL }
  func previewControllerDidDismiss(_ controller: QLPreviewController) { done() }
}
