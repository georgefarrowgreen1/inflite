import XCTest

/// Signing in, and the pages that are open to anybody: what’s taken with nobody signed in, and what’s typed there.
final class WayTests: XCTestCase {
  private func made() throws -> [(name: String, paper: Paper)] {
    let all: [URL] = Bundle(for: WayTests.self).urls(forResourcesWithExtension: "json", subdirectory: nil) ?? []
    let ways = all.filter { $0.lastPathComponent.hasPrefix("paper-way-") }
    return try ways.map { ($0.deletingPathExtension().lastPathComponent, try Paper.read(try JSONSerialization.jsonObject(with: Data(contentsOf: $0)))) }
  }
  private func paper(_ parts: [[String: Any]], at: String = "/signin", _ more: [String: Any] = [:]) throws -> Paper {
    try Paper.read(["at": at, "title": "A step", "look": "full", "parts": parts].merging(more) { $1 })
  }
  private func input(_ more: (inout InputPart) -> Void) -> InputPart {
    var its = InputPart(label: "A field", kind: "text", value: "")
    more(&its)
    return its
  }

  func testEveryMadeUpOneIsTaken() throws {
    let all = try made()
    XCTAssertGreaterThan(all.count, 25)
    for its in all {
      XCTAssertNotNil(its.paper.way, its.name)
      XCTAssertFalse(its.paper.hasMore, its.name)
      XCTAssertEqual(WayRule.allows(its.paper), its.paper.at == NativePaths.wayIn, "\(its.name): only at the one address")
    }
  }
  func testOnlyWhatSigningInIsMadeOfIsTakenWithNobodyIn() throws {
    let way: [String: Any] = ["id": "way", "k": "way", "is": "step", "step": "A step"]
    XCTAssertTrue(WayRule.allows(try paper([way, ["id": "a", "k": "say", "text": "Hello"]])))
    XCTAssertTrue(WayRule.allows(try paper([["id": "acts", "k": "acts", "acts": [["id": "in", "label": "Sign in", "href": "/recover"]]]], ["hello": ["Hello"]])), "the first page of it")
    XCTAssertFalse(WayRule.allows(try paper([way], at: "/privacy")), "somewhere else")
    XCTAssertFalse(WayRule.allows(try paper([way, ["id": "m", "k": "map", "line": "", "says": "A map"]])))
    XCTAssertFalse(WayRule.allows(try paper([way, ["id": "l", "k": "list", "rows": [["id": "r", "title": "Jo Reyes", "pic": "p"]]]])), "a picture")
    XCTAssertFalse(WayRule.allows(try paper([way, ["id": "l", "k": "list", "rows": [["id": "r", "title": "Jo Reyes", "href": "/people/p"]]]])), "somewhere to go")
    XCTAssertThrowsError(try paper([way, ["id": "n", "k": "unheard-of"]]), "there’s nowhere there to ask for the rest")
  }
  func testAPageOfTheirsHasItsButtonsAtItsFoot() throws {
    let its = try paper(
      [["id": "way", "k": "way", "is": "words", "step": "Privacy", "back": ["id": "b", "label": "Back"], "foot": [["id": "day", "label": "Go to your day"]], "links": [["id": "l", "label": "Get in touch"]]], ["id": "a", "k": "say", "text": "Words"]], at: "/privacy"
    ).wayInside
    XCTAssertNil(its.way)
    XCTAssertEqual(its.parts.map(\.id), ["a", "foot"])
    guard case .acts(let foot)? = its.parts.last?.what else { return XCTFail("nothing at its foot") }
    XCTAssertEqual(foot.acts.map(\.label), ["Go to your day", "Get in touch"])
  }

  func testACodeIsWholeOrIsntRead() throws {
    let line = String(repeating: "10", count: 10) + "1", rows = [String](repeating: line, count: 21)
    XCTAssertTrue(WayCode.isWhole(rows))
    XCTAssertFalse(WayCode.isWhole(Array(rows.dropLast())))
    XCTAssertFalse(WayCode.isWhole(rows.dropLast() + [line + "1"]))
    XCTAssertFalse(WayCode.isWhole(rows.dropLast() + [String(line.dropLast()) + "x"]))
    XCTAssertThrowsError(try paper([["id": "qr", "k": "scan", "rows": ["101"], "says": "A code"]]))
    let runs = WayCode(rows: ["1101", "0011", "0000", "1111"], says: "").runs
    XCTAssertEqual(runs.map { [$0.x, $0.y, $0.long] }, [[0, 0, 2], [3, 0, 1], [2, 1, 2], [0, 3, 4]])
  }

  func testWhatSortOfFieldItIs() {
    XCTAssertEqual(WayTyping.look(input { $0.kind = "long"; $0.plain = true }), .key)
    XCTAssertEqual(WayTyping.look(input { $0.keys = "numeric" }), .digits)
    XCTAssertEqual(WayTyping.look(input { $0.kind = "password" }), .password)
    XCTAssertEqual(WayTyping.look(input { $0.kind = "long" }), .long)
    XCTAssertEqual(WayTyping.look(input { $0.kind = "email" }), .line)
    XCTAssertTrue(WayTyping.isAddress(input { $0.kind = "url" }), "an invitation’s link, which begins with a small letter")
    XCTAssertFalse(WayTyping.isAddress(input { $0.fill = "name" }))
  }
  func testWhatsTypedStaysAsItsTyped() {
    let typed = input { $0.typed = true }, empty = input { _ in }, its = input { $0.value = "Ben" }
    XCTAssertNil(WayTyping.takes(typed, over: "K7QP", since: 60), "the page says only that something is")
    XCTAssertEqual(WayTyping.takes(empty, over: "K7QP", since: 5), "", "it’s been cleared there")
    XCTAssertNil(WayTyping.takes(empty, over: "K", since: 0.1), "said before that letter was typed")
    XCTAssertEqual(WayTyping.takes(empty, over: "K", since: WayTyping.settles + 0.1), "", "and looked at again after that")
    XCTAssertEqual(WayTyping.takes(its, over: "", since: 60), "Ben")
    XCTAssertNil(WayTyping.takes(its, over: "Ben", since: 60))
  }
  func testReturnAndWhatsPasted() {
    let key = input { $0.kind = "long"; $0.plain = true }, six = input { $0.keys = "numeric" }, long = input { $0.kind = "long" }, short = input { $0.most = 3 }
    XCTAssertEqual(WayTyping.put("AB-CD\n", key).words, "AB-CD")
    XCTAssertTrue(WayTyping.put("AB-CD\n", key).enters)
    XCTAssertEqual(WayTyping.put("AB-CD\nEF-GH\n", key).words, "AB-CD EF-GH")
    XCTAssertFalse(WayTyping.put("AB-CD\nEF-GH\n", key).enters, "pasted, on two lines")
    XCTAssertEqual(WayTyping.put("Your code: 482 915.", six).words, "482915")
    XCTAssertEqual(WayTyping.put("One\nTwo\n", long).words, "One\nTwo\n")
    XCTAssertFalse(WayTyping.put("One\n", long).enters)
    XCTAssertEqual(WayTyping.put("abcd", short).words, "abc")
  }
  func testAKeyIsReadOutALetterAtATime() {
    XCTAssertEqual(WayTyping.spelled("AB2-CD"), "A B 2, C D")
    XCTAssertEqual(WayTyping.spelled("482 915"), "4 8 2, 9 1 5")
  }
}
