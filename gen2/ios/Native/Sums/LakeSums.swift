import Foundation

/// Sums for drawing the lake no more than its picture needs, and for how that’s gone. Pure, and tested.
enum LakeSums {
  /// The first row of the mirrored picture that the water can look at, counted from its top: the horizon’s, less a few for the softness of what’s
  /// drawn there. Water’s only ever under the horizon, and the camera’s never tipped to one side, so nothing over that row is looked at.
  static func top(_ u: SceneSums.Uniforms, _ down: Int) -> Int {
    guard abs(u.above.y) > 1e-6 else { return 0 }
    let up = -Double(u.ahead.y) / Double(u.above.y)
    let row: Double = (1 - up) / 2 * Double(down)
    guard row.isFinite else { return 0 }
    return Int(min(Double(down), max(0, row.rounded(.down) - 4)))
  }

  /// How much of the rain or the snow shows next: it goes in about 0.7 s where the lake’s to stop with nothing left hanging in it, and comes back sooner.
  static func fall(_ now: Double, goes: Bool, by: Double) -> Double { goes ? max(0, now - by * 1.4) : min(1, now + by * 2.5) }

  /// Whether two pictures are of the same thing: nothing in them is further off than a fifteenth of a pixel or a colour nobody could tell.
  static func alike(_ a: SceneSums.Uniforms, _ b: SceneSums.Uniforms) -> Bool {
    withUnsafeBytes(of: a) { (one: UnsafeRawBufferPointer) -> Bool in
      withUnsafeBytes(of: b) { (two: UnsafeRawBufferPointer) -> Bool in
        let x = one.bindMemory(to: Float.self)
        let y = two.bindMemory(to: Float.self)
        for i in x.indices where !(abs(x[i] - y[i]) <= 5e-6) { return false }
        return true
      }
    }
  }
}

/// The mirrored world, kept. While the camera, the light, the weather and the size stay as they are, all that goes on in it is the cloud, the mist and
/// the trees’ swaying. So there are two pictures of it, a moment apart, the newer one drawn a little ahead of time, and the water goes from the one
/// to the other as that moment passes: what it shows is where the cloud is just then, and the change from picture to picture can’t be seen.
struct MirrorKept: Equatable {
  /// What to do about it for the picture that’s being drawn now.
  struct Turn: Equatable {
    /// It’s to be drawn, `ahead` seconds from now.
    var draws = true
    var ahead = 0.0
    /// Into the older of the two, so that what was the newer becomes the older.
    var swaps = false
    /// How much of the older one shows, 1 to 0.
    var older = 0.0
  }

  /// What both were drawn of, but for the time.
  private var was: SceneSums.Uniforms?
  private var old = 0.0
  private var new = 0.0

  static func == (a: MirrorKept, b: MirrorKept) -> Bool {
    guard a.old == b.old, a.new == b.new else { return false }
    if let one = a.was, let two = b.was { return LakeSums.alike(one, two) }
    return a.was == nil && b.was == nil
  }

  /// How long one’s kept: until the cloud’s gone as far as can be crossed over without its finest edges softening. A quarter of a second at most, for
  /// the trees and the stars.
  static func lasts(_ wind: Double) -> Double { min(0.25, max(0.1, 0.35 / SceneSums.blown(wind))) }

  /// `u` is of the mirrored world as it’d be drawn now, at that time on the water’s clock.
  mutating func turn(_ u: SceneSums.Uniforms, clock: Double, wind: Double) -> Turn {
    var its = u
    its.sun.w = 0
    its.air.y = 0
    guard let was, LakeSums.alike(was, its), clock >= old, clock < new + 1 else {
      self.was = its
      old = clock
      new = clock
      return Turn()
    }
    if clock < new { return Turn(draws: false, older: (new - clock) / (new - old)) }
    self.was = its
    let ahead = Self.lasts(wind)
    old = new
    new = clock + ahead
    return Turn(ahead: ahead, swaps: true, older: ahead / (new - old))
  }

  /// They’ve been drawn over, or let go of.
  mutating func forget() { was = nil }
}

/// How well the lake’s drawn, by how long the graphics chip takes over it: a step lower when that’s too long, and a step higher when there’s plenty of
/// time over. 0 is the best, moving and at rest.
struct LakePace: Equatable {
  /// What there’s been to do since this was last asked: the dearest picture, in seconds, and whether the mirrored world was drawn for any.
  struct Cost: Equatable {
    var most = 0.0
    var hasMirror = false
  }
  var steps = [0, 0]
  /// When a better one may be tried again.
  private var hold = [0.0, 0.0]
  private var frames = 0
  private var began = 0.0
  private var seen = Cost()
  private var wasResting = false

  /// One picture more. It’s judged on twelve at a time. `room` is how long one may take, `best` the best step this iPhone has, and `last` the plainest.
  mutating func drew(resting: Bool, now: Double, room: Double, best: Int, last: Int, cost: () -> Cost) {
    if resting != wasResting {
      wasResting = resting
      frames = 0
    }
    frames += 1
    // (the first few after a change are the last way’s)
    if frames == 4 {
      _ = cost()
      seen = Cost()
      began = now
    }
    guard frames >= 16 else { return }
    let its = cost(), which = resting ? 1 : 0
    seen.most = max(seen.most, its.most)
    seen.hasMirror = seen.hasMirror || its.hasMirror
    if seen.most > room, steps[which] < last {
      steps[which] += 1
      hold[which] = now + 20
    } else if seen.most > 0, seen.most < room * 0.4, steps[which] > best, now > hold[which] {
      // The mirrored world’s kept for a quarter of a second at most, and it’s the dearer pictures that have to fit: it waits for one of them. Where
      // there’s no water to be seen there’s none to wait for.
      if !seen.hasMirror, now - began < 0.3 { return }
      steps[which] -= 1
      hold[which] = now + 20
    }
    frames = 0
  }
}

/// How drawing the lake has gone since the app was opened, for Settings, This iPhone, Speed’s Copy. It’s only ever in memory, and there’s nothing of
/// theirs in it: no place, no weather, no page.
struct LakeTally: Equatable {
  /// How many pictures took the graphics chip that long: half a thousandth of a second each, and the last is all that took longer.
  private(set) var took = [Int](repeating: 0, count: 101)
  private(set) var longest = 0.0
  /// Turns of the screen that went by without the picture they should have had.
  private(set) var missed = 0
  /// Pictures the graphics chip gave up on.
  var lost = 0
  /// How many times the mirrored world was drawn.
  var mirrors = 0
  /// Seconds it’s been drawing, and how many of those nobody could see it for: covered, or still under frost.
  private(set) var drew = 0.0
  private(set) var unseen = 0.0
  /// Which way of drawing it’s settled on, 0 the best, moving and at rest, and how many of the best the heat’s taken.
  var steps = [0, 0]
  var warm = 0

  var pictures: Int { took.reduce(0, +) }

  mutating func add(_ seconds: Double) {
    guard seconds.isFinite, seconds > 0 else { return }
    took[min(took.count - 1, Int(seconds * 2000))] += 1
    longest = max(longest, seconds)
  }
  /// One turn of the screen, `since` the last one, where they’re to come `each` so often.
  mutating func turned(since: Double, each: Double, isDrawn: Bool, isSeen: Bool) {
    if !isDrawn { missed += 1 }
    if each > 0, since > each * 1.5, since < 5 { missed += Int((since / each).rounded()) - 1 }
    guard isDrawn else { return }
    let on = min(0.25, max(0, since))
    drew += on
    if !isSeen { unseen += on }
  }

  /// How many thousandths of a second that part of them took, or less.
  func within(_ part: Double) -> Double {
    let all = pictures
    guard all > 0 else { return 0 }
    var sum = 0
    for (i, count) in took.enumerated() {
      sum += count
      if Double(sum) >= Double(all) * part { return i == took.count - 1 ? longest * 1000 : min(longest * 1000, Double(i + 1) / 2) }
    }
    return longest * 1000
  }

  /// A few lines of it. None if there’s been no lake.
  var says: [String] {
    guard pictures > 0 else { return [] }
    func ms(_ v: Double) -> String { String(format: "%.1f ms", v) }
    return [
      "Lake: \(ms(within(0.5))) a picture, \(ms(within(0.95))) for 19 in 20, longest \(ms(longest * 1000)), of \(pictures)",
      "Lake drawn: step \(steps[0]) moving, step \(steps[1]) at rest, \(warm) lower for heat, mirror \(mirrors) times",
      "Lake missed: \(missed) turns, \(lost) lost",
      "Lake on: \(Int(drew.rounded())) s, unseen \(Int(unseen.rounded())) s",
    ]
  }
}
