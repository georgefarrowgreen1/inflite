import XCTest

/// What’s over a ride in Astra: what goes where, and whether it can be read over any sky.
final class RideGlassTests: XCTestCase {
  private let rides = ["ride-glass", "ride-glass-session", "ride-glass-ways", "ride-glass-full", "ride-glass-more", "ride-glass-with", "ride-glass-who", "ride-glass-joining", "ride-glass-lost"]

  private func over(_ name: String) throws -> RideOver {
    let file = try XCTUnwrap(Bundle(for: RideGlassTests.self).url(forResource: "paper-\(name)", withExtension: "json")), all = try XCTUnwrap(JSONSerialization.jsonObject(with: Data(contentsOf: file)) as? [String: Any])
    return try XCTUnwrap(RideOverSums.read(try XCTUnwrap(all["glass"])), name)
  }

  func testWhatsPressedIsAlwaysInItsPlace() throws {
    for name in rides where name != "ride-glass-joining" {
      let over = try over(name), foot = RideFoot(over)
      XCTAssertEqual([foot.left?.id, foot.middle?.id, foot.right?.id], ["lap", "pause", "map"], name)
      XCTAssertEqual(foot.wides, [], name)
      // (each is somewhere, and nowhere twice)
      XCTAssertEqual(foot.more.count + 1, over.more.count, name)
      XCTAssertFalse(foot.more.contains { $0.id == "map" }, name)
    }
  }
  func testTheMapIsShutWhereItWasOpened() throws {
    var over = try over("ride-glass")
    let shut = Act(id: "map", label: "Close the map", glyph: "close"), pause = try XCTUnwrap(over.acts.first { $0.id == "pause" })
    over.acts = [shut, pause]
    over.more.removeAll { $0.id == "map" }
    XCTAssertEqual(RideFoot(over).right, shut)
    XCTAssertEqual(RideFoot(over).middle, pause)
    XCTAssertNil(RideFoot(over).left)
  }
  /// What has no sign that says it is never only a round button.
  func testWordsAreWide() throws {
    XCTAssertEqual(RideFoot(try over("ride-glass-joining")).wides.map(\.id), ["stop", "pause"])
    XCTAssertEqual(RideFoot(try over("ride-glass-look")).wides.map(\.label), ["Pause", "Done"])
    XCTAssertNil(RideFoot(try over("ride-glass-look")).middle)
  }

  func testEachFigureIsOnceAndInItsPlace() throws {
    for name in rides {
      let over = try over(name), all = RideOverFigures(over)
      XCTAssertEqual((all.side + all.cells + [all.slope].compactMap { $0 }).map(\.id).sorted(), over.figs.map(\.id).sorted(), name)
      XCTAssertEqual(all.side.map(\.id), ["time", "far"], name)
      XCTAssertLessThanOrEqual(all.cells.count, 3, name)
    }
    XCTAssertEqual(RideOverFigures(try over("ride-glass")).slope?.value, "4.2%")
    XCTAssertEqual(RideOverFigures(try over("ride-glass")).cells.map(\.id), ["speed", "heart", "cadence"])
  }
  func testATrainerThatsGoneIsntADashOfWatts() throws {
    let lost = try over("ride-glass-lost")
    XCTAssertTrue(RideOverFigures(lost).isLost)
    XCTAssertEqual(lost.main?.said, "No power")
    // (there’s room for how steep it is among the rest)
    XCTAssertEqual(RideOverFigures(lost).cells.map(\.id), ["speed", "heart", "slope"])
    XCTAssertFalse(RideOverFigures(try over("ride-glass")).isLost)
  }

  /// A height every 25 metres from where they are, and nearly flat is drawn as nearly flat.
  func testTheRoadAheadIsItsOwnShape() throws {
    let over = try over("ride-glass"), points = try XCTUnwrap(over.ahead?.points), hills = RideOverSums.hills(points)
    XCTAssertEqual(hills.far, 1000)
    let ridge = try XCTUnwrap(OutRidge(hills))
    XCTAssertEqual(ridge.me.x, 0)
    XCTAssertTrue(ridge.places.contains { $0.steep != .flat })
    let flat = try XCTUnwrap(OutRidge(RideOverSums.hills([10, 11, 10])))
    XCTAssertLessThan(flat.places.map(\.y).max() ?? 1, 0.05)
    XCTAssertNil(OutRidge(RideOverSums.hills([10])))
  }

  /// Glass over snow or noon is as good as white. The large words and the softer ones are read on it all the same, and on anything darker.
  func testItsReadOverAnySky() {
    typealias Ink = MindSaidSums.Ink
    let night = Ink(Int(RideOverSums.night)), white = Ink(1, 1, 1)
    for sky in [white, Ink(0xdfeefa), Ink(0xf2b58a), Ink(0x9dbb95), Ink(0x2b3763), Ink(0, 0, 0)] {
      let under = sky.to(night, RideOverSums.plate), soft = under.to(Ink(0.92, 0.93, 1), 0.76)
      XCTAssertGreaterThanOrEqual(MindSaidSums.contrast(white, under), 4.5, "\(sky)")
      XCTAssertGreaterThanOrEqual(MindSaidSums.contrast(soft, under), 4.5, "\(sky)")
    }
  }
}
