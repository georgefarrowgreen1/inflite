import Foundation

/// What a sort of spending, or of file, is drawn in. Each says its place on a scale (`ink`, 0 to 0.7), and these are six colours to tell apart, not steps of one: on Fitness’s scale food and bills are
/// nearly the same blue. Any two are at least 15 apart to somebody who sees every colour and 7 to somebody who doesn’t, in the light and the dark (and each has its name under it). Pure, and tested.
enum ShelfHue {
  static let places: [Double] = [0.04, 0.18, 0.33, 0.46, 0.58, 0.7]
  /// Blue, green, yellow, violet, pink, red. `packages/ui/src/tokens.css` has the same six, `--sort-1` to `--sort-6`.
  static let dark: [UInt32] = [0x5ba3ff, 0x3ecf9a, 0xffc64d, 0x7c4dff, 0xe07bd0, 0xff6a4d]
  static let light: [UInt32] = [0x1c79fd, 0x10846b, 0xd99a00, 0x7d1fc0, 0xe65cb8, 0xc04009]

  /// Which of the six: the nearest, whatever was said.
  static func at(_ ink: Double) -> Int {
    guard ink.isFinite else { return 0 }
    return places.indices.min { abs(places[$0] - ink) < abs(places[$1] - ink) } ?? 0
  }
}
