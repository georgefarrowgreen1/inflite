import XCTest

/// A day’s weather, a warning, what’s waiting for a yes and the rest of their kind: what the web says of each is read whole, and everything on a picture is where a finger would look for it.
final class NearTests: XCTestCase {
  private func file(_ name: String) throws -> [String: Any] {
    let at = try XCTUnwrap(Bundle(for: NearTests.self).url(forResource: "paper-\(name)", withExtension: "json"), name)
    return try XCTUnwrap(try JSONSerialization.jsonObject(with: Data(contentsOf: at)) as? [String: Any], name)
  }
  private func paper(_ name: String) throws -> Paper { try Paper.read(try file(name)) }
  private let days = ["near-day", "near-day-none", "near-day-late", "near-day-long"]
  private let warnings = ["near-warn", "near-warn-flood"]
  private let yeses = ["near-yes", "near-yes-long"]
  private let ways = ["near-way", "near-way-rain", "near-way-none"]
  private let adds = ["near-add", "near-add-over", "near-add-late"]
  private let layers = ["near-layer", "near-layer-wind", "near-layer-late"]
  private let orders = ["near-order", "near-order-two"]
  private let rows = ["near-earlier", "near-memory", "near-layer", "near-layer-wind", "near-layer-late"]
  private let things = ["near-thing-bill", "near-thing-place", "near-thing-done", "near-thing-message", "near-thing-sealed", "near-thing-gone"]
  private let asked = ["near-done", "near-yes-gone", "near-vote", "near-earlier", "near-earlier-none", "near-memory", "near-memory-none", "near-memory-locked", "near-device", "near-device-getting", "near-like", "near-job", "near-left", "near-more", "near-more-gone"]

  func testTheyAreAllDrawn() throws {
    let most: [[String]] = [days, warnings, ["near-warn-over", "near-talk", "near-month", "near-week"], yeses, asked, ways, things, adds, orders, layers]
    for name in most.flatMap({ (some: [String]) -> [String] in some }) {
      let one = try paper(name)
      XCTAssertFalse(one.hasMore, name)
      // (what's only rows, or a thing by itself, has the page those have)
      XCTAssertTrue(one.isDeep || (rows + things).contains(name), name)
      XCTAssertEqual(Set(one.parts.map(\.id)).count, one.parts.count, name)
    }
    for path in ["/weather/day/2026-12-26", "/ask/plan/pln_a", "/ask/earlier", "/ask/memory", "/ask/device", "/ask/job/new", "/ask/job/job_a", "/ask/left/run_a", "/ask/like/a", "/ask/more/app_a", "/ask/0193-ab"] { XCTAssertTrue(NativePaths.isMade(path), path) }
  }

  func testADayHasItsHoursOverTheLake() throws {
    for name in days {
      let one = try paper(name), day = try XCTUnwrap(one.nearDay, name)
      XCTAssertTrue(one.isOverSky, name)
      XCTAssertTrue(!day.stops.isEmpty || day.none != nil || day.wait == true, name)
      for stop in day.stops {
        XCTAssertTrue([stop.t, stop.r, stop.w, stop.warm].allSatisfy { $0 >= 0 && $0 <= 1 }, "\(name) \(stop.time)")
        // (it’s one of the hours the lake can be looked at in)
        XCTAssertTrue(one.scene?.hours?.contains { abs($0.at - (day.lake + stop.at)) < 1.01 } ?? false, "\(name) \(stop.time)")
      }
    }
    let day = try XCTUnwrap(try paper("near-day").nearDay)
    XCTAssertEqual(day.stops[day.home].time, "20:00")
    XCTAssertEqual(day.turn.before?.label, "Today")
  }

  func testAWarningIsWholeOrNotThere() throws {
    for name in warnings {
      let warn = try XCTUnwrap(try paper(name).nearWarn, name)
      XCTAssertLessThanOrEqual(warn.bar.from, warn.bar.to, name)
      for area in warn.map?.areas ?? [] { XCTAssertEqual(area.ring.count % 2, 0, name) }
    }
    // one that can’t be read is never a page with its warning left off
    var broken = try file("near-warn"), parts = try XCTUnwrap(broken["parts"] as? [[String: Any]])
    let at = try XCTUnwrap(parts.firstIndex { $0["k"] as? String == "nearWarn" })
    parts[at]["level"] = "mauve"
    broken["parts"] = parts
    XCTAssertNil(try? Paper.read(broken))
  }

  func testAWarningsNameIsNeverCut() throws {
    // (beside Back there’s room for about fourteen letters, 375 wide. Longer than that, all of it’s the page’s heading, as it was given)
    for name in ["Wind", "Snow and ice", "Thunderstorm", "Flood alert"] { XCTAssertTrue(NearSums.isBeside(name), name) }
    for name in ["Flood alert: River Ouse at Naburn Lock and riverside paths", "Extreme high temperatures"] { XCTAssertFalse(NearSums.isBeside(name), name) }
    XCTAssertTrue(NearSums.isBeside(try paper("near-warn").title))
    let long = try paper("near-warn-flood")
    XCTAssertEqual(long.title, "Flood alert: River Ouse at Naburn Lock and riverside paths")
    XCTAssertFalse(NearSums.isBeside(long.title))
  }

  // MARK: - White words on a pale sky

  private struct Lake {
    var name: String, view: Scene.View = .shore, month: Double, up: Double, down: Double, at: Double, cloud: Double, rain = 0.0, see = 25.0, temp: Double
    /// The lightest there is, a tenth of the screen at a time from its top.
    var seen: [Int]
    var scene: Scene { Scene(view: view, now: Sky(at: at, cloud: cloud, rain: rain, snow: 0, see: see, wind: 13, temp: temp), month: month, up: up, down: down, moon: 0.5) }
  }
  /// How well the smaller words of a day stand out on what’s there, with Backdrop’s own evening over the top of it and then as much more as there is. In more contrast both only ever do better.
  private func reads(_ light: MindSaidSums.Ink, at y: Double, under shade: SceneSums.Shade) -> Double {
    let evening = y < 0.16 ? 0.36 - 0.14 * y / 0.16 : max(0, 0.22 * (0.34 - y) / 0.18), night = MindSaidSums.Ink(SceneSums.dusk.x, SceneSums.dusk.y, SceneSums.dusk.z)
    let under = light.to(MindSaidSums.Ink(0.05, 0.055, 0.13), evening).to(night, shade.at(y))
    return MindSaidSums.contrast(under.to(MindSaidSums.Ink(0.92, 0.93, 1), SceneSums.quiet), under)
  }

  /// The colours are out of the lake’s own pictures (tools/valley/look.py), each at its palest. The shade under the letters themselves isn’t counted.
  func testADayIsReadOnEveryLake() {
    let winter = (month: 11.77, up: 8.37, down: 15.77), summer = (month: 6.0, up: 4.7, down: 21.6)
    let lakes: [Lake] = [
      Lake(name: "broken cloud, a winter noon", month: winter.month, up: winter.up, down: winter.down, at: 12, cloud: 0.45, temp: 7, seen: [0xdfdfe1, 0xe0e1e2, 0xdcdde0, 0xdbdce0, 0xd4d7dd, 0x8f9496, 0x757b85, 0x546d78, 0x9faab7, 0x9aa5b3]),
      Lake(name: "clear, and snow to the water", month: winter.month, up: winter.up, down: winter.down, at: 9.5, cloud: 0.05, temp: -0.98, seen: [0xa29bbe, 0xa49cbe, 0xaba3bf, 0xe6d0c0, 0xedddd1, 0xead8cb, 0xe6cfbf, 0xdcc1af, 0xd2b3a1, 0xbb9580]),
      Lake(name: "broken cloud, a summer morning", month: summer.month, up: summer.up, down: summer.down, at: 9, cloud: 0.45, temp: 18, seen: [0xdfe2e6, 0xdfe2e6, 0xdee1e5, 0xdee1e5, 0xe0e0e1, 0xb8b7ba, 0xa7abae, 0xa4a5ab, 0xa4b5c4, 0xa7b6c3]),
      Lake(name: "clear, a summer noon", month: summer.month, up: summer.up, down: summer.down, at: 13, cloud: 0.05, temp: 18, seen: [0x7ea7d1, 0xd6dce4, 0xa9bfd8, 0xd0cfd0, 0xdadce0, 0xb0b2b3, 0xa1a5a8, 0x96a0a8, 0x96a7b5, 0xa7b4bd]),
      Lake(name: "a whole lid of cloud", month: winter.month, up: winter.up, down: winter.down, at: 12, cloud: 1, temp: 7, seen: [0xa2adc2, 0xa2adc2, 0xa1acc2, 0x9fafc7, 0x9cb0cb, 0x768fb2, 0x647ea2, 0x5c7398, 0x677793, 0x5f6f8b]),
      Lake(name: "rain", month: winter.month, up: winter.up, down: winter.down, at: 13, cloud: 1, rain: 2, see: 10, temp: 7, seen: [0x959fb7, 0x949fb7, 0x939eb6, 0x94a3bd, 0x8fa6c6, 0x809bbf, 0x7893b9, 0x6e88af, 0x627ba3, 0x51688e]),
      Lake(name: "fog", month: winter.month, up: winter.up, down: winter.down, at: 12, cloud: 0.8, see: 0.8, temp: 7, seen: [0xb9c1d1, 0xb9c1d1, 0xb7c0d0, 0xcdd2db, 0xcdd2db, 0xcdd2db, 0xcdd2db, 0xcbd1da, 0xc2c9d4, 0xafb8c5]),
      Lake(name: "mist", month: winter.month, up: winter.up, down: winter.down, at: 12, cloud: 0.5, see: 4, temp: 7, seen: [0xdddee0, 0xdedfe1, 0xd9dbdf, 0xd9dbdf, 0xd0d5dc, 0xccd5dc, 0xcfd7de, 0xc9d2da, 0xb1beca, 0x9eaab8]),
      Lake(name: "as the sun goes down", month: winter.month, up: winter.up, down: winter.down, at: 15.77, cloud: 0.45, temp: 7, seen: [0xedccad, 0xebc8aa, 0xe9c3ad, 0xedccaf, 0xebc8af, 0x89534f, 0x7a4237, 0x6e3d37, 0xcd9277, 0xc48772]),
      Lake(name: "once it has", month: winter.month, up: winter.up, down: winter.down, at: 16.5, cloud: 0.7, temp: 7, seen: [0xa7758a, 0xb9838f, 0xb58090, 0xc38c97, 0xc690a5, 0x362a42, 0x2d2230, 0x281f2d, 0x8e576d, 0x814f67]),
      // (nights with a full moon, each but for the moon’s own face, which has a test to itself)
      Lake(name: "the moon on clear dark water", month: winter.month, up: winter.up, down: winter.down, at: 23.55, cloud: 0.1, temp: -2, seen: [0x4c5f8d, 0x5f739f, 0x5c709d, 0x4c5f8f, 0x455486, 0x212f5e, 0x4e6085, 0x5a6e93, 0x8498b8, 0x7185a7]),
      Lake(name: "the moon through broken cloud", month: 0.5, up: 8.6, down: 16.4, at: 22.95, cloud: 0.34, temp: -3, seen: [0x697ca6, 0x7185ad, 0x61759f, 0x5f719e, 0x546595, 0x232f60, 0x4b5f8d, 0x5d6e8f, 0x869ab9, 0x7388a9]),
      Lake(name: "the moon from the bank", view: .bank, month: 7.26, up: 4.66, down: 20.54, at: 23, cloud: 0.3, temp: 12, seen: [0x7185ad, 0x5f719e, 0x4f6091, 0x171f3e, 0x3f4c64, 0x57698f, 0x576a8d, 0x485a7c, 0x6c81a1, 0x788dac]),
      Lake(name: "from the bank, in a drought", view: .bank, month: summer.month, up: summer.up, down: summer.down, at: 13, cloud: 0.45, temp: 18, seen: [0xdfe3e7, 0xd9dfe5, 0xd7dde4, 0xaaacb2, 0x7c8898, 0x9aadc0, 0x8fa4b8, 0x718ca1, 0x57748c, 0x436079]),
      Lake(name: "from the reeds, in mist", view: .reeds, month: winter.month, up: winter.up, down: winter.down, at: 12, cloud: 0.5, see: 4, temp: -0.98, seen: [0xdddee0, 0xdbdce0, 0xdadbdf, 0xd8dadf, 0xced6dd, 0xcfd7de, 0xbdc8d2, 0xa1a9b4, 0x7f8895, 0x5c6775]),
    ]
    for lake in lakes {
      let shade = SceneSums.shade(lake.scene)
      for (tenth, light) in lake.seen.enumerated() { XCTAssertGreaterThanOrEqual(reads(MindSaidSums.Ink(light), at: (Double(tenth) + 0.5) / 10, under: shade), 4.5, "\(lake.name), \(tenth) tenths down") }
      // (and it’s still a picture: never so dark as to hide it)
      XCTAssertLessThanOrEqual(max(shade.sky, shade.low), 0.65, lake.name)
    }
  }
  /// The large figures can be over the moon’s own face, which is a fifth of the way down from the shore: 3 to 1, as large ones need. It’s still lighter than any of the sky round it.
  func testTheMoonsOwnFaceIsNoBrighterThanTheFiguresCanStand() {
    for (at, cloud) in [(23.5, 0.0), (2, 0.1), (23, 0.34), (21, 0.55)] {
      let scene = Scene(view: .shore, now: Sky(at: at, cloud: cloud, rain: 0, snow: 0, see: 25, wind: 10, temp: 3), month: 11.77, up: 8.37, down: 15.77, moon: 0.5)
      let s = SceneSums.state(scene), l = SceneSums.light(s), shade = SceneSums.shade(scene)
      // (what `sky` in Valley.metal gives a full one, over the glow that’s round it)
      let round: SIMD3<Double> = l.horizon * 0.6 + l.sun * 0.18
      func face(_ much: Double) -> MindSaidSums.Ink {
        let c = SceneSums.tone(round + SIMD3<Double>(0.42, 0.43, 0.42) * much, l.exposure), y = 0.19
        let evening = 0.22 * (0.34 - y) / 0.18, under = MindSaidSums.Ink(c.x, c.y, c.z).to(MindSaidSums.Ink(0.05, 0.055, 0.13), evening)
        return under.to(MindSaidSums.Ink(SceneSums.dusk.x, SceneSums.dusk.y, SceneSums.dusk.z), shade.at(y))
      }
      let white = MindSaidSums.Ink(1, 1, 1)
      XCTAssertLessThan(MindSaidSums.contrast(white, face(1)), 3, "it’s as bright as it is anywhere else, \(at)")
      XCTAssertGreaterThanOrEqual(MindSaidSums.contrast(white, face(SceneSums.quietMoon)), 3, "\(at)")
      XCTAssertGreaterThan(MindSaidSums.contrast(face(SceneSums.quietMoon), face(0)), 1.5, "it can’t be seen for the sky, \(at)")
    }
  }
  /// For a moment, before the lake’s drawn, there’s only the plain sky of its light.
  func testADayIsReadBeforeTheLakeIsThere() {
    let places = [0, 0.3, 0.55, 0.66, 0.72, 1]
    for month in [0.5, 3.5, 6, 9.5] {
      let year = SceneSums.year(month)
      for (cloud, rain, see) in [(0.0, 0.0, 30.0), (0.45, 0, 30), (0.7, 0, 20), (1, 0, 20), (1, 3, 9), (0.8, 0, 0.5), (0.5, 0, 4)] {
        for at in stride(from: 0.0, to: 24, by: 0.5) {
          let scene = Scene(view: .shore, now: Sky(at: at, cloud: cloud, rain: rain, snow: 0, see: see, wind: 10, temp: 8), month: month, up: year.up, down: year.down, moon: 0.5)
          let shade = SceneSums.shade(scene)
          for (y, c) in zip(places, SceneSums.gradient(SceneSums.state(scene))) { XCTAssertGreaterThanOrEqual(reads(MindSaidSums.Ink(c.x, c.y, c.z), at: y, under: shade), 4.5, "month \(month), cloud \(cloud), at \(at), \(y) down") }
        }
      }
    }
  }
  func testTheLakeIsOnlyAsDarkAsTheWordsNeed() throws {
    for name in days { XCTAssertTrue(try paper(name).isOnLake, name) }
    XCTAssertFalse(try paper("near-warn").isOnLake)
    // (the evening hour that page opens at is as it always was, but for a breath)
    let night = try paper("near-day"), day = try XCTUnwrap(night.nearDay)
    XCTAssertLessThanOrEqual(SceneSums.shade(try XCTUnwrap(night.scene), hour: day.lake + day.stops[day.home].at).sky, 0.15)
    for name in ["near-day-none", "near-day-late"] {
      let its = try paper(name)
      XCTAssertGreaterThan(SceneSums.shade(try XCTUnwrap(its.scene), hour: try XCTUnwrap(its.nearDay).lake + 13).sky, 0.5, name)
    }
    // (a night with no moon needs next to none, and one with a full moon only over the water it’s on)
    func dark(_ moon: Double) -> SceneSums.Shade { SceneSums.shade(Scene(view: .shore, now: Sky(at: 23.5, cloud: 0.02, rain: 0, snow: 0, see: 25, wind: 10, temp: 8), month: 11.77, up: 8.37, down: 15.77, moon: moon)) }
    XCTAssertLessThanOrEqual(max(dark(0).sky, dark(0).low), 0.16)
    XCTAssertEqual(dark(0.5).sky, dark(0).sky, accuracy: 0.001)
    XCTAssertGreaterThan(dark(0.5).low, 0.35)
    // (rain’s dark enough already to need less of it)
    func much(_ cloud: Double, _ rain: Double) -> Double { SceneSums.shade(Scene(view: .shore, now: Sky(at: 12, cloud: cloud, rain: rain, snow: 0, see: 20, wind: 10, temp: 8), month: 6, up: 5, down: 21, moon: 0.5)).sky }
    XCTAssertGreaterThan(much(0.45, 0), much(1, 0))
    XCTAssertGreaterThan(much(1, 0), much(1, 3))
  }

  func testAFingerIsSomewhere() {
    let ats = [0.0, 0.25, 0.5, 1]
    XCTAssertEqual(NearSums.near(0.3, ats), 1)
    XCTAssertEqual(NearSums.near(9, ats), 3)
    XCTAssertNil(NearSums.near(0.3, []))
    XCTAssertEqual(NearSums.part(-4, of: 100), 0)
    XCTAssertEqual(NearSums.part(.nan, of: 100), 0)
    XCTAssertEqual(NearSums.part(50, of: 0), 0)
    XCTAssertEqual(NearSums.part(150, of: 100), 1)
  }

  func testWhatIsSaidStaysOnThePhone() {
    for x in stride(from: 0.0, through: 393, by: 13) {
      let left = NearSums.left(184, over: x, in: 393, side: 16)
      XCTAssertGreaterThanOrEqual(left, 16)
      XCTAssertLessThanOrEqual(left + 184, 377)
    }
    // (wider than there’s room for: from its beginning)
    XCTAssertEqual(NearSums.left(500, over: 200, in: 393, side: 16), 16)
  }

  func testWordsAlongTheFootNeverTouch() {
    XCTAssertEqual(NearSums.clear([(0, 40), (0.25, 40), (0.3, 40), (1, 40)], in: 360), [0, 1, 3])
    XCTAssertEqual(NearSums.clear([(0, 40), (0.95, 40), (1, 40)], in: 360), [0, 2])
    XCTAssertEqual(NearSums.clear([(0, 40)], in: 360), [0])
    XCTAssertEqual(NearSums.clear([], in: 360), [])
    XCTAssertEqual(NearSums.clear([(0, 200), (1, 200)], in: 360), [0], "two that can’t both be there are one")
  }

  func testTheSunGoesUpAndDown() throws {
    XCTAssertEqual(NearSums.sun(0).y, 0, accuracy: 0.001)
    XCTAssertEqual(NearSums.sun(0.5).y, 1, accuracy: 0.001)
    XCTAssertEqual(NearSums.sun(1).y, 0, accuracy: 0.001)
    XCTAssertNil(NearSums.done(up: 8, down: 16, now: nil))
    XCTAssertEqual(NearSums.done(up: 8, down: 16, now: 12), 0.5)
    XCTAssertEqual(NearSums.done(up: 8, down: 16, now: 20), 1)
    XCTAssertEqual(NearSums.done(up: 8, down: 16, now: 2), 0)
  }

  func testWhatWaitsForAYesIsAllThere() throws {
    for name in yeses {
      for part in try paper(name).parts {
        guard case .near(.yes(let its)) = part.what else { continue }
        for item in its.items {
          XCTAssertFalse(item.lines.isEmpty, item.id)
          for span in [item.was, item.will].compactMap({ $0 }) { XCTAssertEqual(span.count, 2, item.id) }
        }
        for block in its.day?.blocks ?? [] { XCTAssertLessThan(block.from, block.to, block.id) }
      }
      // (and the yes itself is at the foot)
      var goes = 0
      for part in try paper(name).parts { if case .acts(let all) = part.what { goes += all.acts.filter { $0.kind == .go }.count } }
      XCTAssertEqual(goes, 1, name)
    }
  }
  func testThingsOnTogetherAreOneOverTheOther() {
    let one = NearSums.lanes([(0, 0.2), (0.2, 0.4), (0.5, 0.6)])
    XCTAssertEqual(one.count, 1)
    let two = NearSums.lanes([(0.1, 0.4), (0.3, 0.5), (0.4, 0.6)])
    XCTAssertEqual(two.count, 2)
    XCTAssertEqual(two.of, [0, 1, 0])
    XCTAssertEqual(NearSums.lanes([]).count, 1)
    XCTAssertEqual(NearSums.at(0.45, [(0, 0.2), (0.5, 0.6)]), 1)
    XCTAssertEqual(NearSums.at(0.1, [(0, 0.2), (0.5, 0.6)]), 0)
    XCTAssertNil(NearSums.at(0.1, []))
  }

  func testEveryTimeToLeaveIsThereAlready() throws {
    for name in ways {
      guard case .near(.way(let its))? = try paper(name).parts.first?.what else { return XCTFail(name) }
      XCTAssertTrue(its.starts.indices.contains(its.rest), name)
      for start in its.starts {
        XCTAssertEqual(start.spans.isEmpty, start.stops.isEmpty, start.time)
        if let last = start.spans.last { XCTAssertEqual(last.to, 1, accuracy: 0.002, start.time) }
      }
      XCTAssertEqual(its.press == nil, its.word == nil, name)
      // (the page is told of the one that’s moved to)
      XCTAssertEqual(its.look, "way:at", name)
    }
  }
  func testWhatHasNothingInItIsNeverDrawnAsIfItHad() throws {
    // (no time to leave at: it’s never read, so that nothing looks for one that isn’t there)
    var none = try file("near-way")
    var parts = try XCTUnwrap(none["parts"] as? [[String: Any]])
    parts[0]["starts"] = [[String: Any]]()
    none["parts"] = parts
    XCTAssertThrowsError(try Paper.read(none))
    // (and a day with nothing in it isn’t said to be one)
    var yes = try file("near-yes")
    var its = try XCTUnwrap(yes["parts"] as? [[String: Any]])
    for n in its.indices where its[n]["k"] as? String == "nearYes" {
      var day = try XCTUnwrap(its[n]["day"] as? [String: Any])
      day["blocks"] = [[String: Any]]()
      its[n]["day"] = day
    }
    yes["parts"] = its
    for part in try Paper.read(yes).parts { if case .near(.yes(let one)) = part.what { XCTAssertNil(one.day) } }
  }
  func testHowHighItIsBetweenTwoHeights() {
    XCTAssertEqual(NearSums.rise(0.25, [0, 1, 0]), 0.5, accuracy: 0.001)
    XCTAssertEqual(NearSums.rise(1, [0, 0.4]), 0.4, accuracy: 0.001)
    XCTAssertEqual(NearSums.rise(0.5, []), 0, accuracy: 0.001)
    XCTAssertEqual(NearSums.rise(2, [0.2, 0.6]), 0.6, accuracy: 0.001)
  }

  func testWhatIsPutInADayIsMovedByTheQuarterHour() throws {
    for name in adds {
      var its: NearAddPart?
      for part in try paper(name).parts { if case .near(.add(let one)) = part.what { its = one } }
      XCTAssertEqual(its?.press.from, "type:Starts", name)
    }
    XCTAssertEqual(NearSums.clock(13.25), "13:15")
    XCTAssertEqual(NearSums.clock(25.5), "01:30")
    let moved = NearSums.pulled(13, 14.5, by: 0.9, .all)
    XCTAssertEqual(moved.from, 14, accuracy: 0.001)
    XCTAssertEqual(moved.to, 15.5, accuracy: 0.001)
    XCTAssertEqual(NearSums.pulled(13, 14, by: -20, .all).from, 0, accuracy: 0.001)
    XCTAssertEqual(NearSums.pulled(13, 14, by: 5, .top).from, 13.75, accuracy: 0.001)
    XCTAssertEqual(NearSums.pulled(13, 14, by: -5, .foot).to, 13.25, accuracy: 0.001)
    XCTAssertEqual(NearSums.first(13, 14.5, hours: 7), 10, accuracy: 0.001)
    XCTAssertEqual(NearSums.first(22, 25, hours: 7), 17, accuracy: 0.001)
    XCTAssertEqual(NearSums.first(1, 2, hours: 7), 0, accuracy: 0.001)
  }

  func testWhatIsPulledGoesPastWhatItIsHalfOver() throws {
    XCTAssertEqual(NearSums.lands(0, by: 20, talls: [50, 50, 50]), 0)
    XCTAssertEqual(NearSums.lands(0, by: 30, talls: [50, 50, 50]), 1)
    XCTAssertEqual(NearSums.lands(0, by: 900, talls: [50, 50, 50]), 2)
    XCTAssertEqual(NearSums.lands(2, by: -80, talls: [50, 50, 50]), 0)
    XCTAssertEqual(NearSums.lands(5, by: -80, talls: [50]), 5)
    XCTAssertEqual(NearSums.moved([1, 2, 3], from: 0, to: 2), [2, 3, 1])
    XCTAssertEqual(NearSums.moved([1, 2, 3], from: 2, to: 0), [3, 1, 2])
    for name in orders {
      var count = 0
      for part in try paper(name).parts { if case .near(.order(let its)) = part.what { count += its.items.count } }
      XCTAssertEqual(count, name == "near-order" ? 6 : 12, name)
    }
  }
}
