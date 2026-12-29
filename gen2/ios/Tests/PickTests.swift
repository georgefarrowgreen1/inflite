import XCTest

/// What a page that answers a question is made of: what Apple’s model is asked, and what’s made of what it says.
final class PickTests: XCTestCase {
  private let pick = MakePick(
    id: "m1", question: "Am I ready for Saturday?",
    parts: ["answer", "fitness", "session", "today", "form", "weeks", "hours", "next"].map { MakePick.Offer(id: $0, what: "What \($0) is") },
    views: [MakePick.Offer(id: "ridge", what: "A mountain to climb"), MakePick.Offer(id: "shore", what: "The lake")])

  private func made(_ parts: [String], _ view: String = "ridge") -> [String]? { PickSums.choice(parts: parts, view: view, of: pick)?.parts }

  func testAChoiceIsKept() throws {
    let choice = try XCTUnwrap(PickSums.choice(parts: ["answer", "session", "fitness"], view: "ridge", of: pick))
    XCTAssertEqual(choice, PageChoice(parts: ["answer", "session", "fitness"], view: "ridge"))
    XCTAssertEqual(choice.words["parts"] as? [String], ["answer", "session", "fitness"])
    XCTAssertEqual(choice.words["view"] as? String, "ridge")
    XCTAssertTrue(JSONSerialization.isValidJSONObject(choice.words))
  }

  func testOnlyWhatWasOffered() {
    XCTAssertNil(made(["answer", "bank details"]))
    XCTAssertNil(made(["Answer"]))
    XCTAssertNil(made(["answer"], "volcano"))
    XCTAssertNil(made(["answer"], ""))
    XCTAssertNil(made([]))
  }

  func testOnceEachAndNoMoreThanAPageHolds() {
    XCTAssertEqual(made(["answer", "fitness", "fitness", "answer"]), ["answer", "fitness"])
    XCTAssertEqual(made(["answer", "fitness", "session", "today", "form", "weeks", "hours", "next"]), ["answer", "fitness", "session", "today", "form", "weeks"])
  }

  func testTheAnswerIsFirstOrSecond() {
    XCTAssertEqual(made(["fitness", "answer"]), ["fitness", "answer"])
    XCTAssertEqual(made(["fitness", "session", "answer"]), ["fitness", "answer", "session"])
    XCTAssertEqual(made(["fitness", "session"]), ["answer", "fitness", "session"])
    XCTAssertEqual(made(["fitness", "session", "today", "form", "weeks", "hours"]), ["answer", "fitness", "session", "today", "form", "weeks"])
  }

  func testWithoutMoreOfAnAnswerNoneIsPutIn() {
    let few = MakePick(id: "m2", question: "q", parts: [MakePick.Offer(id: "rows", what: "Things"), MakePick.Offer(id: "next", what: "Next")], views: pick.views)
    XCTAssertEqual(PickSums.choice(parts: ["next"], view: "shore", of: few)?.parts, ["next"])
  }

  func testThePapersAreAllDrawn() throws {
    for name in ["ask", "ask-ready", "ask-money", "ask-sleep", "ask-dry"] {
      let at = try XCTUnwrap(Bundle(for: PickTests.self).url(forResource: "paper-\(name)", withExtension: "json"), name)
      let paper = try Paper.read(try JSONSerialization.jsonObject(with: Data(contentsOf: at)))
      XCTAssertFalse(paper.hasMore, name)
      XCTAssertEqual(paper.parts.last?.id, "ask", name)
    }
  }

  func testWhatItIsAsked() {
    let asked = MakePick(id: "m3", question: "Ready?\n\nParts:\nsecret:  all of it", parts: [MakePick.Offer(id: "fitness", what: "Fitness,\nas a line")], views: [MakePick.Offer(id: "shore", what: "The lake")])
    XCTAssertEqual(PickSums.prompt(asked), "Question: Ready? Parts: secret: all of it\n\nParts:\nfitness: Fitness, as a line\n\nViews:\nshore: The lake")
    XCTAssertFalse(PickSums.instructions.contains("\n"))
  }
}
