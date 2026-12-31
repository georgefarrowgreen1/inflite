import Foundation

/// Somewhere a file can come from.
enum FileFrom: String, CaseIterable {
  case photos, camera, scan, files

  var label: String {
    switch self {
    case .photos: "Photos"
    case .camera: "Camera"
    case .scan: "Scan"
    case .files: "Files"
    }
  }
  var symbol: String {
    switch self {
    case .photos: "photo.on.rectangle"
    case .camera: "camera"
    case .scan: "doc.viewfinder"
    case .files: "folder"
    }
  }
}

/// What a page’s file field asks for, as the app reads it there (App/Chooser.swift). Pure, and tested.
struct FileWant: Equatable {
  /// As HTML has them, in small letters: a kind (`image/*`, `text/csv`) or an ending (`.gpx`). None: anything at all.
  var kinds: [String] = []
  var many = false
  /// A folder, and what’s in it.
  var folders = false
  /// Straight to the camera: the one that faces away, or the one that faces them.
  var camera: Facing?
  enum Facing { case away, them }

  init(kinds: [String] = [], many: Bool = false, folders: Bool = false, camera: Facing? = nil) {
    self.kinds = kinds
    self.many = many
    self.folders = folders
    self.camera = camera
  }
  /// `said`: what the page’s field had written on it. Nothing, when that couldn’t be read: then it’s anything.
  init(_ said: [String: Any], many: Bool, folders: Bool) {
    let kinds = (said["accept"] as? String ?? "").lowercased().split(separator: ",").map { $0.trimmingCharacters(in: .whitespaces) }.filter { !$0.isEmpty }
    self.init(kinds: kinds, many: many, folders: folders, camera: (said["capture"] as? String).map { $0.lowercased() == "user" ? .them : .away })
  }

  private func takes(_ sort: String, endings: Set<String>) -> Bool {
    kinds.isEmpty || kinds.contains { $0 == "*/*" || $0.hasPrefix(sort) || endings.contains($0) }
  }
  var pictures: Bool { takes("image/", endings: [".jpg", ".jpeg", ".png", ".heic", ".gif", ".webp"]) }
  var films: Bool { takes("video/", endings: [".mp4", ".mov", ".m4v"]) }
  /// A scan’s a PDF.
  var pages: Bool { takes("application/pdf", endings: [".pdf"]) }
  /// Whether it’s asked for by its ending. This iPhone hasn’t heard of every kind of file, and would hide those: so they’re all there to choose, and
  /// whoever gets one says if it’s the wrong sort, as they do anyway.
  var byEnding: Bool { kinds.contains { $0.hasPrefix(".") } }

  /// Where it could come from, in the order they’re offered. Only one: there’s nothing to ask. `camera`, `scan`: this iPhone can.
  func ways(camera hasCamera: Bool, scan canScan: Bool) -> [FileFrom] {
    if folders { return [.files] }
    let seen = pictures || films
    if camera != nil, hasCamera, seen { return [.camera] }
    return FileFrom.allCases.filter {
      switch $0 {
      case .photos: seen
      case .camera: seen && hasCamera
      case .scan: pages && canScan
      case .files: true
      }
    }
  }
}

enum ChooseSums {
  /// What something that was never a file before is called: when it was made, which is what they’d look for it by.
  static func name(_ what: String, _ ending: String, _ at: Date, _ zone: TimeZone = .current) -> String {
    let words = DateFormatter()
    words.locale = Locale(identifier: "en_GB")
    words.timeZone = zone
    words.dateFormat = "d MMMM yyyy, HH.mm"
    return "\(what) \(words.string(from: at)).\(ending)"
  }

  /// A scanned page on paper: as long as A4 is, and as wide as it was.
  static func page(wide: Double, high: Double) -> (wide: Double, high: Double) {
    let long = 841.89
    guard wide > 0, high > 0 else { return (595.28, long) }
    return wide > high ? (long, long * high / wide) : (long * wide / high, long)
  }

  /// How long a copy may be kept while the page that has it is still open: it may be waiting to be sent.
  static let longest: TimeInterval = 48 * 3600
  static func isOld(_ made: Date, now: Date) -> Bool { now.timeIntervalSince(made) > longest }

  /// How long after a finger’s been somewhere what’s pressed can be taken to be there. Without one (VoiceOver, a keyboard), it was pressed some other way.
  static let soon: TimeInterval = 1.5
}
