import QuickLook
import UIKit
import WebKit

/// Files the page gives: each is saved to a temporary folder and shown, from where it can be shared, saved or printed.
/// It’s deleted once it’s been looked at.
@MainActor final class Downloads: NSObject, WKDownloadDelegate {
  private var going: [ObjectIdentifier: (download: WKDownload, file: URL?)] = [:]
  private var shown: Shown?

  private static let folder = FileManager.default.temporaryDirectory.appendingPathComponent("downloads", isDirectory: true)

  /// Anything the last time left behind.
  static func tidy() { try? FileManager.default.removeItem(at: folder) }

  func take(_ download: WKDownload) {
    download.delegate = self
    going[ObjectIdentifier(download)] = (download, nil)
  }

  func download(_ download: WKDownload, decideDestinationUsing response: URLResponse, suggestedFilename: String) async -> URL? {
    let folder = Self.folder.appendingPathComponent(UUID().uuidString, isDirectory: true)
    let status = (response as? HTTPURLResponse)?.statusCode ?? 200
    guard status < 400, (try? FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)) != nil else {
      going[ObjectIdentifier(download)] = nil
      Self.failed()
      return nil
    }
    let file = folder.appendingPathComponent(WebRules.fileName(suggestedFilename))
    going[ObjectIdentifier(download)] = (download, file)
    return file
  }

  func downloadDidFinish(_ download: WKDownload) {
    guard let file = going.removeValue(forKey: ObjectIdentifier(download))?.file else { return }
    let look = QLPreviewController()
    let shown = Shown(file)
    look.dataSource = shown
    look.delegate = shown
    self.shown = shown
    Screen.show(look)
  }

  func download(_ download: WKDownload, didFailWithError error: Error, resumeData: Data?) {
    guard let was = going.removeValue(forKey: ObjectIdentifier(download)) else { return }
    if let file = was.file { try? FileManager.default.removeItem(at: file.deletingLastPathComponent()) }
    if (error as? URLError)?.code != .cancelled { Self.failed() }
  }

  private static func failed() { Screen.say("That file couldn’t be saved", "Check your connection and try again.") }
}

/// One file, for as long as it’s being looked at.
private final class Shown: NSObject, QLPreviewControllerDataSource, QLPreviewControllerDelegate {
  private let file: URL
  init(_ file: URL) { self.file = file }

  func numberOfPreviewItems(in controller: QLPreviewController) -> Int { 1 }
  func previewController(_ controller: QLPreviewController, previewItemAt index: Int) -> QLPreviewItem { file as NSURL }
  func previewControllerDidDismiss(_ controller: QLPreviewController) { try? FileManager.default.removeItem(at: file.deletingLastPathComponent()) }
}
