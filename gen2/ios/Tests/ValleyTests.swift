import CoreGraphics
import Foundation
import ImageIO
import Metal
import XCTest

/// The valley: that a scene’s sums are what they were when its pictures were agreed, that the ground’s the ground, and that Metal draws it. The pictures are kept,
/// to look at: in VALLEY_OUT, or the temporary folder’s `valley`.
final class ValleyTests: XCTestCase {
  private typealias V3 = SIMD3<Double>

  private func same(_ a: V3, _ b: V3, _ within: Double = 1e-4, line: UInt = #line) {
    XCTAssertEqual(a.x, b.x, accuracy: within, line: line)
    XCTAssertEqual(a.y, b.y, accuracy: within, line: line)
    XCTAssertEqual(a.z, b.z, accuracy: within, line: line)
  }
  private func sky(_ at: Double = 13, cloud: Double = 0.3, rain: Double = 0, snow: Double = 0, see: Double = 25, wind: Double = 10, temp: Double = 14) -> Sky {
    Sky(at: at, cloud: cloud, rain: rain, snow: snow, see: see, wind: wind, temp: temp)
  }
  private func scene(
    _ now: Sky, from view: Scene.View = .shore, month: Double = 9.45, ground: Double? = nil, hours: [Sky]? = nil, days: [Sky]? = nil, climb: Scene.Climb? = nil
  ) -> Scene {
    let year = SceneSums.year(month)
    return Scene(view: view, now: now, month: month, up: year.up, down: year.down, moon: 0.33, ground: ground, hours: hours, days: days, climb: climb)
  }

  // MARK: - The sums (the figures are those the agreed pictures were drawn with)

  func testTheTimeOfYear() {
    let spring = SceneSums.year(3)
    XCTAssertEqual(spring.leaf, 0.11, accuracy: 1e-4)
    XCTAssertEqual(spring.up, 7.04701, accuracy: 1e-4)
    XCTAssertEqual(spring.top, 31.42594, accuracy: 1e-4)
    same(spring.green, V3(0.492, 0.604, 0.138))
    let autumn = SceneSums.year(9.45)
    XCTAssertEqual(autumn.gold, 0.79687, accuracy: 1e-4)
    XCTAssertEqual(autumn.down, 18.54372, accuracy: 1e-4)
    // (New Year is New Year from either side)
    XCTAssertEqual(SceneSums.year(0).up, SceneSums.year(12).up, accuracy: 1e-9)
  }

  func testTheLightThroughADay() {
    let day = SceneSums.light(13.2, up: 7, down: 18, top: 40)
    same(day.zenith, V3(0.07679, 0.22117, 0.65383))
    same(day.sun, V3(4.04576, 3.62237, 3.07983))
    same(day.towards, V3(-0.76774, 0.63207, -0.10517))
    XCTAssertEqual(day.exposure, 0.72617, accuracy: 1e-4)
    let dusk = SceneSums.light(20.2, up: 5, down: 20.5, top: 46)
    same(dusk.horizon, V3(0.86709, 0.48181, 0.36268))
    let dawn = SceneSums.light(4.7, up: 5, down: 20.5, top: 46)
    same(dawn.sun, V3(0.76, 0.22, 0.076))
    XCTAssertEqual(dawn.night, 0)
    XCTAssertEqual(dawn.dusk, 0.91429, accuracy: 1e-4)
    let night = SceneSums.light(2, up: 5, down: 20.5, top: 46)
    XCTAssertEqual(night.night, 1)
    same(night.sun, V3(0.085, 0.11, 0.165))
    XCTAssertEqual(SceneSums.light(26, up: 5, down: 20.5, top: 46), night)
    // Where the sun sets after midnight, it’s still up then.
    XCTAssertEqual(SceneSums.light(0.2, up: 2, down: 24.5, top: 50).night, 0)
  }

  /// December, a little after five: an hour and eight minutes after sunset. It’s deep violet over what the sun left, and never flat grey.
  func testDusk() {
    let l = SceneSums.light(17.08, up: 8.1, down: 15.95, top: 14)
    XCTAssertGreaterThan(l.dusk, 0.5)
    XCTAssertGreaterThan(l.night, 0.5)
    XCTAssertLessThan(l.night, 1)
    XCTAssertGreaterThan(l.zenith.z, l.zenith.x * 3)
    XCTAssertGreaterThan(l.glow.x, l.glow.y * 2)
    // (the glow’s where the sun went, though it’s the moon that lights the ground)
    XCTAssertEqual(l.way.x, sin(345 * Double.pi / 180), accuracy: 1e-6)
    XCTAssertGreaterThan(l.towards.y, 0.4)
    // Under cloud it’s still violet: more blue in it than green, and more red.
    var under = scene(sky(17.08, cloud: 0.8), month: 11.92)
    (under.up, under.down) = (8.1, 15.95)
    let top = SceneSums.gradient(SceneSums.state(under))[1]
    XCTAssertGreaterThan(top.z, top.y * 1.15)
    XCTAssertGreaterThan(top.x, top.y)
    // From the sun’s going down to night nothing jumps.
    var was = SceneSums.light(15.9, up: 8.1, down: 15.95, top: 14)
    for i in 1...120 {
      let now = SceneSums.light(15.9 + Double(i) / 60, up: 8.1, down: 15.95, top: 14)
      XCTAssertLessThan(abs(now.zenith.x * now.exposure - was.zenith.x * was.exposure), 0.006)
      XCTAssertLessThan(abs(now.dusk - was.dusk), 0.03)
      XCTAssertLessThan(abs(now.sun.x - was.sun.x), 0.12)
      was = now
    }
    XCTAssertEqual(was.dusk, 0, accuracy: 0.01)
    XCTAssertEqual(was.night, 1)
  }

  func testWhereTheSunNeverSetsOrRises() {
    var there = scene(sky(0))
    (there.up, there.down) = (nil, nil)
    there.month = 6
    XCTAssertEqual(SceneSums.light(SceneSums.state(there)).night, 0)
    there.month = 0.2
    there.now.at = 13
    XCTAssertGreaterThan(SceneSums.light(SceneSums.state(there)).night, 0)
  }

  func testTheWeather() {
    let clear = SceneSums.air(sky(cloud: 0.2))
    XCTAssertEqual(clear.fog, 0)
    XCTAssertEqual(clear.rain, 0)
    XCTAssertEqual(clear.snowline, 0.15 + 14 / 6.5, accuracy: 1e-9)
    let foul = SceneSums.air(sky(cloud: 0.98, rain: 6, see: 5, wind: 52, temp: 9))
    XCTAssertEqual(foul.rain, 1)
    XCTAssertEqual(foul.wind, 1)
    XCTAssertEqual(foul.fog, pow(4.0 / 9, 1.6) * 0.95, accuracy: 1e-9)
    let white = SceneSums.air(sky(snow: 1.25, temp: -3))
    XCTAssertEqual(white.snow, 0.475, accuracy: 1e-9)
    XCTAssertEqual(white.snowline, 0)
    XCTAssertEqual(SceneSums.air(sky(see: 0)).fog, 0.95, accuracy: 1e-9)
  }

  func testAnHourOfTheDay() {
    let hours = [sky(6, cloud: 0), sky(9, cloud: 0.6, rain: 1.25), sky(12, cloud: 1)]
    let s = SceneSums.state(scene(sky(6), hours: hours), hour: 7.5)
    XCTAssertEqual(s.t, 7.5)
    XCTAssertEqual(s.cloud, 0.3, accuracy: 1e-9)
    XCTAssertEqual(SceneSums.state(scene(sky(6), hours: hours), hour: 23).cloud, 1)
    // (with no hours the light still moves, and the weather’s now’s)
    XCTAssertEqual(SceneSums.state(scene(sky(6)), hour: 20).t, 20)
    XCTAssertEqual(SceneSums.state(scene(sky(6)), hour: 20).cloud, 0.3)
  }

  func testTheLake() {
    let usual = SceneSums.state(scene(sky()))
    XCTAssertEqual(usual.level, 0)
    let wet = SceneSums.state(scene(sky(), ground: 1))
    XCTAssertEqual(wet.level, 0.0065)
    XCTAssertEqual(wet.flood, 1)
    XCTAssertEqual(wet.dry, 0)
    let parched = SceneSums.state(scene(sky(), ground: -1))
    XCTAssertEqual(parched.level, -0.016)
    XCTAssertEqual(parched.dry, 1)
    XCTAssertEqual(SceneSums.lifted(wet.camera, ground: -0.01, level: wet.level).at.y, 0.011, accuracy: 1e-9)
  }

  func testTheMoon() {
    var s = scene(sky())
    s.moon = 0
    XCTAssertEqual(SceneSums.state(s).moon, 0, accuracy: 1e-9)
    s.moon = 0.5
    XCTAssertEqual(SceneSums.state(s).moon, 1, accuracy: 1e-9)
    s.moon = 0.25
    XCTAssertEqual(SceneSums.state(s).side, 1)
    s.moon = 0.75
    XCTAssertEqual(SceneSums.state(s).side, -1)
    XCTAssertEqual(SceneSums.state(s).moon, 0.5, accuracy: 1e-9)
    // A thin one lights less.
    s.now.at = 1
    s.moon = 0.5
    let full = SceneSums.light(SceneSums.state(s)).sun.z
    s.moon = 0.05
    XCTAssertLessThan(SceneSums.light(SceneSums.state(s)).sun.z, full * 0.6)
  }

  func testAWeek() {
    XCTAssertEqual(SceneSums.edges(7, open: nil)[0], 1.0 / 7, accuracy: 1e-9)
    let edges = SceneSums.edges(7, open: 5)
    XCTAssertEqual(edges[4], 0.5, accuracy: 1e-9)
    XCTAssertEqual(edges[5], 0.9, accuracy: 1e-9)
    XCTAssertEqual(edges[6], 1)
    let s = SceneSums.state(scene(sky(), days: (0..<9).map { _ in sky(see: 0) }), day: 5)
    XCTAssertEqual(s.week.count, 7)
    XCTAssertEqual(s.week[0].y, 0.52)
    XCTAssertEqual(s.edges, edges)
  }

  func testMovingFromOneToAnother() {
    var s = SceneSums.state(scene(sky(22)))
    let want = SceneSums.state(scene(sky(1.5, cloud: 1), from: .ridge, climb: Scene.Climb(done: 0.4, reach: 1)))
    // On through midnight, and never back through the day.
    var n = 0
    while SceneSums.step(&s, towards: want, by: 1.0 / 60) {
      XCTAssertEqual(SceneSums.light(s).night, 1, accuracy: 1e-9)
      n += 1
      if n > 1200 { break }
    }
    XCTAssertLessThan(n, 400)
    XCTAssertEqual(s.t, 1.5, accuracy: 0.002)
    XCTAssertEqual(s.cloud, 1, accuracy: 0.002)
    XCTAssertEqual(s.camera.yaw, 27, accuracy: 0.002)
    XCTAssertGreaterThan(s.clock, 5)
    // A tenth of a second at the page’s own rate.
    var one = SceneSums.state(scene(sky(cloud: 0)))
    _ = SceneSums.step(&one, towards: SceneSums.state(scene(sky(cloud: 1))), by: 0.1)
    XCTAssertEqual(one.cloud, 1 - exp(-0.27), accuracy: 1e-9)
    // With nothing to move, it’s there at once and the water’s where it was.
    let clock = s.clock
    XCTAssertTrue(SceneSums.step(&s, towards: one, by: 0, still: true))
    XCTAssertFalse(SceneSums.step(&s, towards: one, by: 0, still: true))
    XCTAssertEqual(s.clock, clock)
    XCTAssertEqual(s.camera, one.camera)
  }

  func testAWeekComesApartAndGoesBack() {
    var s = SceneSums.state(scene(sky(cloud: 0.5)))
    let days = SceneSums.state(scene(sky(), days: (0..<7).map { sky(cloud: Double($0) / 6) }), day: 2)
    XCTAssertTrue(SceneSums.step(&s, towards: days, by: 0.01))
    let light = SceneSums.light(s)
    let first = SceneSums.uniforms(s, light, frame: SceneSums.Frame(aspect: 0.46, part: 1), across: 10, down: 20)
    XCTAssertEqual(first.land.w, 7)
    XCTAssertEqual(first.wk0.x, first.wk6.x, accuracy: 0.05)
    for _ in 0..<600 { _ = SceneSums.step(&s, towards: days, by: 1.0 / 60) }
    XCTAssertEqual(s.edges[2], 0.6, accuracy: 1e-3)
    let one = SceneSums.state(scene(sky()))
    for _ in 0..<600 { _ = SceneSums.step(&s, towards: one, by: 1.0 / 60) }
    XCTAssertTrue(s.week.isEmpty)
  }

  /// How dark the clouds’ shadows are, how far off what throws them is, and how soft.
  private func cast(_ change: (inout ValleyState) -> Void = { _ in }) -> SIMD4<Float> {
    var s = ValleyState()
    (s.t, s.up, s.down, s.top, s.cloud) = (13.2, 7, 18, 40, 0.5)
    change(&s)
    return SceneSums.cast(s, SceneSums.light(s))
  }
  func testTheCloudsShadows() {
    let its = cast()
    XCTAssertEqual(its.x, 0.85, accuracy: 1e-3)
    XCTAssertEqual(its.y, -1.0935, accuracy: 1e-3)
    XCTAssertEqual(its.z, -0.1498, accuracy: 1e-3)
    XCTAssertEqual(its.w, 0.1521, accuracy: 1e-3)
    // None with a clear sky, a whole lid, in fog, by night, as the sun sets, in heavy rain or snow, or over a week’s days.
    for cloud in [0, 0.05, 0.95, 1] { XCTAssertEqual(cast { $0.cloud = cloud }.x, 0, "\(cloud)") }
    XCTAssertEqual(cast { $0.fog = 0.82 }.x, 0)
    XCTAssertEqual(cast { $0.t = 2 }.x, 0)
    XCTAssertEqual(cast { $0.t = 18 }.x, 0)
    XCTAssertEqual(cast { $0.rain = 1 }.x, 0)
    XCTAssertEqual(cast { $0.snow = 1 }.x, 0)
    XCTAssertEqual(cast { $0.split = 1 }.x, 0)
    // More as the cloud comes, and less as it closes over.
    let comes = [0.05, 0.1, 0.2, 0.3].map { (cloud: Double) in cast { $0.cloud = cloud }.x }
    let goes = [0.72, 0.75, 0.85, 0.94, 0.95].map { (cloud: Double) in cast { $0.cloud = cloud }.x }
    for i in 1..<comes.count { XCTAssertGreaterThan(comes[i], comes[i - 1]) }
    for i in 1..<goes.count { XCTAssertLessThan(goes[i], goes[i - 1]) }
    // Through a whole day, a minute at a time, they come and go without a jump, and nothing that throws one’s too far off to be there.
    var was = cast { $0.t = 0 }
    for minute in 1...1440 {
      let now = cast { $0.t = Double(minute) / 60 }
      XCTAssertLessThan(abs(now.x - was.x), 0.05, "\(minute)")
      XCTAssertLessThan(max(abs(now.y), abs(now.z)), 13, "\(minute)")
      was = now
    }
    // (and it’s what the drawing’s given, the mirrored world’s as well)
    var s = ValleyState()
    s.cloud = 0.5
    let light = SceneSums.light(s)
    for mirrored in [false, true] {
      let given = SceneSums.uniforms(s, light, frame: SceneSums.Frame(aspect: 0.5, part: 1), across: 10, down: 20, mirrored: mirrored)
      XCTAssertEqual(given.cast, SceneSums.cast(s, light))
      XCTAssertGreaterThan(given.cast.x, 0.5)
    }
  }

  /// A page says the hour to five minutes, and the sun’s there in a second or two. What’s thrown from the clouds’ height goes with the clouds all the same:
  /// never faster than a light wind takes them, however low the sun is.
  func testTheCloudsShadowsDontLurchAsTheHourGoesOn() {
    func thrown(_ s: ValleyState) -> SIMD4<Float> { SceneSums.uniforms(s, SceneSums.light(s), frame: SceneSums.Frame(aspect: 0.5, part: 1), across: 10, down: 20).cast }
    let wind = SceneSums.blown(0) * 0.02 / 0.30
    var most = 0.0, atOnce = 0.0
    for (up, down, top) in [(8.3, 15.9, 14.0), (7.5, 18.1, 35), (4.8, 21.4, 58)] {
      var hour = up + 0.5
      while hour < down - 0.5 {
        var s = ValleyState()
        (s.t, s.up, s.down, s.top, s.cloud) = (hour, up, down, top, 0.45)
        var want = s
        want.t += 1.0 / 12
        let first = thrown(s), last = thrown(want)
        atOnce = max(atOnce, Double(max(abs(last.y - first.y), abs(last.z - first.z))) * 2.4)
        var was = first, going = 0
        for _ in 0..<(20 * 180) {
          if SceneSums.step(&s, towards: want, by: 0.05) { going += 1 }
          let now = thrown(s)
          most = max(most, Double(max(abs(now.y - was.y), abs(now.z - was.z))) * 2.4 / 0.05)
          was = now
        }
        XCTAssertLessThan(going, 60, "that they’re behind isn’t a thing to draw faster for")
        XCTAssertEqual(s.late, 0, "they’ve caught up well before the next")
        XCTAssertEqual(was, last, "\(hour)")
        hour += 0.5
      }
    }
    XCTAssertGreaterThan(atOnce, 0.5, "half a kilometre of it, in a morning")
    XCTAssertLessThan(most, wind, "km a second")
  }
  /// A finger on the hour, another day, or going straight there: then they’re with the sun, all but the last few minutes of a long way.
  func testTheCloudsShadowsGoWithTheHourThatsAskedFor() {
    var s = SceneSums.state(scene(sky(9, cloud: 0.45)))
    let want = SceneSums.state(scene(sky(14, cloud: 0.45)))
    for _ in 0..<60 {
      _ = SceneSums.step(&s, towards: want, by: 1.0 / 60)
      XCTAssertLessThanOrEqual(abs(s.late), SceneSums.latest)
    }
    XCTAssertGreaterThan(s.late, 0)
    for _ in 0..<30 { _ = SceneSums.step(&s, towards: want, by: 1.0 / 60, quick: true) }
    XCTAssertEqual(s.late, 0, accuracy: 1e-3)
    _ = SceneSums.step(&s, towards: SceneSums.state(scene(sky(10))), by: 1.0 / 60)
    XCTAssertLessThan(s.late, 0, "it can go back as well")
    _ = SceneSums.step(&s, towards: want, by: 0, still: true)
    XCTAssertEqual(s.late, 0)
    // (on through midnight isn’t a day’s worth of it)
    var night = SceneSums.state(scene(sky(23.95)))
    _ = SceneSums.step(&night, towards: SceneSums.state(scene(sky(0))), by: 1.0 / 60)
    XCTAssertEqual(night.late, 0, accuracy: 0.01)
  }

  func testWhatTheDrawingsGiven() throws {
    // Valley.metal’s `ValleyIn` is this, byte for byte.
    XCTAssertEqual(MemoryLayout<SceneSums.Uniforms>.stride, 448)
    XCTAssertEqual(MemoryLayout<SceneSums.Uniforms>.offset(of: \.eye), 64)
    XCTAssertEqual(MemoryLayout<SceneSums.Uniforms>.offset(of: \.air), 176)
    XCTAssertEqual(MemoryLayout<SceneSums.Uniforms>.offset(of: \.ahead), 240)
    XCTAssertEqual(MemoryLayout<SceneSums.Uniforms>.offset(of: \.wk0), 288)
    XCTAssertEqual(MemoryLayout<SceneSums.Uniforms>.offset(of: \.ed0), 400)
    XCTAssertEqual(MemoryLayout<SceneSums.Uniforms>.offset(of: \.cast), 432)
    // Which way the sun is, how much dusk and whether the moon’s face is drawn go in what was spare.
    var dusk = SceneSums.state(scene(sky(19.6)))
    dusk.face = 0
    let l = SceneSums.light(dusk)
    let given = SceneSums.uniforms(dusk, l, frame: SceneSums.Frame(aspect: 0.5, part: 1), across: 10, down: 20)
    XCTAssertEqual(given.glow.w, Float(l.dusk))
    XCTAssertEqual(given.ahead.w, Float(l.way.x))
    XCTAssertEqual(given.right.w, Float(l.way.y))
    XCTAssertEqual(given.above.w, 0)
    var s = ValleyState()
    s.camera = ValleyCamera(at: V3(0, 1, 0), yaw: 0, pitch: 0, fov: 60)
    let whole = SceneSums.uniforms(s, SceneSums.light(s), frame: SceneSums.Frame(aspect: 0.5, part: 1), across: 100, down: 200)
    let ahead = try XCTUnwrap(SceneSums.place(V3(0, 1, -5), whole))
    XCTAssertEqual(ahead.y, 0.5, accuracy: 1e-5)
    XCTAssertNil(SceneSums.place(V3(0, 1, 5), whole))
    // The top three quarters of it’s the same picture, cut off.
    let frame = SceneSums.Frame(aspect: 0.5, part: 0.75)
    let strip = SceneSums.uniforms(s, SceneSums.light(s), frame: frame, across: 100, down: 150)
    let across = try XCTUnwrap(SceneSums.place(V3(0, 1, -5), strip))
    XCTAssertEqual(across.y, 0.5 / 0.75, accuracy: 1e-5)
    // In the lake, a place shows where its mirrored self would be.
    let under = SceneSums.uniforms(s, SceneSums.light(s), frame: SceneSums.Frame(aspect: 0.5, part: 1), across: 100, down: 200, mirrored: true)
    let one = try XCTUnwrap(SceneSums.place(V3(0.3, 0.7, -5), under))
    let two = try XCTUnwrap(SceneSums.place(V3(0.3, -0.7, -5), whole))
    XCTAssertEqual(one.y, two.y, accuracy: 1e-5)
  }

  func testThePlainSky() {
    let day = SceneSums.gradient(SceneSums.state(scene(sky(cloud: 0))))
    let night = SceneSums.gradient(SceneSums.state(scene(sky(1, cloud: 0))))
    XCTAssertEqual(day.count, 6)
    XCTAssertGreaterThan(day[0].z, day[0].x)
    XCTAssertGreaterThan(day[3].x, night[3].x)
    for c in day + night { XCTAssertTrue((0...1).contains(c.x) && (0...1).contains(c.y) && (0...1).contains(c.z)) }
  }

  // MARK: - The ground

  func testTheGround() throws {
    let bundle = Bundle(for: ValleyTests.self)
    let ground = try ValleyGround.read { bundle.url(forResource: $0, withExtension: "bin") }
    XCTAssertEqual(ground.trees.count, 122_851 * 2)
    XCTAssertEqual(ground.squares.reduce(0) { $0 + $1.count }, 122_851)
    XCTAssertEqual(ground.heights.min(), 0)
    XCTAssertEqual(ground.heights.max(), 60091)
    // (the lake’s where the shore looks out over it, and the climb goes up to its mountain’s top)
    XCTAssertLessThan(ground.at(0.5, 0), 0)
    let climb = ground.climb()
    same(climb.at(1), V3(2.26755, 2.65500, -9.23865), 1e-3)
    XCTAssertLessThan(climb.at(0).y, climb.at(0.5).y)
    XCTAssertEqual(climb.ribbon.count, climb.places.count * 2)
    // (what’s kept of it once it’s been sent still knows how high it is)
    var kept = ground
    kept.sent()
    XCTAssertTrue(kept.heights.isEmpty && kept.trees.isEmpty)
    XCTAssertEqual(kept.at(2.2, -9), ground.at(2.2, -9))
    XCTAssertEqual(kept.squares.count, ground.squares.count)
  }

  // MARK: - The pictures

  private var out: URL {
    let named = ProcessInfo.processInfo.environment["VALLEY_OUT"].map { URL(fileURLWithPath: $0, isDirectory: true) }
    return named ?? URL(fileURLWithPath: NSTemporaryDirectory()).appendingPathComponent("valley", isDirectory: true)
  }

  func testItsDrawn() throws {
    guard MTLCreateSystemDefaultDevice() != nil else { throw XCTSkip("no Metal here") }
    let valley = try ValleyRenderer.make()
    if let traced = valley.trace() { traced() }
    try FileManager.default.createDirectory(at: out, withIntermediateDirectories: true)

    let week = [
      sky(cloud: 0.45, temp: 14), sky(cloud: 0.4, see: 0.8, temp: 8), sky(cloud: 0.97, rain: 5, see: 5.2, wind: 50, temp: 9), sky(cloud: 0.92, rain: 3, see: 8, temp: 8),
      sky(cloud: 0.4), sky(cloud: 0.15, see: 30, temp: 28), sky(cloud: 0.55, snow: 0.6, see: 10, temp: -2),
    ]
    let all: [(String, Scene, Int?, Double)] = [
      ("midday", scene(sky(13.2, cloud: 0.5)), nil, 1),
      ("sunset", scene(sky(18.2, see: 20), from: .low), nil, 1),
      ("night", scene(sky(1.5, cloud: 0.12, see: 12, wind: 2, temp: 7), from: .low), nil, 1),
      ("dusk", scene(sky(19.6, see: 30)), nil, 1),
      ("dusk-cloud", scene(sky(19.6, cloud: 0.8, see: 30)), nil, 1),
      ("evening", scene(sky(18.2, cloud: 0.35, see: 30)), nil, 1),
      ("moon", scene(sky(23, cloud: 0.15, see: 30, temp: 7)), nil, 1),
      ("rain", scene(sky(13, cloud: 0.97, rain: 5, see: 5.2, wind: 53, temp: 9), month: 10.2), nil, 1),
      ("snow", scene(sky(11, cloud: 0.87, snow: 1.3, see: 5, temp: -2.5), month: 0.6), nil, 1),
      ("mist", scene(sky(8, cloud: 0.4, see: 0.8, wind: 2, temp: 8), from: .wood, month: 8.9), nil, 1),
      ("flood", scene(sky(13, cloud: 0.91, rain: 1.6, see: 10.5, wind: 19, temp: 10), from: .reeds, month: 10.6, ground: 1), nil, 1),
      ("drought", scene(sky(13, cloud: 0.14, see: 30, wind: 9, temp: 29), from: .bank, month: 7.4, ground: -1), nil, 1),
      ("ridge", scene(sky(8, see: 3, wind: 5, temp: 8), from: .ridge, climb: Scene.Climb(done: 0.42, reach: 1)), nil, 1),
      ("week", scene(sky(), days: week), 5, 1),
      ("high", scene(sky(14, see: 30), from: .high), nil, 1),
      ("strip", scene(sky(17.6, see: 20)), nil, 0.47),
    ]
    for (name, scene, day, part) in all {
      var s = SceneSums.state(scene, day: day, strip: part < 1)
      s.camera = SceneSums.lifted(s.camera, ground: valley.ground.at(s.camera.at.x, s.camera.at.z), level: s.level)
      let across = 590
      let down = Int(1278 * part)
      let shot = ValleyRenderer.Shot(across: across, down: down, part: part, scale: 1.5, rays: false)
      let plain = try XCTUnwrap(valley.picture(s, shot), name)
      try look(plain, across, down, name)
      if valley.canTrace {
        var with = shot
        with.rays = true
        try look(try XCTUnwrap(valley.picture(s, with, times: 60), name), across, down, name + "-rays")
      }
    }
  }

  func testAPictureByItselfAndTheMirrorThatsKept() throws {
    guard MTLCreateSystemDefaultDevice() != nil else { throw XCTSkip("no Metal here") }
    let valley = try ValleyRenderer.make()
    if let traced = valley.trace() { traced() }
    func lifted(_ scene: Scene) -> ValleyState {
      var s = SceneSums.state(scene)
      s.camera = SceneSums.lifted(s.camera, ground: valley.ground.at(s.camera.at.x, s.camera.at.z), level: s.level)
      return s
    }
    func off(_ a: [UInt8], _ b: [UInt8]) -> Double {
      var sum = 0
      for i in a.indices { sum += abs(Int(a[i]) - Int(b[i])) }
      return Double(sum) / Double(max(1, a.count))
    }
    var here = lifted(scene(sky(13.2, cloud: 0.4)))
    let there = lifted(scene(sky(17.6, cloud: 0.1, see: 30)))
    var live = ValleyRenderer.Shot(across: 295, down: 639, scale: 1.5, rays: true)
    var alone = ValleyRenderer.Shot(across: 200, down: 200, scale: 1.25, rays: false)
    alone.alone = true

    // One of somewhere else is the same whatever’s been drawn before it, and it leaves the live one as it was.
    let before = try XCTUnwrap(valley.picture(here, live, times: 60))
    let other = try XCTUnwrap(valley.picture(there, alone))
    let after = try XCTUnwrap(valley.picture(here, live))
    let first = try XCTUnwrap(try ValleyRenderer.make().picture(there, alone))
    XCTAssertLessThan(off(before, after), 0.3)
    XCTAssertLessThan(off(other, first), 0.3)

    // A mirrored world that’s kept shows what one drawn each time does, and is drawn far less often.
    live.keeps = true
    let drawn = valley.tallied.mirrors
    var kept: [UInt8] = []
    for _ in 0..<30 {
      _ = SceneSums.step(&here, towards: here, by: 1.0 / 30)
      kept = try XCTUnwrap(valley.picture(here, live))
    }
    XCTAssertLessThan(valley.tallied.mirrors - drawn, 12)
    live.keeps = false
    XCTAssertLessThan(off(kept, try XCTUnwrap(valley.picture(here, live))), 0.8)
  }

  /// As tools/valley/look.py draws them, to hold beside.
  private func cloudy(_ at: Double, _ cloud: Double, see: Double = 25, from view: Scene.View = .shore, drift: Double = 25, on ground: ValleyGround) -> ValleyState {
    var s = SceneSums.state(scene(sky(at, cloud: cloud, see: see, wind: 13), from: view))
    (s.up, s.down, s.drift) = (7.5, 18.1, drift)
    s.camera = SceneSums.lifted(s.camera, ground: ground.at(s.camera.at.x, s.camera.at.z), level: s.level)
    return s
  }

  func testTheCloudsShadowsAreDrawn() throws {
    guard MTLCreateSystemDefaultDevice() != nil else { throw XCTSkip("no Metal here") }
    let valley = try ValleyRenderer.make(), ground = valley.ground
    try FileManager.default.createDirectory(at: out, withIntermediateDirectories: true)
    let all: [(String, ValleyState)] = [
      ("morning", cloudy(9.2, 0.4, on: ground)),
      ("noon", cloudy(12.4, 0.47, drift: 12, on: ground)),
      ("broken", cloudy(10, 0.65, on: ground)),
      ("high", cloudy(10, 0.45, from: .high, on: ground)),
      ("sunset", cloudy(17.9, 0.4, drift: 12, on: ground)),
      ("lid", cloudy(10, 0.95, on: ground)),
      ("night", cloudy(1.5, 0.45, on: ground)),
    ]
    for (name, s) in all {
      var shot = ValleyRenderer.Shot(across: 590, down: 1278, scale: 1.5, rays: false)
      shot.alone = true
      try look(try XCTUnwrap(valley.picture(s, shot), name), 590, 1278, "clouds-\(name)")
      shot.casts = false
      try look(try XCTUnwrap(valley.picture(s, shot), name), 590, 1278, "clouds-\(name)-before")
    }
  }

  /// Where the clouds begin is where they stay with Reduce Motion, and in a letter’s small lake: some of the hills are in shade there, and never most of them.
  func testTheLakeDoesntOpenInShade() throws {
    guard MTLCreateSystemDefaultDevice() != nil else { throw XCTSkip("no Metal here") }
    let valley = try ValleyRenderer.make(), across = 295, down = 639
    let rows = (down * 36 / 100 * across * 4)..<(down * 66 / 100 * across * 4)
    var all = 0.0
    for (month, hour) in [(9.45, 10.8), (9.45, 12), (1.6, 11.3)] {
      var s = SceneSums.state(scene(sky(hour, cloud: 0.47), month: month))
      s.camera = SceneSums.lifted(s.camera, ground: valley.ground.at(s.camera.at.x, s.camera.at.z), level: s.level)
      var shot = ValleyRenderer.Shot(across: across, down: down, scale: 1.5, rays: false)
      shot.alone = true
      let cast = try XCTUnwrap(valley.picture(s, shot))
      shot.casts = false
      let plain = try XCTUnwrap(valley.picture(s, shot))
      var sum = 0
      for i in rows { sum += Int(plain[i]) - Int(cast[i]) }
      let dark = Double(sum) / Double(rows.count * 3 / 4)
      XCTAssertGreaterThan(dark, 1, "there are some, \(month) \(hour)")
      all += dark / 3
    }
    // (tools/valley has it at 5.7 of 255. Where they used to begin it was 11.3)
    XCTAssertLessThan(all, 8.5)
  }

  /// That they’re where the sun and the wind put them, the right way up, in the lake as well, and that there’s nothing of them when there shouldn’t be. Each is by
  /// itself, as the live one’s traced shadows come in over many pictures, and no two of those are the same.
  func testTheCloudsThrowShadows() throws {
    guard MTLCreateSystemDefaultDevice() != nil else { throw XCTSkip("no Metal here") }
    let valley = try ValleyRenderer.make(), ground = valley.ground
    if let traced = valley.trace() { traced() }
    let across = 295, down = 639
    for rays in valley.canTrace ? [false, true] : [false] {
      func draw(_ s: ValleyState, casts: Bool = true) throws -> [UInt8] {
        var shot = ValleyRenderer.Shot(across: across, down: down, scale: 1.5, rays: rays)
        (shot.alone, shot.casts) = (true, casts)
        return try XCTUnwrap(valley.picture(s, shot))
      }
      // How much darker `b` is than `a`, of 255, in a part of the picture: from and to, as parts of it down and across.
      func darker(_ a: [UInt8], _ b: [UInt8], _ rows: (Double, Double), _ columns: (Double, Double) = (0, 1), size: Bool = false) -> Double {
        var sum = 0, count = 0
        for y in Int(Double(down) * rows.0)..<Int(Double(down) * rows.1) {
          for x in Int(Double(across) * columns.0)..<Int(Double(across) * columns.1) {
            let i = (y * across + x) * 4
            for c in 0..<3 {
              let d = Int(a[i + c]) - Int(b[i + c])
              sum += size ? abs(d) : d
            }
            count += 3
          }
        }
        return Double(sum) / Double(max(1, count))
      }

      let morning = cloudy(9.2, 0.4, on: ground)
      let plain = try draw(morning, casts: false), cast = try draw(morning)
      let edges = [0.40, 0.44, 0.49, 0.54, 0.60, 0.66]
      var land: [[Double]] = []
      for i in 0..<5 { land.append((0..<5).map { (k: Int) in darker(plain, cast, (edges[i], edges[i + 1]), (Double(k) / 5, Double(k + 1) / 5)) }) }
      let said = "rays \(rays), \(land)"
      XCTAssertGreaterThan(land[1][0], 25, said)
      for v in land[4] { XCTAssertGreaterThan(v, 15, said) }
      for v in land[2][1...3] { XCTAssertLessThan(v, 10, said) }
      for row in land[0...3] { XCTAssertLessThan(row[4], 12, said) }
      XCTAssertGreaterThan(darker(plain, cast, (0.68, 0.75)), 15, "the forest’s, in the lake")
      let fifth = across * (down / 5) * 4
      XCTAssertEqual(plain[..<fifth], cast[..<fifth], "the sky’s as it was")
      var lighter = 0
      for i in plain.indices where i % 4 != 3 { lighter = max(lighter, Int(cast[i]) - Int(plain[i])) }
      XCTAssertLessThanOrEqual(lighter, 2)
      // (the same moment is the same picture, which is what Reduce Motion has)
      XCTAssertEqual(try draw(morning), cast)

      // They go with the clouds, and it’s only they that do.
      let later = cloudy(9.2, 0.4, drift: 40, on: ground)
      XCTAssertGreaterThan(darker(cast, try draw(later), (0.42, 0.66), (0, 0.75), size: true), 8)
      XCTAssertLessThan(darker(plain, try draw(later, casts: false), (0.42, 0.66), (0, 0.75), size: true), 1)

      var week = SceneSums.state(scene(sky(), days: (0..<7).map { _ in sky(cloud: 0.5) }))
      week.camera = morning.camera
      let none: [(String, ValleyState)] = [
        ("night", cloudy(1.5, 0.45, on: ground)), ("lid", cloudy(10, 0.95, on: ground)), ("clear", cloudy(10, 0.05, on: ground)),
        ("fog", cloudy(10, 0.45, see: 0.8, on: ground)), ("week", week),
      ]
      for (name, s) in none { XCTAssertEqual(try draw(s), try draw(s, casts: false), name) }
    }
  }

  /// Keeps a picture, and sees that there’s something on it: not black, not all one colour, and the sky’s not the ground.
  private func look(_ bytes: [UInt8], _ across: Int, _ down: Int, _ name: String) throws {
    var rows: [Double] = []
    var low = 255.0
    var top = 0.0
    for y in 0..<down {
      var sum = 0.0
      for x in 0..<across {
        let i = (y * across + x) * 4
        let v = Double(Int(bytes[i]) + Int(bytes[i + 1]) + Int(bytes[i + 2])) / 3
        sum += v
        low = min(low, v)
        top = max(top, v)
      }
      rows.append(sum / Double(across))
    }
    let mean = rows.reduce(0, +) / Double(down)
    try write(bytes, across, down, name)
    XCTAssertGreaterThan(mean, 12, "\(name) is black")
    XCTAssertLessThan(mean, 245, "\(name) is white")
    XCTAssertGreaterThan(top - low, 20, "\(name) is blank")
    XCTAssertGreaterThan((rows.max() ?? 0) - (rows.min() ?? 0), 4, "\(name) is the same all the way down")
  }

  private func write(_ bytes: [UInt8], _ across: Int, _ down: Int, _ name: String) throws {
    let info = CGBitmapInfo(rawValue: CGBitmapInfo.byteOrder32Little.rawValue | CGImageAlphaInfo.noneSkipFirst.rawValue)
    let space = try XCTUnwrap(CGColorSpace(name: CGColorSpace.sRGB))
    let data = try XCTUnwrap(CGDataProvider(data: Data(bytes) as CFData))
    let image = try XCTUnwrap(
      CGImage(
        width: across, height: down, bitsPerComponent: 8, bitsPerPixel: 32, bytesPerRow: across * 4, space: space, bitmapInfo: info, provider: data, decode: nil,
        shouldInterpolate: false, intent: .defaultIntent))
    let at = out.appendingPathComponent("\(name).png")
    let to = try XCTUnwrap(CGImageDestinationCreateWithURL(at as CFURL, "public.png" as CFString, 1, nil))
    CGImageDestinationAddImage(to, image, nil)
    XCTAssertTrue(CGImageDestinationFinalize(to))
  }
}
