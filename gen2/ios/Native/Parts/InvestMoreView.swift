import SwiftUI

/// A part of the pages for an investment and a company, drawn. `id` is the part’s, for what’s pressed.
struct InvestMoreView: View {
  let part: InvestMore
  let id: String

  var body: some View {
    switch part {
    case .stock(let p): InvestStock(part: p)
    case .mine(let p): InvestMine(part: p)
    case .sits(let p): InvestSits(part: p)
    case .about(let p): InvestAbout(part: p)
    }
  }
}

/// A company’s two colours, and its line’s. Nobody has said what they are, so each has a quiet one, and always the same.
struct InvestInk {
  let top: Color
  let foot: Color
  let line: Color

  private static let all: [(UInt32, UInt32, UInt32)] = [
    (0x6fb4ee, 0x2f6fc4, 0x3f86d6), (0x8ea2ff, 0x4657c9, 0x6a74d8), (0x5ab8c9, 0x17707f, 0x2f9fae),
    (0xb9a2ff, 0x6c4fd0, 0x8f78e6), (0x58c7b4, 0x167a6c, 0x1f9d74), (0xe8a23a, 0xa4570f, 0xd98a1c),
  ]
  init(_ ink: Int) {
    let two = Self.all[min(Self.all.count - 1, max(0, ink))]
    top = Glow.hex(two.0)
    foot = Glow.hex(two.1)
    line = Glow.hex(two.2)
  }

  /// Up or down, as words.
  static func words(_ tone: StockBit.Told.Tone?, dark: Bool) -> AnyShapeStyle {
    switch tone {
    case .up: return AnyShapeStyle(dark ? Glow.hex(0x5fd6a8) : Glow.hex(0x117a55))
    case .down: return AnyShapeStyle(dark ? Glow.hex(0xff9c94) : Glow.hex(0xbe3f38))
    case nil: return AnyShapeStyle(Ink.soft)
    }
  }
}
