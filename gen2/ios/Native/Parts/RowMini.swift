import SwiftUI

/// What one thing that’s kept looks like, as small as a row: lines written in the colours of the page, or a sheet of paper. Which lines they are goes by what it’s called, so that one’s told from the next and each is always the same.
struct RowMini: View {
  let kind: String
  let id: String
  @Environment(\.colorScheme) private var scheme

  private static let lines: [[[Double]]] = [[[11, 14], [12, 6, 9], [6, 13]], [[16, 9], [7, 12, 8], [13, 7]], [[8, 18], [14, 11], [9, 6, 10]], [[20], [8, 9, 12], [15]]]

  var body: some View {
    let isPaper: Bool = kind == "paper", isDark: Bool = scheme == .dark, which: Int = id.unicodeScalars.reduce(0) { ($0 &* 31 &+ Int($1.value)) & 0xffff } % Self.lines.count
    Canvas { paint, _ in
      if isPaper { Self.paper(&paint, isDark: isDark) } else if kind == "list" { Self.list(&paint, which, scheme) } else { Self.note(&paint, which, scheme) }
    }
    .frame(width: 44, height: 44)
    .accessibilityHidden(true)
  }

  private static func bar(_ x: Double, _ y: Double, _ wide: Double, _ tall: Double) -> Path { Path(roundedRect: CGRect(x: x, y: y, width: wide, height: tall), cornerRadius: CGFloat(tall / 2), style: .continuous) }
  private static func paper(_ paint: inout GraphicsContext, isDark: Bool) {
    let sheet = Path(roundedRect: CGRect(x: 6.5, y: 2.5, width: 31, height: 39), cornerRadius: 4.5, style: .continuous)
    let face: Color = isDark ? Color(red: 0.90, green: 0.906, blue: 0.933) : Color.white, rim: Color = isDark ? Color.black.opacity(0.45) : Color(red: 0.235, green: 0.235, blue: 0.353).opacity(0.24)
    paint.fill(sheet, with: .color(face))
    paint.stroke(sheet, with: .color(rim), lineWidth: 0.8)
    paint.fill(bar(11.5, 8.5, 13, 3.4), with: .color(Color(red: 0.294, green: 0.302, blue: 0.361)))
    for (y, wide) in [(16.0, 21.0), (21.0, 21.0), (26.0, 15.0)] { paint.fill(bar(11.5, y, wide, 2.2), with: .color(Color(red: 0.706, green: 0.718, blue: 0.776))) }
  }
  private static func note(_ paint: inout GraphicsContext, _ which: Int, _ scheme: ColorScheme) {
    let tops: [Double] = [7, 19, 30]
    for (row, all) in lines[which].enumerated() {
      var x = 3.0
      for wide in all {
        let hue: Double = row == 0 ? 0.54 : 0.05 + (x - 3) / 38 * 0.32
        paint.fill(bar(x, tops[row], wide, row == 0 ? 7.5 : 6), with: .color(FitsInk.of(hue, scheme)))
        x += wide + 3
      }
    }
  }
  /// The same, each line with somewhere to tick it.
  private static func list(_ paint: inout GraphicsContext, _ which: Int, _ scheme: ColorScheme) {
    for row in 0..<3 {
      let y: Double = [6, 18.5, 31][row], wide: Double = 12 + Double((which + row * 2) % 4) * 3.5
      paint.stroke(Path(ellipseIn: CGRect(x: 4, y: y, width: 7.5, height: 7.5)), with: .color(FitsInk.of(0.54, scheme)), lineWidth: 1.8)
      paint.fill(bar(16, y + 0.75, wide, 6), with: .color(FitsInk.of(0.05 + Double(row) * 0.14, scheme)))
    }
  }
}
