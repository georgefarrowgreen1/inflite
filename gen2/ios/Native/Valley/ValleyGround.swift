import Foundation
#if canImport(Compression)
import Compression
#endif

/// The valley’s ground, its colours and its trees: Blender’s, kept in Valley/Ground as plain bytes packed with raw deflate, so nothing
/// that reads pictures can touch them (the heights are sixteen bits, and any colour matching would break them). Worked out off the main thread.
///
/// - `valley-height`: 1024 × 1024, a value a place, row by row from the south. Each is what’s left after guessing it from the places to
///   its left, below and between (left + below - between), folded so that small ones are small either way; every low byte, then every high one.
/// - `valley-forest`: 1024 × 1024, how thick the trees are.
/// - `valley-tint`: 1024 × 1024, red, green and blue: the ground’s colour, as the square root of the light.
/// - `valley-trees`: 768 × 256, red, green, blue and how solid: six trees side by side, the last one bare.
struct ValleyGround {
  static let n = 1024
  /// Kilometres across; its west edge; its south edge.
  static let size = 14.0
  static let west = -7.0
  static let south = 0.9
  static let treesAcross = 768
  static let treesDown = 256
  /// The ground’s drawn in squares of 64 places a side, 16 each way.
  static let squares = 16

  enum Wrong: Error { case missing, damaged }

  /// Sixteen bits a place, as they go to the GPU: `value / 65535 * 3 - 0.09` km.
  private(set) var heights: [UInt16]
  /// The same in km.
  let high: [Float]
  private(set) var forest: [UInt8]
  /// Which way the ground faces (x, z), how open it is to the sky, and how thick the trees are.
  private(set) var facing: [UInt8]
  private(set) var tint: [UInt8]
  private(set) var atlas: [UInt8]

  /// A square of the ground, or of the trees on it: a ball that holds it all, so what’s out of sight isn’t drawn.
  struct Square {
    var x: Int32
    var y: Int32
    var middle: SIMD3<Float>
    var reach: Float
    /// Which trees stand on it.
    var first = 0
    var count = 0
  }
  /// Two for each tree: where it stands and how tall; then its kind, how wide, a number of its own, and which way round.
  private(set) var trees: [SIMD4<Float>]
  let squares: [Square]
  /// How long each part of getting it took, in seconds, for Speed’s Copy: reading and unpacking it, which way it faces, and its trees.
  private(set) var took = (read: 0.0, facing: 0.0, planted: 0.0)
  private static let opened = ContinuousClock.now
  /// Seconds, to take one from another. (Not the phone’s own time since it started, which Apple wants a reason for: tools/test/ios-privacy.test.ts)
  private static var clock: Double { (ContinuousClock.now - opened) / .seconds(1) }

  // MARK: - Reading it

  static func read(_ part: (String) -> URL? = { Bundle.main.url(forResource: $0, withExtension: "bin") }) throws -> ValleyGround {
    func open(_ name: String, _ count: Int) throws -> [UInt8] {
      guard let url = part(name) else { throw Wrong.missing }
      return try unpacked(try Data(contentsOf: url, options: .mappedIfSafe), count)
    }
    let began = clock
    var its = try ValleyGround(
      packed: try open("valley-height", n * n * 2), forest: try open("valley-forest", n * n), tint: try open("valley-tint", n * n * 3),
      atlas: try open("valley-trees", treesAcross * treesDown * 4))
    its.took.read = clock - began - its.took.facing - its.took.planted
    return its
  }

  static func unpacked(_ data: Data, _ count: Int) throws -> [UInt8] {
    #if canImport(Compression)
    var out = [UInt8](repeating: 0, count: count)
    let got: Int = out.withUnsafeMutableBufferPointer { (to: inout UnsafeMutableBufferPointer<UInt8>) -> Int in
      let start = to.baseAddress!
      return data.withUnsafeBytes { (from: UnsafeRawBufferPointer) -> Int in
        guard let bytes = from.bindMemory(to: UInt8.self).baseAddress else { return 0 }
        return compression_decode_buffer(start, count, bytes, data.count, nil, COMPRESSION_ZLIB)
      }
    }
    guard got == count else { throw Wrong.damaged }
    return out
    #else
    throw Wrong.missing
    #endif
  }

  init(packed: [UInt8], forest: [UInt8], tint: [UInt8], atlas: [UInt8]) throws {
    let n = Self.n
    guard packed.count == n * n * 2, forest.count == n * n, tint.count == n * n * 3, atlas.count == Self.treesAcross * Self.treesDown * 4 else { throw Wrong.damaged }
    var heights = [UInt16](repeating: 0, count: n * n)
    heights.withUnsafeMutableBufferPointer { h in
      packed.withUnsafeBufferPointer { p in
        for j in 0..<n {
          for i in 0..<n {
            let k = j * n + i
            let z = UInt16(p[k]) | UInt16(p[n * n + k]) << 8
            let left = (z >> 1) ^ (0 &- (z & 1))
            let a: UInt16 = i > 0 ? h[k - 1] : 0
            let b: UInt16 = j > 0 ? h[k - n] : 0
            let c: UInt16 = i > 0 && j > 0 ? h[k - n - 1] : 0
            h[k] = left &+ a &+ b &- c
          }
        }
      }
    }
    let high = heights.map { (v: UInt16) -> Float in
      let km: Double = Double(v) / 65535 * 3 - 0.09
      return Float(km)
    }
    self.heights = heights
    self.high = high
    self.forest = forest
    self.tint = tint
    self.atlas = atlas
    let began = Self.clock
    facing = Self.facing(high, forest)
    let faced = Self.clock
    (trees, squares) = Self.planted(high, forest)
    took.facing = faced - began
    took.planted = Self.clock - faced
  }

  /// It’s all with the GPU now. What’s asked of it here from then on is only how high it is, and its squares.
  mutating func sent() {
    heights = []
    forest = []
    facing = []
    tint = []
    atlas = []
    trees = []
  }

  /// How high the ground is somewhere, between the places it’s known.
  func at(_ x: Double, _ z: Double) -> Double { high.withUnsafeBufferPointer { Self.at($0, x, z) } }

  private static func at(_ high: UnsafeBufferPointer<Float>, _ x: Double, _ z: Double) -> Double {
    let i = min(Double(n) - 1.01, max(0, (x - west) / size * Double(n) - 0.5))
    let j = min(Double(n) - 1.01, max(0, (south - z) / size * Double(n) - 0.5))
    let a = Int(i)
    let b = Int(j)
    let u = i - Double(a)
    let v = j - Double(b)
    let k = b * n + a
    let low = Double(high[k]) + (Double(high[k + 1]) - Double(high[k])) * u
    let up = Double(high[k + n]) + (Double(high[k + n + 1]) - Double(high[k + n])) * u
    return low + (up - low) * v
  }

  private static func facing(_ high: [Float], _ forest: [UInt8]) -> [UInt8] {
    var out = [UInt8](repeating: 0, count: n * n * 4)
    let c = size / Double(n)
    let byte = { (v: Double) -> UInt8 in UInt8(min(255, max(0, v))) }
    high.withUnsafeBufferPointer { h in
      out.withUnsafeMutableBufferPointer { o in
        for j in 0..<n {
          for i in 0..<n {
            let k = j * n + i
            let here = Double(h[k])
            let nx = (Double(h[i > 0 ? k - 1 : k]) - Double(h[i < n - 1 ? k + 1 : k])) / (2 * c)
            let nz = (Double(h[j < n - 1 ? k + n : k]) - Double(h[j > 0 ? k - n : k])) / (2 * c)
            let q = 1 / (nx * nx + 1 + nz * nz).squareRoot()
            var shut = 0.0
            for d in [5, 14] {
              let west = Double(h[j * n + max(0, i - d)])
              let east = Double(h[j * n + min(n - 1, i + d)])
              let south = Double(h[max(0, j - d) * n + i])
              let north = Double(h[min(n - 1, j + d) * n + i])
              let round: Double = west + east + south + north
              shut += (round - 4 * here) / (Double(d) * c * 4)
            }
            o[k * 4] = byte((nx * q + 1) * 127.5)
            o[k * 4 + 1] = byte((nz * q + 1) * 127.5)
            o[k * 4 + 2] = byte(255 * min(1, max(0, 1 - shut * 0.9)))
            o[k * 4 + 3] = forest[k]
          }
        }
      }
    }
    return out
  }

  // MARK: - The forest

  /// Thick by the water, where people stand; further off the ground’s own colour does it. The same trees every time.
  private static func planted(_ high: [Float], _ forest: [UInt8]) -> ([SIMD4<Float>], [Square]) {
    var seed = 9
    func roll() -> Double {
      seed = seed * 48271 % 2_147_483_647
      return Double(seed) / 2_147_483_647
    }
    var found: [SIMD4<Float>] = []
    var home: [Int32] = []
    found.reserveCapacity(260_000)
    home.reserveCapacity(130_000)
    let step = size / Double(n)
    high.withUnsafeBufferPointer { (h: UnsafeBufferPointer<Float>) -> Void in
      for j in 2..<(n - 2) {
        for i in 2..<(n - 2) {
          let k = j * n + i
          let y0 = Double(h[k])
          if y0 < 0.0008 || y0 > 0.9 || forest[k] == 0 { continue }
          let x = west + (Double(i) + 0.5) / Double(n) * size
          let z = south - (Double(j) + 0.5) / Double(n) * size
          if z < -6.6 || abs(x) > 3 { continue }
          let out: Double = max(0, abs(x + 0.05) - 0.85)
          let far: Double = hypot(out, max(0, -z - 4.3))
          let many: Double = y0 < 0.03 ? 3.2 : far < 0.25 ? 1.5 : far < 0.8 ? 0.75 : 0.32
          let over: Bool = roll() < many.truncatingRemainder(dividingBy: 1)
          let some = Int(many) + (over ? 1 : 0)
          for _ in 0..<some {
            let tx: Double = x + (roll() - 0.5) * step
            let tz: Double = z + (roll() - 0.5) * step
            let y: Double = at(h, tx, tz)
            let a: Int = min(n - 1, Int((tx - west) / step))
            let b: Int = min(n - 1, max(0, Int((south - tz) / step)))
            let thick = Double(forest[b * n + a]) / 255
            if y < 0.0022 || roll() > thick * 1.15 { continue }
            let one = 0.011 * roll()
            let two = 0.012 * pow(roll(), 5)
            let big: Double = far < 0.25 ? 1 : far < 0.8 ? 1.2 : 1.55
            let low: Double = min(1, 0.55 + y * 30)
            let bare: Double = y > 0.6 ? 0.75 : 1
            let tall: Double = (0.0125 + one + two) * big * low * bare
            // (birch by the water, and fewer the higher it goes)
            let birch: Double = y < 0.05 ? 0.46 : y < 0.16 ? 0.22 : y < 0.4 ? 0.07 : 0
            let kind: Double = roll() < birch ? 4 : Double(Int(roll() * 4))
            let wide = 0.85 + 0.4 * roll()
            let own = roll()
            let turn = roll()
            let stands = SIMD4<Double>(tx, y - 0.0004, tz, tall)
            let looks = SIMD4<Double>(kind, wide, own, turn)
            found.append(SIMD4<Float>(stands))
            found.append(SIMD4<Float>(looks))
            let square: Int = (b / 64) * squares + a / 64
            home.append(Int32(square))
          }
        }
      }
    }
    // Put together by square, and each square told which are its own.
    var out: [Square] = []
    let across = size / Double(squares)
    for cj in 0..<squares {
      for ci in 0..<squares {
        var lo: Float = 9
        var hi: Float = -9
        for j in stride(from: 0, through: 64, by: 2) {
          for i in stride(from: 0, through: 64, by: 2) {
            let v = high[min(n - 1, cj * 64 + j) * n + min(n - 1, ci * 64 + i)]
            lo = min(lo, v)
            hi = max(hi, v)
          }
        }
        // (the tallest tree’s about 50 m)
        hi += 0.05
        let mx: Double = west + (Double(ci) + 0.5) * across
        let mz: Double = south - (Double(cj) + 0.5) * across
        let middle = SIMD3<Float>(Float(mx), (lo + hi) / 2, Float(mz))
        out.append(Square(x: Int32(ci), y: Int32(cj), middle: middle, reach: Float(hypot(across * 0.72, Double(hi - lo) / 2))))
      }
    }
    for h in home { out[Int(h)].count += 1 }
    var sum = 0
    for i in out.indices {
      out[i].first = sum
      sum += out[i].count
    }
    var next = out.map { $0.first }
    var sorted = [SIMD4<Float>](repeating: SIMD4<Float>(), count: found.count)
    for (i, h) in home.enumerated() {
      let to = next[Int(h)]
      next[Int(h)] += 1
      sorted[to * 2] = found[i * 2]
      sorted[to * 2 + 1] = found[i * 2 + 1]
    }
    return (sorted, out)
  }

  // MARK: - The ground, as triangles

  /// The places in one square, for four finenesses: a grid of 65 × 65, then a skirt round its edge that hangs a little below, so no gap
  /// shows between two of different fineness.
  static func triangles(every s: Int) -> [UInt16] {
    var a: [UInt16] = []
    let v = { (i: Int, j: Int) -> UInt16 in UInt16(j * 65 + i) }
    for j in stride(from: 0, to: 64, by: s) {
      for i in stride(from: 0, to: 64, by: s) { a += [v(i, j), v(i + s, j), v(i, j + s), v(i + s, j), v(i + s, j + s), v(i, j + s)] }
    }
    for e in 0..<4 {
      let top = { (k: Int) -> UInt16 in e == 0 ? v(k, 0) : e == 1 ? v(k, 64) : e == 2 ? v(0, k) : v(64, k) }
      let under = { (k: Int) -> UInt16 in UInt16(4225 + e * 65 + k) }
      for k in stride(from: 0, to: 64, by: s) { a += [top(k), top(k + s), under(k), top(k + s), under(k + s), under(k)] }
    }
    return a
  }

  /// The whole ground for tracing rays through: every place’s spot, and the triangles between them. As fine as it’s kept where the lake is, and half that round it.
  func traced() -> (spots: [Float], triangles: [UInt32]) {
    let n = Self.n
    var spots = [Float](repeating: 0, count: n * n * 3)
    let step = Self.size / Double(n)
    for j in 0..<n {
      let z = Float(Self.south - (Double(j) + 0.5) * step)
      for i in 0..<n {
        let k = j * n + i
        spots[k * 3] = Float(Self.west + (Double(i) + 0.5) * step)
        spots[k * 3 + 1] = high[k]
        spots[k * 3 + 2] = z
      }
    }
    var a: [UInt32] = []
    a.reserveCapacity(3_600_000)
    for q in squares {
      let near = abs(q.middle.x) < 2.3 && q.middle.z > -6.2
      let s = near ? 1 : 2
      for j in stride(from: Int(q.y) * 64, to: Int(q.y) * 64 + 64, by: s) {
        for i in stride(from: Int(q.x) * 64, to: Int(q.x) * 64 + 64, by: s) {
          let i2 = min(n - 1, i + s)
          let j2 = min(n - 1, j + s)
          if i2 <= i || j2 <= j { continue }
          let p = UInt32(j * n + i)
          let r = UInt32(j * n + i2)
          let d = UInt32(j2 * n + i)
          let c = UInt32(j2 * n + i2)
          a.append(contentsOf: [p, r, d])
          a.append(contentsOf: [r, c, d])
        }
      }
    }
    return (spots, a)
  }

  // MARK: - The climb

  struct Way {
    /// Two for each place on it, either side: where, and how far along (0 to 1).
    var ribbon: [SIMD4<Float>]
    /// Where it goes, and how far along each place is.
    var places: [SIMD3<Double>]
    var along: [Double]

    /// The place that far along.
    func at(_ part: Double) -> SIMD3<Double> {
      guard let i = along.firstIndex(where: { $0 >= part }), i > 0 else { return part <= 0 ? places[0] : places[places.count - 1] }
      let k = (part - along[i - 1]) / max(1e-9, along[i] - along[i - 1])
      return places[i - 1] + (places[i] - places[i - 1]) * k
    }
  }

  /// The way up the mountain the ridge looks at: to the highest place against the sky from there, winding less as it nears the top.
  func climb() -> Way {
    let o = SceneSums.camera(.ridge).at
    var best = (steep: -9.0, x: 0.0, z: 0.0, d: 1.0)
    var a = 16.0
    while a < 25 {
      var d = 1.2
      while d < 9 {
        let x = o.x + sin(a * Double.pi / 180) * d
        let z = o.z - cos(a * Double.pi / 180) * d
        let s = (at(x, z) - o.y) / d
        if s > best.steep { best = (s, x, z, d) }
        d += 0.04
      }
      a += 0.4
    }
    let ux = (best.x - o.x) / best.d
    let uz = (best.z - o.z) / best.d
    var places: [SIMD3<Double>] = []
    for i in 0...260 {
      let k = Double(i) / 260
      let d = best.d * 0.42 + (best.d - best.d * 0.42) * k
      let w = sin(k * 17) * 0.17 * pow(1 - k, 0.7)
      let x = o.x + ux * d - uz * w
      let z = o.z + uz * d + ux * w
      places.append(SIMD3<Double>(x, max(at(x, z), 0.001) + 0.03, z))
    }
    return Self.way(places, wide: 0.013)
  }

  /// A ribbon that follows some places. It’s made three times as wide as the way, for the light round it.
  static func way(_ p: [SIMD3<Double>], wide: Double) -> Way {
    var along: [Double] = [0]
    for i in 1..<p.count { along.append(along[i - 1] + hypot(p[i].x - p[i - 1].x, p[i].z - p[i - 1].z)) }
    let whole = max(1e-9, along[along.count - 1])
    along = along.map { $0 / whole }
    var ribbon: [SIMD4<Float>] = []
    for i in p.indices {
      let q = p[min(p.count - 1, i + 1)]
      let o = p[max(0, i - 1)]
      let dx = q.x - o.x
      let dz = q.z - o.z
      let len = hypot(dx, dz)
      let k = wide * 3 / (len > 0 ? len : 1)
      let one = SIMD4<Double>(p[i].x - dz * k, p[i].y, p[i].z + dx * k, along[i])
      let two = SIMD4<Double>(p[i].x + dz * k, p[i].y, p[i].z - dx * k, along[i])
      ribbon.append(SIMD4<Float>(one))
      ribbon.append(SIMD4<Float>(two))
    }
    return Way(ribbon: ribbon, places: p, along: along)
  }

  /// The grain everything’s roughened with: 256 × 256.
  static func noise() -> [UInt8] {
    var q = 7
    return (0..<65536).map { _ in
      q = q * 48271 % 2_147_483_647
      return UInt8(truncatingIfNeeded: q >> 11)
    }
  }
}
