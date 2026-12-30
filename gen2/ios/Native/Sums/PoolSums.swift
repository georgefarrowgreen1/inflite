import Foundation

/// The people they’re closest to, afloat: drawn to the middle, never over each other, and giving when they’re pushed. Whoever’s closest is biggest.
/// Pure, and tested.
struct Pool: Equatable {
  struct Ball: Equatable {
    let id: String
    var r: Double
    var x: Double
    var y: Double
    var vx: Double = 0
    var vy: Double = 0
    /// It’s under a finger, which is what moves it.
    var held = false
  }
  private(set) var balls: [Ball]
  let wide: Double
  let tall: Double
  /// How long nothing’s moved enough to be seen.
  private var calm = 0.0
  private var going = 0.0

  static let height = 322.0
  /// Between one and the next.
  static let gap = 9.0
  private static let calmly = 0.25, longest = 7.0

  /// `was`: how they were, for whoever’s still there to stay about where they are.
  init(_ items: [(id: String, near: Double)], wide: Double, tall: Double = Pool.height, was: Pool? = nil) {
    self.wide = wide
    self.tall = tall
    let sizes = Self.sizes(items.map(\.near), wide: wide, tall: tall)
    let old = Dictionary((was?.balls ?? []).map { ($0.id, $0) }, uniquingKeysWith: { a, _ in a })
    balls = items.enumerated().map { i, one in
      let turn = Double(i) * 2.4, far = Double(i)
      var ball = Ball(id: one.id, r: sizes[i], x: wide / 2 + cos(turn) * (30 + far * 14), y: tall / 2 + sin(turn) * (20 + far * 11))
      if let had = old[one.id], let was {
        ball.x = had.x * wide / max(1, was.wide)
        ball.y = had.y
      }
      return ball
    }
    if was == nil { settle() }
  }

  /// From 29 across the half to 58, as close as they are; all a little smaller where there are so many that they’d fill it, but never too small to press.
  static func sizes(_ near: [Double], wide: Double, tall: Double) -> [Double] {
    let wants = near.map { 29 + 29 * min(1, max(0, $0)) }
    let fills = wants.reduce(0) { $0 + .pi * ($1 + gap / 2) * ($1 + gap / 2) }, room = wide * tall * 0.52
    let k = fills > room ? (room / fills).squareRoot() : 1
    return wants.map { max(23, $0 * k) }
  }

  /// Nothing’s moving that could be seen to, and nobody’s holding any.
  var isStill: Bool { calm >= Self.calmly || going > Self.longest }

  mutating func wake() {
    calm = 0
    going = 0
  }

  /// Where they’d come to rest, at once.
  mutating func settle() {
    wake()
    for _ in 0..<420 where !isStill { step(1 / 60) }
    for i in balls.indices {
      balls[i].vx = 0
      balls[i].vy = 0
    }
  }
  /// Drawn in close and let go of, the first time they’re seen.
  mutating func burst() {
    for i in balls.indices {
      balls[i].x = wide / 2 + (balls[i].x - wide / 2) * 0.35
      balls[i].y = tall / 2 + (balls[i].y - tall / 2) * 0.35
      balls[i].vx = cos(Double(i) * 2.4) * 300
      balls[i].vy = sin(Double(i) * 2.4) * 240
    }
    wake()
  }

  mutating func hold(_ id: String, x: Double, y: Double, vx: Double, vy: Double) {
    guard let i = balls.firstIndex(where: { $0.id == id }) else { return }
    balls[i].held = true
    balls[i].x = x
    balls[i].y = y
    // (thrown hard, it doesn’t go off like a shot)
    balls[i].vx = min(1400, max(-1400, vx))
    balls[i].vy = min(1400, max(-1400, vy))
    wake()
  }
  mutating func letGo(_ id: String) {
    guard let i = balls.firstIndex(where: { $0.id == id }) else { return }
    balls[i].held = false
    wake()
  }

  /// A moment on. A long one is taken in short ones, so that nothing goes through anything.
  mutating func step(_ seconds: Double) {
    let n = max(1, Int((min(0.05, max(0, seconds)) * 60).rounded(.up)))
    for _ in 0..<n { small(min(0.05, max(0, seconds)) / Double(n)) }
  }

  private mutating func small(_ s: Double) {
    guard s > 0 else { return }
    // (the longer they’ve been about it the calmer they get, so that a full pool comes to rest as well)
    let was = balls, slow = exp(-s * (3.1 + 5 * max(0, going - 1)))
    for i in balls.indices where !balls[i].held {
      let pull = 1 + balls[i].r / 60
      balls[i].vx = (balls[i].vx + (wide / 2 - balls[i].x) * 5.2 * s * pull) * slow
      balls[i].vy = (balls[i].vy + (tall / 2 - balls[i].y) * 7.4 * s * pull) * slow
      balls[i].x += balls[i].vx * s
      balls[i].y += balls[i].vy * s
    }
    // (one that’s held has its way, until there’s nowhere left for the others to go: then it gives as well, and is never over them)
    for n in 0..<14 {
      part(firm: n < 7)
      keepIn()
      if n >= 5, closest > Self.gap - 1 { break }
    }
    let far = zip(was, balls).map { max(abs($0.x - $1.x), abs($0.y - $1.y)) }.max() ?? 0, isHeld = balls.contains(where: \.held)
    // (a third of a point is as little as a phone can draw)
    calm = !isHeld && far / s < 5 ? calm + s : 0
    going = isHeld ? 0 : going + s
  }

  /// Any two that are too near are moved apart, the smaller further, and what they were doing towards each other is given up.
  private mutating func part(firm: Bool) {
    for i in balls.indices {
      for j in balls.indices where j > i {
        let a = balls[i], b = balls[j], dx = b.x - a.x, dy = b.y - a.y
        let far = max(0.001, (dx * dx + dy * dy).squareRoot()), over = a.r + b.r + Self.gap - far
        guard over > 0 else { continue }
        // (two in the very same place go apart across)
        let ux = far < 0.01 ? 1 : dx / far, uy = far < 0.01 ? 0 : dy / far
        let mine = firm && a.held ? 0 : firm && b.held ? 1 : b.r / (a.r + b.r), its = 1 - mine
        balls[i].x -= ux * over * mine
        balls[i].y -= uy * over * mine
        balls[j].x += ux * over * its
        balls[j].y += uy * over * its
        let closing = (b.vx - a.vx) * ux + (b.vy - a.vy) * uy
        guard closing < 0 else { continue }
        balls[i].vx += ux * closing * mine * 1.15
        balls[i].vy += uy * closing * mine * 1.15
        balls[j].vx -= ux * closing * its * 1.15
        balls[j].vy -= uy * closing * its * 1.15
      }
    }
  }
  private mutating func keepIn() {
    for i in balls.indices {
      let r = balls[i].r + 6
      balls[i].x = min(max(r, wide - r), max(r, balls[i].x))
      balls[i].y = min(max(r, tall - r), max(r, balls[i].y))
    }
  }

  /// The least there is between any two: under nothing, one’s over another.
  var closest: Double {
    var least = Double.infinity
    for i in balls.indices {
      for j in balls.indices where j > i {
        let dx = balls[i].x - balls[j].x, dy = balls[i].y - balls[j].y
        least = min(least, (dx * dx + dy * dy).squareRoot() - balls[i].r - balls[j].r)
      }
    }
    return least
  }
}
