import XCTest

/// Money’s own pages and its sheets: what the web says of each is read whole, and everything on a picture is where a finger would look for it.
final class PurseTests: XCTestCase {
  private func file(_ name: String) throws -> [String: Any] {
    let at = try XCTUnwrap(Bundle(for: PurseTests.self).url(forResource: "paper-\(name)", withExtension: "json"), name)
    return try XCTUnwrap(try JSONSerialization.jsonObject(with: Data(contentsOf: at)) as? [String: Any], name)
  }
  private func paper(_ name: String) throws -> Paper { try Paper.read(try file(name)) }
  private let pages = ["money-months", "money-months-jan", "money-months-one", "money-months-none", "money-months-long", "money-bills", "money-bills-none", "money-bills-late", "money-bills-long", "money-subs", "money-subs-none", "money-accounts", "money-accounts-none", "money-spent", "money-spent-cost", "money-spent-none", "money-spent-late", "money-sort", "money-sort-none", "money-hidden"]
  private let sheets = ["money-bill", "money-bill-three", "money-bill-late", "money-bill-look", "money-sub", "money-payment", "money-account"]

  func testTheyAreAllDrawn() throws {
    for name in pages + sheets + ["money-round", "money-round-none"] {
      let one = try paper(name)
      XCTAssertFalse(one.hasMore, name)
      XCTAssertEqual(Set(one.parts.map(\.id)).count, one.parts.count, name)
    }
    for name in sheets {
      let one = try paper(name)
      XCTAssertEqual(one.shape, .form, name)
      XCTAssertNotNil(one.purseBill, name)
      // (whatever can be done with it is at its foot, and the one that stands out is one)
      let foot = FootActs(one.parts, sheet: true)
      XCTAssertFalse(foot.acts.isEmpty, name)
      XCTAssertLessThanOrEqual(foot.acts.filter { $0.kind == .go }.count, 1, name)
    }
    for path in ["/money/bills", "/money/subscriptions", "/money/payments", "/money/accounts", "/money/spent", "/money/spent/eating-out"] {
      XCTAssertTrue(NativePaths.isMade(path), path)
      XCTAssertTrue(LateSums.isBeside(path), path)
    }
  }

  func testEveryPageOfMoneyBeginsWithItsOneLargeFigure() throws {
    for name in ["deep-held", "deep-income", "deep-income-paid", "deep-income-tax", "deep-ahead", "deep-ahead-goal", "deep-isa", "money-bills", "money-accounts", "money-spent"] {
      let one = try paper(name), tops = one.parts.filter { if case .purse(.top) = $0.what { true } else { false } }
      XCTAssertEqual(tops.map(\.id), ["top"], name)
      // (which of three it is goes over it, where there are three)
      XCTAssertEqual(one.parts.first { if case .choose = $0.what { false } else { true } }?.id, "top", name)
    }
  }

  func testAMonthIsWhereAFingerWouldLookForIt() throws {
    for name in ["money-months", "money-months-long", "money-months-one"] {
      let one = try XCTUnwrap(try paper(name).parts.compactMap { part -> PurseMonthsPart? in if case .purse(.months(let its)) = part.what { return its } else { return nil } }.first, name)
      for wide in [343.0, 408.0] {
        for n in one.stops.indices {
          let pair = PurseSpots.pair(n, of: one.stops.count, in: one.stops[n].in, out: one.stops[n].out, wide: wide, tall: 180)
          XCTAssertEqual(PlanSums.under(pair.x, wide: wide, count: one.stops.count), n, name)
          XCTAssertGreaterThan(pair.wide, pair.slim)
          XCTAssertLessThanOrEqual(max(pair.inTall, pair.outTall), 180)
        }
      }
      XCTAssertEqual(one.stops[one.home].id, one.rest)
      for row in one.rows ?? [] { XCTAssertNotNil(one.index(row.stop), row.title) }
    }
    XCTAssertEqual(PurseSpots.pair(0, of: 6, in: 0, out: 0.0001, wide: 343, tall: 180).outTall, 5)
    XCTAssertEqual(PurseSpots.pair(0, of: 6, in: 0, out: 0, wide: 343, tall: 180).outTall, 0)
  }

  func testTheLineBetweenTwoHoldsAtEven() throws {
    let split = try XCTUnwrap(try paper("money-bill").purseBill?.split), hand = try XCTUnwrap(split.hand), even = try XCTUnwrap(hand.stops.firstIndex { $0.even == true })
    XCTAssertEqual(PurseSpots.nearest(0.5, hand.stops), even)
    XCTAssertEqual(PurseSpots.nearest(0.524, hand.stops), even)
    XCTAssertEqual(PurseSpots.nearest(-3, hand.stops), 0)
    XCTAssertEqual(PurseSpots.nearest(3, hand.stops), hand.stops.count - 1)
    XCTAssertNil(PurseSpots.nearest(.nan, hand.stops))
    for n in hand.stops.indices where abs(hand.stops[n].part - 0.5) >= 0.03 { XCTAssertEqual(PurseSpots.nearest(hand.stops[n].part, hand.stops), n) }
    XCTAssertEqual(PurseSpots.line(0, wide: 343), 22)
    XCTAssertEqual(PurseSpots.line(1, wide: 343), 321)
    let widths = PurseSpots.widths([0.98, 0.01, 0.01], wide: 300, gap: 4)
    XCTAssertEqual(widths.reduce(0, +), 292, accuracy: 0.01)
    XCTAssertTrue(widths.allSatisfy { $0 >= 7.9 })
  }

  func testABrokenOneIsntDrawnWrong() throws {
    var one = try file("money-bill")
    var parts = try XCTUnwrap(one["parts"] as? [[String: Any]]), split = try XCTUnwrap(parts[0]["split"] as? [String: Any])
    split["people"] = []
    parts[0]["split"] = split
    one["parts"] = parts
    XCTAssertNil(try? Paper.read(one).purseBill?.split)
  }
}
