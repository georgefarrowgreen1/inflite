import SwiftUI
import UIKit

/// InFlite’s own names for its glyphs (packages/ui/src/glyphs.tsx), as Apple’s symbols. Words beside it say what it is, so
/// VoiceOver doesn’t.
struct Glyph: View {
  private let name: String
  @ScaledMetric private var size: CGFloat

  init(_ name: String, size: CGFloat = 22) {
    self.name = name
    _size = ScaledMetric(wrappedValue: size, relativeTo: .body)
  }

  var body: some View {
    Image(systemName: Self.symbol(name))
      .font(.system(size: size * 0.86, weight: .medium))
      .frame(minWidth: size, minHeight: size)
      .accessibilityHidden(true)
  }

  @MainActor private static var known: [String: String] = [:]

  /// One that this iOS hasn’t got would draw nothing at all: a circle, then.
  @MainActor static func symbol(_ name: String) -> String {
    if let had = known[name] { return had }
    let want = symbols[name] ?? "circle"
    let has = UIImage(systemName: want) == nil ? "circle" : want
    known[name] = has
    return has
  }

  private static let symbols: [String: String] = [
    "day": "sun.max", "people": "person.2", "library": "square.stack", "back": "chevron.left", "next": "chevron.right", "down": "chevron.down",
    "close": "xmark", "plus": "plus", "check": "checkmark", "search": "magnifyingglass", "send": "arrow.up", "mic": "mic", "stop": "stop.fill",
    "more": "ellipsis", "undo": "arrow.uturn.backward", "redo": "arrow.uturn.forward", "grip": "line.3.horizontal", "edit": "pencil", "bin": "trash",
    "pin": "mappin.and.ellipse", "clock": "clock", "bell": "bell", "repeat": "repeat", "lock": "lock", "share": "square.and.arrow.up", "key": "key",
    "link": "link", "archive": "archivebox", "reply": "arrowshape.turn.up.left", "forward": "arrowshape.turn.up.right", "spam": "exclamationmark.octagon",
    "print": "printer", "bold": "bold", "italic": "italic", "quote": "text.quote", "gear": "slider.horizontal.3", "file": "doc", "note": "note.text",
    "folder": "folder", "trip": "suitcase", "route": "point.topleft.down.to.point.bottomright.curvepath", "list": "list.bullet", "bird": "bird",
    "mail": "envelope", "chat": "bubble.left", "chats": "bubble.left.fill", "calendar": "calendar", "camera": "camera", "image": "photo", "attach": "paperclip", "weather": "cloud",
    "fitness": "waveform.path.ecg", "money": "sterlingsign.circle", "astra": "sparkles", "status": "waveform.path.ecg", "sun": "sun.max", "cloud": "cloud",
    "rain": "cloud.rain", "snow": "cloud.snow", "frost": "snowflake", "storm": "cloud.bolt.rain", "fog": "cloud.fog", "wind": "wind", "moon": "moon.stars", "home": "house",
    "play": "play.fill", "pause": "pause.fill", "part": "cloud.sun", "alert": "exclamationmark.triangle", "eye": "eye", "waves": "water.waves",
    "gauge": "gauge.with.dots.needle.33percent", "sunrise": "sunrise", "drop": "drop", "emoji": "face.smiling", "video": "video", "locate": "location",
    "larger": "arrow.up.left.and.arrow.down.right", "minus": "minus", "up": "arrow.up", "fell": "arrow.down", "record": "record.circle",
    "bike": "bicycle", "shoes": "figure.walk", "lap": "stopwatch", "flag": "flag", "heart": "heart", "doctor": "cross", "computer": "iphone", "phone": "phone",
    "bolt": "bolt.fill", "mountain": "mountain.2", "battery": "battery.50percent", "sound": "speaker.wave.2", "walk": "figure.walk", "run": "figure.run",
    "turn:left": "arrow.turn.up.left", "turn:right": "arrow.turn.up.right", "turn:slight-left": "arrow.up.left", "turn:slight-right": "arrow.up.right",
    "turn:sharp-left": "arrow.turn.left.down", "turn:sharp-right": "arrow.turn.right.down", "turn:back": "arrow.uturn.down", "turn:roundabout": "arrow.triangle.2.circlepath",
    "ill": "medical.thermometer", "plaster": "bandage", "copy": "doc.on.doc", "select": "text.cursor", "tv": "tv",
  ]
}
