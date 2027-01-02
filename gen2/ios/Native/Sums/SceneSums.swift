import Foundation

/// The valley’s sums: what a `Scene` looks like, as numbers the drawing takes: the sky, the time of year, the light, where
/// it’s seen from, and how fast it moves from one to another. Pure, and tested. Distances are kilometres, north is -z, and up is y.

/// Where it’s looked at from.
struct ValleyCamera: Equatable {
  var at: SIMD3<Double>
  var yaw: Double
  var pitch: Double
  /// From the top of the whole screen to the bottom, in degrees.
  var fov: Double
}

/// What the light is, worked out from how high the sun stands.
struct ValleyLight: Equatable {
  var zenith = SIMD3<Double>()
  var horizon = SIMD3<Double>()
  /// The sun’s colour, or the moon’s once it’s night.
  var sun = SIMD3<Double>()
  var glow = SIMD3<Double>()
  var exposure = 1.0
  /// 0 by day, 1 by night.
  var night = 0.0
  /// Towards the sun, or the moon.
  var towards = SIMD3<Double>(0, 1, 0)
  /// Which way the sun is along the ground, east and south, up or not.
  var way = SIMD2<Double>(0, -1)
  /// How much the sky still glows (or glows already) with the sun below it.
  var dusk = 0.0
}

/// Everything that can move from one scene to the next. The drawing is always of one of these.
struct ValleyState: Equatable {
  var camera = SceneSums.camera(.shore)
  /// Hours after midnight, when the sun’s up and down, and how high it gets.
  var t = 13.0
  var up = 5.0
  var down = 20.5
  var top = 46.0
  /// 1 where the sun doesn’t set, -1 where it doesn’t rise.
  var polar = 0.0
  /// How much of the moon is lit, and which side: 1 the right, -1 the left.
  var moon = 0.72
  var side = 1.0
  /// Whether its own face is drawn: 0 where the page has one of its own over the lake.
  var face = 1.0
  /// 0 to 1, as the drawing takes them.
  var cloud = 0.3
  var fog = 0.0
  var rain = 0.0
  var snow = 0.0
  var wind = 0.15
  /// How high the snow starts.
  var snowline = 9.0
  /// The lake’s level, and how flooded or parched it all is.
  var level = 0.0
  var flood = 0.0
  var dry = 0.0
  /// The leaves: how many are out, how far they’ve turned, and their colour.
  var leaf = 1.0
  var gold = 0.0
  var green = SIMD3<Double>(0.24, 0.38, 0.10)
  /// How much of the climb is lit, and where they are on it.
  var reach = 0.0
  var done = 0.0
  /// The days of a week side by side: each one’s cloud, mist, rain and snow, where each ends across, and how much of that shows (0 none).
  var week: [SIMD4<Double>] = []
  var edges: [Double] = []
  var split = 0.0
  /// What only ever goes on: the water’s clock, and how far the clouds have blown. They begin where there’s blue among them and about a third of the hills are
  /// in their shade, in every season and at every hour: with Reduce Motion, or in a letter, that’s where they stay.
  var clock = 4.0
  var drift = 992.0
  /// How far the clouds’ shadows are behind the sun, in hours: `SceneSums.late`.
  var late = 0.0
}

enum SceneSums {
  typealias V3 = SIMD3<Double>

  static func mix(_ a: Double, _ b: Double, _ k: Double) -> Double { a + (b - a) * k }
  static func mix(_ a: V3, _ b: V3, _ k: Double) -> V3 { a + (b - a) * k }
  static func clamp(_ v: Double, _ a: Double = 0, _ b: Double = 1) -> Double { min(b, max(a, v)) }
  static func dot(_ a: V3, _ b: V3) -> Double { a.x * b.x + a.y * b.y + a.z * b.z }
  static func cross(_ a: V3, _ b: V3) -> V3 { V3(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x) }
  private static let rad = Double.pi / 180

  // MARK: - What a scene is

  static func camera(_ view: Scene.View) -> ValleyCamera {
    switch view {
    case .shore: return ValleyCamera(at: V3(0.5, 0.0085, 0.28), yaw: -8, pitch: 8.75, fov: 50)
    case .wood: return ValleyCamera(at: V3(0.62, 0.007, -0.55), yaw: 36, pitch: 4, fov: 64)
    case .reeds: return ValleyCamera(at: V3(0.56, 0.013, -0.62), yaw: 18, pitch: 3, fov: 64)
    case .bank: return ValleyCamera(at: V3(0.5, 0.045, 0.28), yaw: -6, pitch: -5, fov: 66)
    case .high: return ValleyCamera(at: V3(-0.3, 1.75, 0.35), yaw: 10, pitch: -34, fov: 74)
    case .ridge: return ValleyCamera(at: V3(-0.9, 0.9, -0.9), yaw: 27, pitch: -1, fov: 66)
    case .low: return ValleyCamera(at: V3(0.1, 0.005, -0.3), yaw: -20, pitch: 1, fov: 66)
    }
  }

  struct Air: Equatable {
    var cloud = 0.0
    var fog = 0.0
    var rain = 0.0
    var snow = 0.0
    var wind = 0.0
    var snowline = 9.0
  }
  /// The weather as it’s drawn. Five millimetres an hour is as hard as it rains here, and beyond nine kilometres nothing’s hidden.
  static func air(_ s: Sky) -> Air {
    Air(
      cloud: clamp(s.cloud), fog: clamp(pow(clamp((9 - s.see) / 9), 1.6) * 0.95), rain: clamp((max(0, s.rain) / 5).squareRoot()),
      snow: clamp((max(0, s.snow) / 5).squareRoot()) * 0.95, wind: clamp(s.wind / 50), snowline: s.temp < 0 ? 0 : 0.15 + s.temp / 6.5)
  }

  /// The weather at an hour, between the two it’s known for.
  static func sky(_ hours: [Sky], at t: Double) -> Sky? {
    guard let first = hours.first, let last = hours.last else { return nil }
    if t <= first.at { return first }
    if t >= last.at { return last }
    guard let i = hours.indices.dropLast().last(where: { hours[$0].at <= t }) else { return first }
    let a = hours[i]
    let b = hours[i + 1]
    let k = b.at > a.at ? clamp((t - a.at) / (b.at - a.at)) : 0
    return Sky(
      at: t, cloud: mix(a.cloud, b.cloud, k), rain: mix(a.rain, b.rain, k), snow: mix(a.snow, b.snow, k), see: mix(a.see, b.see, k),
      wind: mix(a.wind, b.wind, k), temp: mix(a.temp, b.temp, k))
  }

  struct Year: Equatable {
    var leaf: Double
    var green: V3
    var gold: Double
    /// When the sun’s up and down, and how high it gets, for want of being told.
    var up: Double
    var down: Double
    var top: Double
  }
  private struct Turn {
    let m: Double
    let leaf: Double
    let green: V3
    let gold: Double
    init(_ m: Double, _ leaf: Double, _ green: V3, _ gold: Double) {
      self.m = m
      self.leaf = leaf
      self.green = green
      self.gold = gold
    }
  }
  private static let turns: [Turn] = [
    Turn(0, 0, V3(0.3, 0.3, 0.1), 0), Turn(2.8, 0, V3(0.5, 0.60, 0.14), 0), Turn(3.8, 0.55, V3(0.46, 0.62, 0.13), 0), Turn(5, 1, V3(0.17, 0.29, 0.085), 0),
    Turn(8, 1, V3(0.16, 0.26, 0.08), 0), Turn(8.9, 1, V3(0.42, 0.40, 0.08), 0.35), Turn(9.7, 0.95, V3(0.80, 0.46, 0.06), 1),
    Turn(10.4, 0.45, V3(0.66, 0.32, 0.05), 1), Turn(11, 0.06, V3(0.4, 0.2, 0.05), 0.35), Turn(12, 0, V3(0.3, 0.3, 0.1), 0),
  ]
  /// What the time of year does to the leaves and the sun. 0 is New Year and 12 the next.
  static func year(_ month: Double) -> Year {
    let m = clamp(month, 0, 12)
    var i = 0
    while i < turns.count - 2, m > turns[i + 1].m { i += 1 }
    let a = turns[i]
    let b = turns[i + 1]
    let k = clamp((m - a.m) / (b.m - a.m))
    let c = -cos((m - 0.4) / 12 * 2 * Double.pi)
    let long = 12 + 4.3 * c
    return Year(leaf: mix(a.leaf, b.leaf, k), green: mix(a.green, b.green, k), gold: mix(a.gold, b.gold, k), up: 12.6 - long / 2, down: 12.6 + long / 2, top: 36 + 22 * c)
  }

  /// Where each of a week’s days ends, across: the open one is four times as wide. The page’s own strips are laid out by this too.
  static func edges(_ count: Int, open: Int?) -> [Double] {
    guard count > 0 else { return [] }
    let whole = Double(count) + (open.map { $0 >= 0 && $0 < count } == true ? 3 : 0)
    var x = 0.0
    return (0..<count).map { i in
      x += (i == open ? 4 : 1) / whole
      return i == count - 1 ? 1 : x
    }
  }

  /// All of a scene. `hour` is the hour to draw it at, and `day` which of its days is open: with either nil it’s now, and no day’s wider.
  /// `strip`: only the top of it’s seen, so it’s looked at a little downwards, which brings the mountains up into that.
  static func state(_ scene: Scene, hour: Double? = nil, day: Int? = nil, strip: Bool = false) -> ValleyState {
    var s = ValleyState()
    let year = year(scene.month)
    s.camera = camera(scene.view)
    if strip { s.camera.pitch = min(s.camera.pitch, -0.3 * (s.camera.fov - 35)) }
    s.leaf = year.leaf
    s.gold = year.gold
    s.green = year.green
    s.top = year.top
    if let up = scene.up, let down = scene.down {
      s.up = up
      s.down = down > up ? down : down + 24
    } else {
      // (the sun doesn’t rise, or doesn’t set: which it is, the time of year says)
      s.polar = scene.month > 3 && scene.month < 9.2 ? 1 : -1
      s.up = 0
      s.down = 24
    }
    let phase = scene.moon - scene.moon.rounded(.down)
    s.moon = (1 - cos(phase * 2 * Double.pi)) / 2
    s.side = phase <= 0.5 ? 1 : -1
    let wet = clamp(scene.ground ?? 0, -1, 1)
    s.level = wet > 0 ? 0.0065 * wet : 0.016 * wet
    s.flood = clamp(wet)
    s.dry = clamp(-wet)
    if let climb = scene.climb {
      s.reach = clamp(climb.reach)
      s.done = clamp(climb.done)
    }
    if let days = scene.days, !days.isEmpty {
      // Each day under its own weather, at one hour of a fair day: the light has to be the same for all of them.
      s.t = 13
      (s.cloud, s.fog, s.rain, s.snow, s.wind, s.snowline) = (0.3, 0, 0, 0, 0.2, 9)
      s.week = days.prefix(7).map {
        let a = air($0)
        return SIMD4<Double>(a.cloud, min(0.52, a.fog), a.rain, a.snow)
      }
      s.edges = edges(s.week.count, open: day)
      s.split = 1
      return s
    }
    var now = scene.now
    if let hour {
      now = sky(scene.hours ?? [], at: hour) ?? now
      now.at = hour
    }
    let a = air(now)
    s.t = now.at
    (s.cloud, s.fog, s.rain, s.snow, s.wind, s.snowline) = (a.cloud, a.fog, a.rain, a.snow, a.wind, a.snowline)
    return s
  }

  /// Whether it’s broad day there, so that glass and cards over the lake are light with dark words on them. The low sun of a morning or an
  /// evening is dark enough for white ones.
  static func isBright(_ scene: Scene?, hour: Double? = nil) -> Bool {
    guard let scene else { return false }
    if let days = scene.days, !days.isEmpty { return true }
    guard let up = scene.up, let down = scene.down else { return scene.month > 3 && scene.month < 9.2 }
    let end = down > up ? down : down + 24, edge = min(1.1, (end - up) / 4)
    // (the hours of the days after go on past 24)
    var t = (hour ?? scene.now.at).truncatingRemainder(dividingBy: 24)
    if t < up, end > 24 { t += 24 }
    return t >= up + edge && t <= end - edge
  }

  // MARK: - The light

  private struct Stand {
    let el: Double
    let zenith: V3
    let horizon: V3
    let sun: V3
    let glow: V3
    let exposure: Double
    init(_ el: Double, _ zenith: V3, _ horizon: V3, _ sun: V3, _ glow: V3, _ exposure: Double) {
      self.el = el
      self.zenith = zenith
      self.horizon = horizon
      self.sun = sun
      self.glow = glow
      self.exposure = exposure
    }
  }
  private static let stands: [Stand] = [
    Stand(-14, V3(0.0035, 0.0063, 0.0186), V3(0.0120, 0.0168, 0.0405), V3(0.085, 0.11, 0.165), V3(0.004, 0.003, 0.006), 4.3),
    Stand(-10, V3(0.0042, 0.0058, 0.0205), V3(0.0160, 0.0165, 0.0400), V3(0.02, 0.02, 0.04), V3(0.082, 0.029, 0.040), 3.6),
    Stand(-6, V3(0.0088, 0.0100, 0.0370), V3(0.050, 0.035, 0.064), V3(0.02, 0.02, 0.04), V3(0.42, 0.130, 0.085), 3.0),
    Stand(-3, V3(0.024, 0.025, 0.086), V3(0.20, 0.095, 0.110), V3(0.40, 0.12, 0.05), V3(1.05, 0.31, 0.105), 1.9),
    Stand(0, V3(0.076, 0.074, 0.235), V3(0.80, 0.37, 0.29), V3(2.2, 0.62, 0.18), V3(2.3, 0.70, 0.19), 0.94),
    Stand(5, V3(0.105, 0.150, 0.430), V3(0.92, 0.57, 0.42), V3(3.8, 1.42, 0.46), V3(1.7, 0.72, 0.24), 0.80),
    Stand(15, V3(0.092, 0.235, 0.640), V3(0.54, 0.74, 0.96), V3(3.7, 3.0, 2.25), V3(0.5, 0.40, 0.28), 0.74),
    Stand(50, V3(0.070, 0.215, 0.660), V3(0.44, 0.70, 1.05), V3(4.2, 3.9, 3.45), V3(0.3, 0.28, 0.24), 0.72),
  ]
  /// How far the sun goes under in an hour, in degrees, once it’s set.
  private static let sinking = 8.0

  static func light(_ hours: Double, up: Double, down: Double, top: Double, polar: Double = 0) -> ValleyLight {
    var t = hours.truncatingRemainder(dividingBy: 24)
    if t < 0 { t += 24 }
    // (the small hours belong to whichever’s nearer: the evening before, or the morning)
    if t < up, t + 24 - down < up - t { t += 24 }
    let whole = max(0.01, down - up)
    var high = t < up ? (t - up) * sinking : t > down ? (down - t) * sinking : sin(Double.pi * (t - up) / whole) * top
    if polar != 0 {
      let far = polar > 0 ? 14 - 10 * cos(t / 12 * Double.pi) : -6.5 - 3 * cos(t / 12 * Double.pi)
      high = mix(high, far, min(1, abs(polar)))
    }
    let el = max(high, -14)
    var i = 0
    while i < stands.count - 2, el > stands[i + 1].el { i += 1 }
    let a = stands[i]
    let b = stands[i + 1]
    let f = clamp((el - a.el) / (b.el - a.el))
    let night = clamp((-el - 3) / 8)
    let k = clamp((t - up) / whole)
    let round = abs(polar) > 0.5 ? 128 + 15 * t : k < 0.5 ? mix(128, 268, k / 0.5) : mix(268, 345, (k - 0.5) / 0.5)
    let az = (night > 0.5 ? 0.5 : round) * rad
    let h = (night > 0.5 ? 24.5 : max(el, 0.6)) * rad
    var out = ValleyLight()
    out.zenith = mix(a.zenith, b.zenith, f)
    out.horizon = mix(a.horizon, b.horizon, f)
    out.glow = mix(a.glow, b.glow, f)
    out.exposure = mix(a.exposure, b.exposure, f)
    out.night = night
    out.sun = night > 0.5 ? stands[0].sun * ((night - 0.5) * 2) : mix(a.sun, b.sun, f) * (night > 0 ? 1 - night * 2 : 1)
    out.towards = V3(cos(h) * sin(az), sin(h), -cos(h) * cos(az))
    out.way = SIMD2<Double>(sin(round * rad), -cos(round * rad))
    out.dusk = clamp((4 - el) / 7) * clamp((el + 13) / 5)
    return out
  }
  static func light(_ s: ValleyState) -> ValleyLight {
    var l = light(s.t, up: s.up, down: s.down, top: s.top, polar: s.polar)
    // (a thin moon lights less)
    if l.night > 0.5 { l.sun *= mix(0.45, 1, s.moon) }
    return l
  }

  private static func ramp(_ a: Double, _ b: Double, _ x: Double) -> Double {
    let t = clamp((x - a) / (b - a))
    return t * t * (3 - 2 * t)
  }
  /// The clouds’ shadows, for the drawing: how dark they are, how far off the cloud over a place is towards the sun for each km it’s up, east and
  /// south, and how soft. None with a clear sky or a whole lid, in fog, with the sun down, or over a week’s days side by side.
  static func cast(_ s: ValleyState, _ l: ValleyLight) -> SIMD4<Float> {
    let broken: Double = ramp(0.06, 0.28, s.cloud) * (1 - ramp(0.72, 0.95, s.cloud))
    let sun: Double = ramp(0.03, 0.16, l.towards.y) * (1 - clamp(l.night * 4))
    let air: Double = (1 - ramp(0.25, 0.7, s.fog)) * (1 - clamp(s.rain + s.snow)) * (1 - clamp(s.split))
    // (the 0.07 is the sky’s own, which bends its cloud down to meet the horizon: with it the cloud that’s drawn over the sun shades who’s looking)
    let by: Double = 1 / (max(0, l.towards.y) + 0.07)
    let far: Double = (l.towards.x * l.towards.x + l.towards.z * l.towards.z).squareRoot() * by
    return SIMD4<Float>(Float(0.85 * broken * sun * air), Float(l.towards.x * by), Float(l.towards.z * by), Float(0.13 + 0.02 * min(4, far)))
  }

  // MARK: - From one scene to the next

  /// Takes the shorter way round the clock, so evening goes on into night and not back through the day.
  static func turned(_ t: Double, towards want: Double) -> Double {
    var t = t
    while want - t > 12 { t += 24 }
    while want - t < -12 { t -= 24 }
    return t
  }

  /// Never in the ground or the water: a few metres over whichever’s higher where it stands.
  static func lifted(_ c: ValleyCamera, ground: Double, level: Double) -> ValleyCamera {
    var c = c
    c.at.y = max(c.at.y, max(ground, level) + 0.0045)
    return c
  }

  private static func ease(_ c: inout Double, _ v: Double, _ k: Double, _ moving: inout Bool) {
    let e = v - c
    if abs(e) > 1e-3 { moving = true }
    c = abs(e) < 1e-5 ? v : c + e * k
  }

  /// How fast cloud goes over, for a wind (0 to 1): what `drift` gains in a second.
  static func blown(_ wind: Double) -> Double { 0.4 + wind * 5 }

  /// How far behind the sun the clouds’ shadows can be, in hours.
  static let latest = 0.1
  /// And how far they are a moment on, when the sun’s gone on by `more`. A page says the hour to five minutes, and the sun’s there in a second or two. With
  /// the sun low, what’s thrown from two kilometres up would go hundreds of metres in that second, and the clouds overhead not at all. So they make up those
  /// few minutes over the next minute or two, far slower than any wind takes them. What’s more than that they do with the sun, as the mountains’ do.
  static func late(_ had: Double, more: Double, by dt: Double) -> Double {
    let all: Double = clamp(had + more, -latest, latest)
    let less: Double = latest * dt / 120
    return all > 0 ? max(0, all - less) : min(0, all + less)
  }

  /// A moment on, towards `want`: the light and the weather, then where it’s seen from, a little sooner. `quick` while they’re dragging the hour;
  /// `still` goes straight there. True while there’s any way left to go.
  static func step(_ s: inout ValleyState, towards want: ValleyState, by dt: Double, quick: Bool = false, still: Bool = false) -> Bool {
    let a = still ? 1 : 1 - exp(-dt * (quick ? 14 : 2.7))
    let b = still ? 1 : 1 - exp(-dt * (quick ? 14 : 3.1))
    var moving = false
    s.t = turned(s.t, towards: want.t)
    let was = s.t
    ease(&s.t, want.t, a, &moving)
    // (it isn’t `moving`: that would have all of it drawn at its fastest until they’d caught up. Under a finger they’re with the sun)
    s.late = still ? 0 : quick ? s.late * (1 - a) : late(s.late, more: s.t - was, by: dt)
    ease(&s.up, want.up, a, &moving)
    ease(&s.down, want.down, a, &moving)
    ease(&s.top, want.top, a, &moving)
    ease(&s.polar, want.polar, a, &moving)
    ease(&s.moon, want.moon, a, &moving)
    s.side = want.side
    ease(&s.face, want.face, a, &moving)
    ease(&s.cloud, want.cloud, a, &moving)
    ease(&s.fog, want.fog, a, &moving)
    ease(&s.rain, want.rain, a, &moving)
    ease(&s.snow, want.snow, a, &moving)
    ease(&s.wind, want.wind, a, &moving)
    ease(&s.snowline, want.snowline, a, &moving)
    ease(&s.level, want.level, a, &moving)
    ease(&s.flood, want.flood, a, &moving)
    ease(&s.dry, want.dry, a, &moving)
    ease(&s.leaf, want.leaf, a, &moving)
    ease(&s.gold, want.gold, a, &moving)
    s.green = mix(s.green, want.green, a)
    ease(&s.reach, want.reach, a, &moving)
    ease(&s.done, want.done, a, &moving)

    // (a week comes apart out of the one sky, and goes back into it)
    if want.week.isEmpty {
      ease(&s.split, 0, a, &moving)
      if s.split < 0.004 {
        s.split = 0
        if !s.week.isEmpty { (s.week, s.edges) = ([], []) }
      }
    } else {
      if s.week.count != want.week.count {
        s.week = want.week
        s.edges = edges(want.week.count, open: nil)
      }
      for i in s.week.indices { s.week[i] += (want.week[i] - s.week[i]) * a }
      for i in s.edges.indices { ease(&s.edges[i], want.edges[i], still ? 1 : 1 - exp(-dt * 7), &moving) }
      ease(&s.split, want.split, a, &moving)
    }

    if abs(want.camera.yaw - s.camera.yaw) > 200 { s.camera.yaw = want.camera.yaw }
    ease(&s.camera.yaw, want.camera.yaw, b, &moving)
    ease(&s.camera.pitch, want.camera.pitch, b, &moving)
    ease(&s.camera.fov, want.camera.fov, b, &moving)
    let e = want.camera.at - s.camera.at
    if max(abs(e.x), abs(e.y), abs(e.z)) > 1e-4 { moving = true }
    s.camera.at += e * b
    if !still {
      s.clock += dt
      s.drift += dt * blown(s.wind)
    }
    return moving
  }

  // MARK: - What the drawing’s given

  /// How a picture’s seen: the whole view, or only the top of it.
  struct Frame: Equatable {
    /// Across over down, for the whole view.
    var aspect: Double
    /// How much of its height is drawn, from the top.
    var part = 1.0
  }

  /// One picture’s sums: the same bytes as `ValleyIn` in Valley.metal. Every member’s four floats, so neither side pads it: 448 bytes.
  struct Uniforms {
    typealias F4 = SIMD4<Float>
    var vp0 = F4(), vp1 = F4(), vp2 = F4(), vp3 = F4()
    /// Where from; the lake’s level.
    var eye = F4()
    /// Towards the sun; the clock.
    var sun = F4()
    /// Its colour; how bright the picture’s made.
    var sunc = F4()
    /// Overhead; how much night.
    var zen = F4()
    /// At the horizon; how much of the view’s height this is.
    var hor = F4()
    /// Round the sun; how much dusk.
    var glow = F4()
    /// The leaves’ colour; how far they’ve turned.
    var green = F4()
    /// Wind, how far the clouds have blown, the snow line, how much of the moon’s lit.
    var air = F4()
    /// Dry, flooded, leaves out, how many days side by side.
    var land = F4()
    /// Pixels across and down; the side of the moon that’s lit; how far up the climb is lit.
    var size = F4()
    /// How much of the mirrored picture’s texture was drawn on, across and down; how much of the traced shadow to use;
    /// and how much of the older of two mirrored pictures shows.
    var fit = F4(1, 1, 0, 0)
    /// Ways to look: ahead, right and up, so that ahead + right × x + up × y goes through that part of the picture. With each, one more:
    /// which way the sun is, east and south, and whether the moon’s own face is drawn.
    var ahead = F4(), right = F4(), above = F4()
    var wk0 = F4(), wk1 = F4(), wk2 = F4(), wk3 = F4(), wk4 = F4(), wk5 = F4(), wk6 = F4()
    var ed0 = F4(), ed1 = F4()
    /// The clouds’ shadows: how dark, how far towards the sun for each km up (east, south), how soft.
    var cast = F4()
  }

  static func four(_ v: V3, _ w: Double) -> SIMD4<Float> { SIMD4<Float>(Float(v.x), Float(v.y), Float(v.z), Float(w)) }
  private static let near = 0.0025

  /// What to give the drawing for one picture. `mirrored` is the world the other way up, for the water to show.
  static func uniforms(_ s: ValleyState, _ l: ValleyLight, frame: Frame, across: Int, down: Int, mirrored: Bool = false) -> Uniforms {
    let y = s.camera.yaw * rad
    let p = s.camera.pitch * rad
    let th = tan(s.camera.fov * rad / 2)
    var f = V3(cos(p) * sin(y), sin(p), -cos(p) * cos(y))
    var r = V3(cos(y), 0, sin(y))
    var u = cross(r, f)
    var eye = s.camera.at
    // Each row of the camera: what a place gives across, down and away. Depth’s the other way round (near is 1, far is 0), which keeps the far ridges apart.
    var rx = SIMD4<Double>(r, -dot(r, eye)) / (th * frame.aspect)
    let ry = SIMD4<Double>(u, -dot(u, eye)) / th
    var rw = SIMD4<Double>(f, -dot(f, eye))
    let mid = 1 - frame.part
    var up = (ry - rw * mid) / frame.part
    if mirrored {
      let over = { (v: SIMD4<Double>) in SIMD4<Double>(v.x, -v.y, v.z, v.w + 2 * s.level * v.y) }
      rx = over(rx)
      up = over(up)
      rw = over(rw)
      f.y = -f.y
      r.y = -r.y
      u.y = -u.y
      eye.y = 2 * s.level - eye.y
    }
    var o = Uniforms()
    let col = { (i: Int) in SIMD4<Float>(Float(rx[i]), Float(up[i]), i == 3 ? Float(near) : 0, Float(rw[i])) }
    (o.vp0, o.vp1, o.vp2, o.vp3) = (col(0), col(1), col(2), col(3))
    o.eye = four(eye, s.level)
    o.sun = four(l.towards, s.clock)
    o.sunc = four(l.sun, l.exposure)
    o.zen = four(l.zenith, l.night)
    o.hor = four(l.horizon, frame.part)
    o.glow = four(l.glow, l.dusk)
    o.green = four(s.green, s.gold)
    o.air = SIMD4<Float>(Float(s.wind), Float(s.drift), Float(s.snowline), Float(s.moon))
    o.land = SIMD4<Float>(Float(s.dry), Float(s.flood), Float(s.leaf), Float(max(1, s.week.count)))
    o.size = SIMD4<Float>(Float(across), Float(down), Float(s.side), Float(s.reach))
    o.ahead = four(f + u * (th * mid), l.way.x)
    o.right = four(r * (th * frame.aspect), l.way.y)
    o.above = four(u * (th * frame.part), s.face)
    let one = SIMD4<Double>(s.cloud, s.fog, s.rain, s.snow)
    let day = { (i: Int) -> SIMD4<Float> in
      let v = i < s.week.count ? one + (s.week[i] - one) * s.split : one
      return SIMD4<Float>(Float(v.x), Float(v.y), Float(v.z), Float(v.w))
    }
    (o.wk0, o.wk1, o.wk2, o.wk3, o.wk4, o.wk5, o.wk6) = (day(0), day(1), day(2), day(3), day(4), day(5), day(6))
    let end = { (i: Int) -> Float in i < s.edges.count ? Float(s.edges[i]) : 1 }
    o.ed0 = SIMD4<Float>(end(0), end(1), end(2), end(3))
    o.ed1 = SIMD4<Float>(end(4), end(5), end(6), 1)
    var then = s
    then.t -= s.late
    o.cast = cast(s, s.late == 0 ? l : light(then))
    return o
  }

  /// Where a place is on the picture, 0 to 1 across and down it; nil behind.
  static func place(_ q: V3, _ u: Uniforms) -> SIMD2<Double>? {
    let v = u.vp0 * Float(q.x) + u.vp1 * Float(q.y) + u.vp2 * Float(q.z) + u.vp3
    guard v.w > 0.001 else { return nil }
    return SIMD2<Double>((Double(v.x / v.w) + 1) / 2, (1 - Double(v.y / v.w)) / 2)
  }

  // MARK: - White words straight on it

  /// How much of the night is laid over the lake where white words stand on it with nothing behind them: over the sky and the mountains, and over the water under them.
  struct Shade: Equatable {
    var sky = 0.0
    var low = 0.0
    /// Down the screen, 0 to 1: how much of `sky` and of `low` there is. (the top has `Backdrop`’s own evening over it already)
    static let skyStops: [(at: Double, much: Double)] = [(0, 0.72), (0.2, 0.88), (0.3, 1), (0.7, 1), (0.8, 0), (1, 0)]
    static let lowStops: [(at: Double, much: Double)] = [(0, 0), (0.67, 0), (0.77, 1), (1, 1)]
    /// All there is of it at one height, for the tests.
    func at(_ y: Double) -> Double { 1 - (1 - sky * Self.part(Self.skyStops, y)) * (1 - low * Self.part(Self.lowStops, y)) }
    private static func part(_ stops: [(at: Double, much: Double)], _ y: Double) -> Double {
      guard let after = stops.firstIndex(where: { $0.at >= y }), after > 0 else { return stops.first?.much ?? 0 }
      let a = stops[after - 1], b = stops[after]
      return mix(a.much, b.much, (y - a.at) / (b.at - a.at))
    }
  }
  /// What’s laid over it, blue as the sky is and never grey, and how white the smaller words there are: together they’re 4.5 to 1 on the lightest there is.
  static let dusk = V3(0.04, 0.085, 0.21)
  static let quiet = 0.94
  /// And how bright the moon’s own face is there, of what it is anywhere else: still the lightest thing in the sky, and 3 to 1 under the large figures. Small words only ever go over it as the page is scrolled, with the frost over it too.
  static let quietMoon = 0.15

  /// No more of it than the words need: little by night, but over the water the moon’s on, and the most under broken cloud or in mist at midday. What the lightest there is comes to was measured
  /// from the lake itself (tools/valley/look.py) at every hour, and under every sky: NearTests has it.
  static func shade(_ scene: Scene, hour: Double? = nil) -> Shade {
    let s = state(scene, hour: hour), l = light(s)
    let mist: Double = clamp(s.fog / 0.35)
    let broken: Double = 1 - ramp(0.6, 1, s.cloud) * (1 - mist)
    // (by night it’s thin cloud with the moon on it that’s the lightest)
    let lit: Double = ramp(0.05, 0.3, s.cloud) * (1 - ramp(0.58, 0.76, s.cloud))
    // (a whole lid’s darker than the plain sky that’s there for a moment before the lake is, and both have to do)
    let most: Double = bright(gradient(s)[3]) * max(1, 0.89 + 0.1 * l.dusk + 0.34 * broken) + l.night * (0.06 * broken + 0.085 * lit)
    // (under the sky it’s darker, but for snow that’s come down to the water, mist, rain and the moon. From anywhere but the shore the sky isn’t only at the top)
    let pale: Double = max(mist, 1 - clamp(s.snowline), 0.4 * s.rain, l.night)
    // (the moon’s path over the water is bright however dark it is round it: only the water’s any darker for that, or all of it where there’s water half way up)
    let path: Double = l.night > 0.5 ? bright(tone(l.horizon * 0.6 + l.sun * (0.44 * s.moon * (1 - 0.94 * ramp(0.35, 1, s.cloud))), l.exposure)) : 0
    guard scene.view == .shore else {
      let all: Double = laid(max(most * 1.04, path))
      return Shade(sky: all, low: all)
    }
    return Shade(sky: laid(most), low: laid(max(most * (0.66 + 0.32 * pale), path)))
  }
  /// How much of `dusk` brings something so light down to what the words can be read on.
  private static func laid(_ light: Double) -> Double {
    let grey: Double = light <= 0.0031308 ? light * 12.92 : 1.055 * pow(light, 1 / 2.4) - 0.055
    return clamp((grey - 0.3945) / (grey - 0.094), 0, 0.75)
  }
  private static func bright(_ c: V3) -> Double {
    func one(_ v: Double) -> Double { v <= 0.04045 ? v / 12.92 : pow((v + 0.055) / 1.055, 2.4) }
    return 0.2126 * one(c.x) + 0.7152 * one(c.y) + 0.0722 * one(c.z)
  }

  // MARK: - Until there’s a valley

  /// A light as it’s shown, 0 to 1: `tone` in Valley.metal.
  static func tone(_ light: V3, _ exposure: Double) -> V3 {
    var c = light * exposure
    c = V3(max(c.x, 0), max(c.y, 0), max(c.z, 0))
    c = mix(V3(repeating: dot(c, V3(0.21, 0.72, 0.07))), c, 1.06)
    let film = { (v: Double) in (v * (2.51 * v + 0.03)) / (v * (2.43 * v + 0.59) + 0.14) }
    c = V3(film(c.x), film(c.y), film(c.z))
    c = mix(c, V3(repeating: dot(c, V3(0.3, 0.6, 0.1))), 0.06)
    return V3(pow(clamp(c.x), 1 / 2.2), pow(clamp(c.y), 1 / 2.2), pow(clamp(c.z), 1 / 2.2))
  }

  /// The sky’s colours from the top of the picture to the bottom, for the moment before the valley’s there. The lower half’s the lake, a little darker.
  static func gradient(_ s: ValleyState) -> [V3] {
    let l = light(s)
    let k = clamp((s.cloud - 0.35) / 0.65)
    let dull = k * k * (3 - 2 * k)
    let grey = { (c: V3, much: Double) -> V3 in
      let n = much * (1 - 0.55 * l.dusk)
      return mix(c, V3(0.79, 0.92, 1.31) * (dot(c, V3(0.3, 0.5, 0.2)) * mix(1, 0.8, n)), n)
    }
    let horizon = grey(l.horizon, dull * 0.85) * (1 - s.rain * 0.30)
    let zenith = mix(grey(l.zenith, dull * 0.8), horizon, dull * 0.6) * (1 - s.rain * 0.22)
    // (what the sun left along the bottom, as the drawn sky has it)
    let left = l.dusk * (1 - dull * 0.8) * 0.7
    let rose = V3(0.060, 0.022, 0.066)
    return [0.5, 0.25, 0.08, 0, -0.12, -0.5].map { (y: Double) -> V3 in
      let high = abs(y)
      let sky: V3 = mix(horizon, zenith, 1 - exp(-high * 3.6))
      let glow: V3 = l.glow * (exp(-high * 9) * 0.55) + rose * exp(-high * 4.2)
      return tone((sky + glow * left) * (y < 0 ? 0.72 : 1), l.exposure)
    }
  }
}
