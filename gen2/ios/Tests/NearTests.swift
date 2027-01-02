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
