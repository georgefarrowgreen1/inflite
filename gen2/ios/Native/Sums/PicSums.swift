import Foundation

/// Which pictures stay unpacked. Unpacked, one’s many times what it is as it came; as it came, it’s kept for as long as they’re signed in, as the page sends each only once.
enum PicSums {
  struct Held: Equatable {
    var key: String
    /// Counted up each time any is wanted.
    var asked: Int
    /// In bytes.
    var cost: Int
  }

  /// As much as is kept unpacked, in bytes: more than there is on any one page.
  static let most = 80_000_000

  static func cost(wide: Double, high: Double) -> Int { max(0, Int(wide * high) * 4) }

  /// Those to pack again, so that the rest are within `most`: what was wanted longest ago first, and never the one wanted last.
  static func over(_ all: [Held], most: Int = PicSums.most) -> [String] {
    var left = all.reduce(0) { $0 + $1.cost }, out: [String] = []
    for one in all.sorted(by: { $0.asked < $1.asked }).dropLast() {
      if left <= most { break }
      out.append(one.key)
      left -= one.cost
    }
    return out
  }
}
