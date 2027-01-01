import XCTest

/// Holding a figure to see where it’s from: which figures on a page can be held, where each is in its words, and how the day under it is laid out.
final class MindHeldTests: XCTestCase {
  private let line = #""pill":{"field":"say","line":{"words":"Say more about Saturday","about":"Saturday"}}"#
  private func mind(_ json: String, state: String = "made") throws -> MindPart { try JSONDecoder().decode(MindPart.self, from: Data(#"{"state":"\#(state)","blocks":[],\#(json)}"#.utf8)) }
  private func one(_ id: String, _ put: String, _ place: String = "title", rows: String = #"[{"id":"a","time":"7:40","title":"Out","gap":180,"on":true},{"id":"b","time":"10:40","title":"Home"}]"#) -> String {
    #"{"id":"\#(id)","put":"\#(put)","in":"\#(place)","heard":"\#(put). Where it’s from","rows":\#(rows),"line":{"words":"Say more about \#(put)","less":["Say more"],"about":"\#(put)"}}"#
  }
  private func read(_ name: String) throws -> Data { try Data(contentsOf: XCTUnwrap(Bundle(for: MindHeldTests.self).url(forResource: name, withExtension: "json"), name)) }

  // MARK: - What’s read

  func testTheMadeUpOneIsReadWhole() throws {
    let paper = try JSONDecoder().decode(Paper.self, from: read("paper-mind-held")), its = try XCTUnwrap(paper.mind)
    XCTAssertEqual(its.title, "Yes, if you’re out by 7:30")
    XCTAssertEqual(its.holds.map(\.put), ["7:30", "Ada’s email", "11:32"])
    let first = try XCTUnwrap(its.holds.first)
    XCTAssertEqual(first.place, .title)
    XCTAssertEqual(first.rows.compactMap(\.time), ["7:30", "10:30", "11:00", "11:30", "11:32"])
    XCTAssertEqual(first.rows.filter { $0.on == true }.map(\.id), [first.id], "one that’s lit, and it’s the one they’re holding")
    XCTAssertEqual(first.says, "2 minutes to spare")
    XCTAssertEqual(first.open?.href, "/mail/thr_ada")
    XCTAssertEqual(first.line.words, "Say more about 7:30")
    XCTAssertEqual(first.field, "fig:\(first.id)")
  }

  func testAPageWithNoneIsAsItWas() throws {
    let its = try mind(#""title":"Yes, if you’re out by 7:40",\#(line)"#)
    XCTAssertEqual(its.held, [])
    XCTAssertEqual(its.holds, [])
  }

  /// Every made-up bad one that’s about a figure: whatever’s wrong with it goes, and the page is drawn without.
  func testABadOneGoesByItself() throws {
    let bad = try XCTUnwrap(JSONSerialization.jsonObject(with: read("mind-bad")) as? [[String: Any]])
    var seen = 0
    for one in bad {
      guard let part = one["part"] as? [String: Any], let held = part["held"] as? [[String: Any]] else { continue }
      seen += 1
      let its = try JSONDecoder().decode(MindPart.self, from: JSONSerialization.data(withJSONObject: part))
      XCTAssertNotNil(its.title)
      XCTAssertLessThan(its.holds.count, held.count, "\(one["say"] ?? "")")
    }
    XCTAssertGreaterThanOrEqual(seen, 2)
    let its = try mind(#""title":"Out by 7:40, home at 10:40","held":[{"id":"x"},\#(one("a", "7:40", "margin")),\#(one("b", "10:40", rows: "[]")),\#(one("c", "7:40")),\#(one("c", "10:40"))],\#(line)"#)
    XCTAssertEqual(its.holds.map(\.put), ["7:40"], "one that’s not whole, one in no place there is, one from nowhere, and another by the same name")
  }

  func testNothingsHeldWhileItLooksOrWritesOrWithoutTheLine() throws {
    let held = #""title":"Out by 7:40","held":[\#(one("a", "7:40"))]"#
    XCTAssertEqual(try mind("\(held),\(line)").holds.count, 1)
    XCTAssertEqual(try mind("\(held),\(line)", state: "look").holds, [])
    XCTAssertEqual(try mind("\(held),\(line),\"writing\":true").holds, [])
    XCTAssertEqual(try mind(#"\#(held),"pill":{"field":"say"}"#).holds, [], "the page from before has nowhere to say more about it")
  }

  // MARK: - Where it is in the words

  func testEachIsLookedForFromWhereTheLastOneEnded() throws {
    let its = try mind(#""title":"10:40 to 11:40, then 10:40","held":[\#(one("a", "10:40")),\#(one("b", "11:40")),\#(one("c", "10:40"))],\#(line)"#), title = try XCTUnwrap(its.title)
    let spots = HeldFigure.spots(its.holds, in: title, .title)
    XCTAssertEqual(spots.map { title.distance(from: title.startIndex, to: $0.range.lowerBound) }, [0, 9, 21])
    XCTAssertEqual(spots.map { String(title[$0.range]) }, ["10:40", "11:40", "10:40"])
  }

  func testTheTitlesAndTheLineUnderItsAreApart() throws {
    let its = try mind(#""title":"Yes, if you’re out by 7:40","says":"Ada’s email says 11:32.","held":[\#(one("a", "7:40")),\#(one("b", "11:32", "says")),\#(one("c", "11:32"))],\#(line)"#)
    XCTAssertEqual(its.holds.map(\.id), ["a", "b"], "11:32 isn’t in the title")
    XCTAssertEqual(HeldFigure.first(its.holds, .title)?.id, "a")
    XCTAssertEqual(HeldFigure.first(its.holds, .says)?.id, "b")
    XCTAssertNil(HeldFigure.first(Array(its.holds.dropFirst()), .title))
  }

  func testTheFiguresPickedOutOfItsWords() throws {
    let its = try mind(#""title":"Yes, if you’re out by 7:40 at most","held":[\#(one("a", "7:40"))],\#(line)"#), title = try XCTUnwrap(its.title)
    let parts = try XCTUnwrap(HeldFigure.parts(title, its.holds, .title, lit: "a"))
    XCTAssertEqual([parts.before, parts.lit, parts.after], ["Yes, if you’re out by ", "7:40", " at most"])
    XCTAssertNil(HeldFigure.parts(title, its.holds, .title, lit: "b"))
    XCTAssertNil(HeldFigure.parts(title, its.holds, .title, lit: nil))
  }

  // MARK: - How it’s laid out

  func testALongerGapIsTallerAndNoneIsTooTallOrTooShort() {
    let all = [1, 5, 15, 30, 60, 120, 180, 600, 1_440].map { HeldFigure.gap($0) }
    XCTAssertEqual(all, all.sorted())
    XCTAssertEqual(all.first, 14)
    XCTAssertEqual(all.last, 56)
    XCTAssertLessThan(HeldFigure.gap(30), HeldFigure.gap(60))
    XCTAssertLessThan(HeldFigure.gap(60), HeldFigure.gap(170))
    for odd in [nil, 0, -20] { XCTAssertEqual(HeldFigure.gap(odd), 14, "nothing between them that it was told of") }
  }

  func testWhatsHeardOfARow() throws {
    let rows = #"[{"id":"a","time":"7:40","title":"Out","detail":"Long ride is 3 hours","gap":180,"on":true},{"id":"b","title":"Ada’s email"}]"#
    let its = try XCTUnwrap(try mind(#""title":"Out by 7:40","held":[\#(one("a", "7:40", rows: rows))],\#(line)"#).holds.first)
    XCTAssertEqual(its.rows.map { HeldFigure.spoken($0) }, ["7:40. Out. Long ride is 3 hours", "Ada’s email"])
  }

  // MARK: - Which page it’s of

  func testItsOnlyOpenOnThePageItWasHeldOn() throws {
    let held = #""held":[\#(one("a", "7:40"))],\#(line)"#
    let its = try mind(#""asked":"When?","title":"Out by 7:40",\#(held)"#), same = try mind(#""asked":"When?","title":"Out by 7:40","says":"Ada’s in at 11:32.",\#(held)"#), next = try mind(#""asked":"And Friday?","title":"Out by 7:40",\#(held)"#)
    let open = HeldFigure.Open(id: "a", page: HeldFigure.page(its))
    XCTAssertEqual(open.held(on: its)?.id, "a")
    XCTAssertEqual(open.held(on: same)?.id, "a")
    XCTAssertNil(open.held(on: next), "a fact of another page can have the same name")
    XCTAssertNil(open.held(on: nil))
  }

  func testTheAppSaysItCanOnlyWhereItHasTheLine() {
    XCTAssertEqual(HeldFigure.isOn, true)
    XCTAssertTrue(FootLine.isOn, "there’s no saying more about a figure without it")
  }
}
