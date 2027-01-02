import SwiftUI

/// Large figures are set close together, and the closeness belongs between them. SwiftUI’s own `.tracking` puts it after the last one too, so the
/// words end before their last figure does: one that rolls is drawn only inside its own edges, and the side of a 5 or an 8 was cut off.
enum CloseText {
  static func made(_ value: String, by: CGFloat) -> AttributedString {
    var all = AttributedString(value)
    if let last = all.characters.indices.last, last > all.startIndex { all[all.startIndex..<last].swiftUI.tracking = by }
    return all
  }
}

extension Text {
  /// A figure with its parts this much closer, and all of its last one.
  static func close(_ value: String, by: CGFloat) -> Text { Text(CloseText.made(value, by: by)) }
}
