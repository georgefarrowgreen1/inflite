import XCTest

/// The rebuilt pages’ parts: what the web says of each is read whole, and everything on a picture is where a finger would look for it.
final class DeepTests: XCTestCase {
  private func file(_ name: String) throws -> [String: Any] {
    let at = try XCTUnwrap(Bundle(for: DeepTests.self).url(forResource: "paper-\(name)", withExtension: "json"), name)
    return try XCTUnwrap(try JSONSerialization.jsonObject(with: Data(contentsOf: at)) as? [String: Any], name)
  }
  private func paper(_ name: String) throws -> Paper { try Paper.read(try file(name)) }
  private func charts(_ paper: Paper) -> [DeepPart] {
    paper.parts.compactMap { part in
      if case .deep(.chart(let its)) = part.what { return its }
      if case .deep(.ask(let ask)) = part.what, case .hills(let its) = ask.answer { return its }
      return nil
    }
  }
  private let kit = ["kit-curve", "kit-twin", "kit-ribbon", "kit-usual", "kit-steps", "kit-blocks", "kit-dots", "kit-hills", "kit-bests"]
  private let asks = ["one-days", "one-wheel", "one-choice", "one-date", "one-find", "one-hills", "one-words", "one-making"]
  private let trainings = ["deep-training", "deep-training-none", "deep-training-first", "deep-training-late", "deep-training-long"]

  func testTheyAreAllDrawn() throws {
    for name in kit + trainings {
      let one = try paper(name)
      XCTAssertFalse(one.hasMore, name)
      // (one that couldn’t be had is only words and a way to try again)
      XCTAssertEqual(one.isDeep, name != "deep-training-late", name)
      XCTAssertEqual(Set(one.parts.map(\.id)).count, one.parts.count, name)
    }
    for name in asks { XCTAssertNotNil(try paper(name).ask, name) }
    for name in ["rows-folder", "rows-none", "rows-chosen"] { XCTAssertNotNil(try paper(name).long, name) }
    XCTAssertTrue(NativePaths.isMade("/fitness/progress/training"))
    XCTAssertEqual(NativePaths.says, 14)
  }

  func testEachSheetHasItsShape() throws {
    for shape in SheetShape.allCases { XCTAssertEqual(try paper("sheet-\(shape.rawValue)").shape, shape) }
    // (one that’s not known is laid out as it was, and not lost)
    var later = try file("sheet-q")
    later["shape"] = "z"
    let its = try Paper.read(later)
    XCTAssertNil(its.shape)
    XCTAssertEqual(its.title, "Delete this draft?")
  }

  func testAPictureWhoseListsDoNotGoTogetherIsNotDrawn() throws {
    var all = try file("kit-curve"), parts = try XCTUnwrap(all["parts"] as? [[String: Any]])
    var stops = try XCTUnwrap(parts[0]["stops"] as? [[String: Any]])
    stops[2]["values"] = [0.5]
    parts[0]["stops"] = stops
    all["parts"] = parts
    // (the page goes on without it)
    let its = try Paper.read(all)
    XCTAssertTrue(its.hasMore)
    XCTAssertTrue(charts(its).isEmpty)
    XCTAssertGreaterThan(its.parts.count, 1)
  }

  func testAFingerFindsWhatItIsOn() throws {
    for name in kit + trainings + ["one-hills"] {
      for part in charts(try paper(name)) {
        for wide in [375.0, 440, 640] {
          let room = LensRoom(part, wide: wide, tall: 300)
          for i in part.stops.indices {
            XCTAssertEqual(room.stop(room.home(i)), i, "\(name), \(i) at \(wide)")
            let lens = room.x(place: room.home(i))
            if part.mark != .blocks { XCTAssertTrue(lens - room.lensWide / 2 >= 0 && lens + room.lensWide / 2 <= wide, "\(name), \(i) at \(wide): \(lens)") }
          }
          // (a scatter’s are in the order of their weeks, and not of where they are)
          if part.mark == .dots { continue }
          XCTAssertEqual(room.stop(room.place(finger: -40)), 0, name)
          XCTAssertEqual(room.stop(room.place(finger: wide + 40)), max(0, part.stops.count - 1), name)
        }
      }
    }
  }

  func testBarsStandAsideAndStayInOrder() throws {
    let part = try XCTUnwrap(charts(try paper("deep-training")).first)
    for count in [1, 2, 5, 12, 26] {
      var its = part
      its.stops = Array(part.stops.prefix(count))
      for (i, _) in its.stops.enumerated() { its.stops[i].at = count > 1 ? Double(i) / Double(count - 1) : 0 }
      for wide in [375.0, 390, 440] {
        let room = LensRoom(its, wide: wide, tall: 300)
        for place in stride(from: 0, through: Double(count - 1), by: 0.25) {
          let all = (0..<count).map { room.x(bar: $0, place: place) }
          for (a, b) in zip(all, all.dropFirst()) { XCTAssertGreaterThan(b - a, room.bar, "\(count) at \(place)") }
          XCTAssertEqual(room.place(finger: room.x(place: place)), place, accuracy: 0.01)
          XCTAssertGreaterThanOrEqual(all.first ?? 99, 15.9)
          XCTAssertLessThanOrEqual(all.last ?? 0, wide - 15.9)
        }
      }
    }
  }

  func testNothingIsDrawnOffItsPicture() throws {
    for name in kit + trainings {
      for part in charts(try paper(name)) {
        let room = LensRoom(part, wide: 390, tall: part.tall ?? 300)
        for stop in part.stops {
          for piece in room.pieces(stop.values) where part.mark == .bars {
            XCTAssertGreaterThanOrEqual(piece.y, room.top - 0.01, name)
            XCTAssertLessThanOrEqual(piece.y + piece.tall, room.foot + 0.01, name)
          }
        }
        // (a figure over it never meets what’s under it)
        if part.inside == true, let most = part.stops.filter({ LensSums.isLeft(part) ? $0.at <= 0.42 : $0.at >= 0.58 }).flatMap({ $0.values.compactMap { $0 } }).max() { XCTAssertGreaterThanOrEqual(room.y(most), LensSums.figure - 0.5, name) }
      }
    }
  }

  func testNothingAtAllStillHasItsPlace() {
    let its = LensRoom(DeepPart(mark: .bars, name: "", inks: [0.3, 0.6], stops: [], rest: "", axis: [], figs: [], title: "", scale: .init(low: 0, high: 1, unit: "hours")), wide: 390, tall: 300)
    XCTAssertEqual(its.pieces([0, nil]).map(\.part), [-1])
    XCTAssertEqual(its.pieces([0.5, 0.25]).count, 2)
  }

  func testWordsThatWouldTouchAreLeftOut() {
    XCTAssertEqual(LensSums.kept([(20, 40), (200, 60), (230, 50), (400, 60)], lens: (410, 50), within: 440), [0, 1])
    XCTAssertEqual(LensSums.kept([(20, 40), (200, 60)], lens: nil, within: 440), [0, 1])
    XCTAssertEqual(LensSums.kept([(20, 40)], lens: (30, 50), within: 440), [])
  }

  func testADayIsPulledUpAndLetGoOf() {
    XCTAssertEqual(LensSums.steps(up: 4, tall: 320, most: 16), 0)
    XCTAssertEqual(LensSums.steps(up: 11, tall: 320, most: 16), 1)
    XCTAssertEqual(LensSums.steps(up: 200, tall: 320, most: 16), 10)
    XCTAssertEqual(LensSums.steps(up: 900, tall: 320, most: 16), 16)
    XCTAssertEqual(LensSums.steps(up: -50, tall: 320, most: 16), 0)
    XCTAssertEqual(LensSums.week(["mon", "tue"], [3, 0]), "mon:3,tue:0")
  }

  func testMoreIsAskedForNearTheEnd() throws {
    let its = try XCTUnwrap(try paper("rows-chosen").long?.its), all = its.groups.flatMap(\.rows)
    XCTAssertEqual(its.near, all[all.count - 10].id)
    let few = try XCTUnwrap(try paper("rows-folder").long?.its)
    XCTAssertEqual(few.near, few.groups.first?.rows.first?.id)
    XCTAssertNil(try XCTUnwrap(try paper("rows-none").long?.its).near)
  }
}
