// The blocks of a session: as wide as each part’s long and as high as it’s hard, bright behind them and faint to come, with the one they’re in cut at now. In the app and the widgets both.
import SwiftUI

extension InsideTone {
  static func colour(_ h: UInt32) -> Color { Color(red: Double((h >> 16) & 0xff) / 255, green: Double((h >> 8) & 0xff) / 255, blue: Double(h & 0xff) / 255) }
  var ink: Color { Self.colour(words) }
  var done: Color { Self.colour(block) }
  var next: Color { done.opacity(0.38) }
}

struct InsideBlocks: View {
  let bits: [InsideBit]
  /// How much of it’s behind them, 0 to 1.
  let at: Double
  let tall: CGFloat

  var body: some View {
    ZStack {
      ForEach(InsideTone.allCases, id: \.self) { tone in
        let its = InsideBlockShape(bits: bits, tone: tone)
        its.fill(tone.next)
        its.fill(tone.done).mask { InsideBehind(wides: bits.map(\.wide), at: at) }
      }
    }
    .frame(height: tall)
    .frame(maxWidth: .infinity)
    .accessibilityHidden(true)
  }
}

/// All the blocks of one tone.
private struct InsideBlockShape: Shape {
  let bits: [InsideBit]
  let tone: InsideTone

  func path(in rect: CGRect) -> Path {
    let lay = InsideLay(bits.map(\.wide), room: Double(rect.width))
    var path = Path()
    guard bits.contains(where: { $0.wide > 0 }) else { return path }
    for (i, bit) in bits.enumerated() where InsideTone(bit.tone) == tone {
      let its = lay.block(i), wide = CGFloat(max(1, its.wide)), high = max(4, rect.height * CGFloat(min(1, max(0, bit.high)))), round = min(4, wide / 2, high / 2)
      path.addRoundedRect(in: CGRect(x: rect.minX + CGFloat(its.x), y: rect.maxY - high, width: wide, height: high), cornerSize: CGSize(width: round, height: round), style: .continuous)
    }
    return path
  }
}
private struct InsideBehind: Shape {
  let wides: [Double]
  let at: Double

  func path(in rect: CGRect) -> Path {
    Path(CGRect(x: rect.minX, y: rect.minY, width: CGFloat(InsideLay(wides, room: Double(rect.width)).x(at)), height: rect.height))
  }
}
