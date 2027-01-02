import Foundation

extension InputPart {
  /// What it holds while it’s empty is its own name, so the name isn’t said over it as well: it’s in the box, and small at the top of it once there’s something else there.
  var isNamedInside: Bool {
    func plain(_ words: String) -> String { words.trimmingCharacters(in: CharacterSet(charactersIn: ".… ")).lowercased() }
    guard let holds, !["date", "time", "datetime-local", "color"].contains(kind) else { return false }
    return !plain(label).isEmpty && plain(holds) == plain(label)
  }
}
