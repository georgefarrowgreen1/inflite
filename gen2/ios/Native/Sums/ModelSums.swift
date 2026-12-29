import Foundation

/// Where Astra’s bike and rider are looked at from in its garage, as the web’s own engine has it (packages/astra/engine/alpine-scene.js), and
/// what their file holds (tools/model.mjs).
enum ModelSums {
  typealias V3 = SIMD3<Double>

  /// How they’re looked at. Two of them can be gone between.
  struct View: Equatable {
    /// What’s in the middle, in metres from between the wheels.
    var middle: V3
    /// How far from it, along the ground and up.
    var away: Double
    var above: Double
    /// How close: the most it is, and how much of that the shape of the space gives it.
    var most: Double
    var wide: Double

    init(_ focus: String) {
      middle = focus == "rider" ? V3(0, 1.31, -0.25) : focus == "bike" ? V3(0, 0.57, -0.07) : V3(0, 0.87, -0.03)
      away = focus == "rider" ? 1.72 : focus == "fit" ? 1.48 : 3.3
      above = focus == "fit" ? 3.15 : focus == "rider" ? 0.12 : 0.47
      most = focus == "bike" ? 5.1 : focus == "fit" ? 3.14 : 2.91
      wide = focus == "bike" ? 3.1 : focus == "fit" ? 3.05 : 2.93
    }

    func towards(_ to: View, _ k: Double) -> View {
      var v = self
      v.middle += (to.middle - middle) * k
      v.away += (to.away - away) * k
      v.above += (to.above - above) * k
      v.most += (to.most - most) * k
      v.wide += (to.wide - wide) * k
      return v
    }
  }

  /// The eye, and which ways it faces.
  struct Eye: Equatable {
    var eye: V3
    var forward: V3
    var right: V3
    var up: V3
    var light: V3
    var lens: SIMD2<Double>
  }

  static func eye(_ v: View, angle: Double, shape: Double) -> Eye {
    let a = angle * .pi / 180
    let eye = v.middle + V3(sin(a) * v.away, v.above, cos(a) * v.away)
    let forward = unit(v.middle - eye)
    let right = unit(cross(forward, V3(0, 1, 0)))
    let near = min(v.most, v.wide * shape)
    return Eye(eye: eye, forward: forward, right: right, up: cross(right, forward), light: unit(V3(sin(a + 0.64), 1.2, cos(a + 0.64))), lens: SIMD2(near / shape, near))
  }

  /// The way round from one to the other that’s the shorter, in degrees.
  static func turn(_ from: Double, _ to: Double) -> Double {
    let d = (to - from).truncatingRemainder(dividingBy: 360)
    return d > 180 ? d - 360 : d < -180 ? d + 360 : d
  }
  /// The same way round, from 0 to 359.
  static func whole(_ angle: Double) -> Int {
    let a = Int(angle.rounded()) % 360
    return a < 0 ? a + 360 : a
  }

  private static func unit(_ a: V3) -> V3 {
    let l = (a.x * a.x + a.y * a.y + a.z * a.z).squareRoot()
    return l > 0 ? a / l : a
  }
  private static func cross(_ a: V3, _ b: V3) -> V3 { V3(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x) }

  // MARK: - The file

  /// Where one of them is in it, in bytes.
  struct Shape: Equatable {
    var points: Range<Int>
    var corners: Range<Int>
  }
  /// Twelve numbers to each point: where, which way it faces, its colour, and what it’s of.
  static let stride = 48

  /// The scene as the garage lights it, then the shadow, the bike and the rider. Nothing, if it isn’t all there.
  static func shapes(_ file: [UInt8]) -> (scene: Range<Int>, shapes: [Shape])? {
    guard file.count >= 32 else { return nil }
    // (four bytes to a number, the least first)
    let head: [Int] = (0..<8).map { (i: Int) -> Int in
      let at = i * 4
      return Int(file[at]) | Int(file[at + 1]) << 8 | Int(file[at + 2]) << 16 | Int(file[at + 3]) << 24
    }
    var on = 32 + head[0]
    let scene = 32..<on
    var all: [Shape] = []
    for i in 0..<3 {
      let points = on..<(on + head[1 + i * 2] * stride)
      let corners = points.upperBound..<(points.upperBound + head[2 + i * 2] * 2)
      all.append(Shape(points: points, corners: corners))
      on = corners.upperBound
    }
    return on == file.count ? (scene, all) : nil
  }
}
