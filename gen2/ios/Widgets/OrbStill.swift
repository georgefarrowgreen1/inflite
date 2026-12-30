import Foundation

/// The orb at rest, as numbers: askOrb in Native/Frame/Orb.metal with no time gone by. That one’s first, then this.
enum OrbStill {
  /// Red, green, blue and how solid, already multiplied by it, from the top left.
  static func pixels(side: Int, colours: [Float]) -> [UInt8] {
    var out = [UInt8](repeating: 0, count: side * side * 4)
    guard colours.count >= 18, side > 1 else { return out }
    let linear = colours.map { pow(Double($0), 2.2) }, fine = 2.1 / Double(side)
    let at = (0..<6).map { i -> (x: Double, y: Double) in
      let b = 3.6652 + Double(i) * 1.0472
      return (sin(b) * 0.66, cos(b) * 0.66)
    }
    for row in 0..<side {
      for column in 0..<side {
        // (1.05 rather than 1.3: only the live one needs room to breathe)
        let x = ((Double(column) + 0.5) / Double(side) * 2 - 1) * 1.05, y = (1 - (Double(row) + 0.5) / Double(side) * 2) * 1.05
        let a = atan2(y, x), d = (x * x + y * y).squareRoot() / (1 + 0.015 * cos(4 * a - 1.74) + 0.005 * cos(3 * a + 2.93))
        let edge = min(1, max(0, (d - 1 + fine * 1.2) / (fine * 2.4))), cover = 1 - edge * edge * (3 - 2 * edge)
        guard cover > 0 else { continue }
        var sum = 0.0, mixed = (0.0, 0.0, 0.0)
        for i in 0..<6 {
          let ex = x - at[i].x, ey = y - at[i].y, w = exp(-(ex * ex + ey * ey) * 4.9)
          mixed.0 += linear[i * 3] * w
          mixed.1 += linear[i * 3 + 1] * w
          mixed.2 += linear[i * 3 + 2] * w
          sum += w
        }
        let p = (row * side + column) * 4
        for (k, v) in [mixed.0, mixed.1, mixed.2].enumerated() { out[p + k] = UInt8(min(255, max(0, pow(v / sum, 1 / 2.2) * cover * 255 + 0.5))) }
        out[p + 3] = UInt8(cover * 255 + 0.5)
      }
    }
    return out
  }
}
