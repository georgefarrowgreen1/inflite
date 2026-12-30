import XCTest

/// A note and a list, laid out from what’s read off the web’s page.
final class NoteTests: XCTestCase {
  private func ticked(_ words: String, on: Bool = false) -> [Part] {
    let row = PaperRow(id: "row:\(words)", title: words, tick: Flag(id: "tick:\(words)", on: on))
    return [Part(id: "list:\(words)", .list(ListPart(rows: [row]))), Part(id: "type:\(words)", .input(InputPart(label: on ? "Done: \(words)" : "Change \(words)", kind: "long", value: words)))]
  }
  private func acts(_ all: [(String, String)]) -> Part { Part(id: "acts:\(all[0].0)", .acts(ActsPart(acts: all.map { Act(id: "press:\($0.0)", label: $0.0, glyph: $0.1) }))) }

  func testAListIsALineEach() {
    let name = Part(id: "type:Name of the list", .input(InputPart(label: "Name of the list", kind: "long", value: "For the boat")))
    let parts = [Part(id: "say:Saved", .say(SayPart(text: "Saved", quiet: true))), acts([("Undo", "undo")]), name, acts([("Move Rope, 1 of 2", "grip")])] + ticked("Rope")
      + [acts([("Take out Rope", "close"), ("Move Tea, 2 of 2", "grip")])] + ticked("Tea") + [acts([("Take out Tea", "close")])]
      + [Part(id: "type:Add something", .input(InputPart(label: "Add something", kind: "long", value: ""))), Part(id: "head:Done, 1", .head(HeadPart(text: "Done, 1")))] + ticked("Oars", on: true)
    let pieces = NoteSums.pieces(parts)
    XCTAssertEqual(pieces.count, 7)
    guard case .tools(let says, let tools) = pieces[0], case .name = pieces[1], case .line(let rope) = pieces[2], case .line(let tea) = pieces[3], case .add = pieces[4], case .part = pieces[5], case .line(let oars) = pieces[6] else { return XCTFail() }
    XCTAssertEqual(says, "Saved")
    XCTAssertEqual(tools.map(\.label), ["Undo"])
    // (each has its own grip, though the page says the next one’s beside it)
    XCTAssertEqual(rope.acts.map(\.label), ["Move Rope, 1 of 2", "Take out Rope"])
    XCTAssertEqual(tea.acts.map(\.label), ["Move Tea, 2 of 2", "Take out Tea"])
    XCTAssertTrue(oars.tick.on)
  }

  func testNothingThatIsntKnownIsLeftOut() {
    let odd = [Part(id: "say:1", .say(SayPart(text: "Sealed")))] + Array(ticked("Rope").prefix(1))
    XCTAssertEqual(NoteSums.pieces(odd), odd.map { .part($0) })
  }

  func testReturnAndWhatsPastedAreTold() {
    XCTAssertEqual(NoteSums.typed("Milk", over: "Mil"), .words("Milk"))
    XCTAssertEqual(NoteSums.typed("Milk\n", over: "Milk"), .enter("Milk"))
    // (put right as it was pressed, and pressed half way along)
    XCTAssertEqual(NoteSums.typed("Milk\n", over: "Mlik"), .enter("Milk"))
    XCTAssertEqual(NoteSums.typed("Mi\nlk", over: "Milk"), .enter("Milk"))
    XCTAssertEqual(NoteSums.typed("\n", over: ""), .enter(""))
    XCTAssertEqual(NoteSums.typed("Milk\r\n Eggs\n\nTea 👍🏽", over: ""), .many("Milk\n Eggs\n\nTea 👍🏽", ["Milk", "Eggs", "Tea 👍🏽"]))
    XCTAssertEqual(NoteSums.typed("\nMilk\n", over: ""), .words("Milk"))
  }

  func testALineIsTheSameOneAsItChanges() {
    var lines = LineKeys()
    lines.next(["Rope", "Tea", "Oars"])
    XCTAssertEqual(lines.keys, [1, 2, 3])
    // (written in, then ticked and gone to the end, then taken out, then one put between)
    lines.next(["Rope", "Teas", "Oars"])
    XCTAssertEqual(lines.keys, [1, 2, 3])
    lines.next(["Teas", "Oars", "Rope"])
    XCTAssertEqual(lines.keys, [2, 3, 1])
    lines.next(["Teas", "Rope"])
    XCTAssertEqual(lines.keys, [2, 1])
    lines.next(["Teas", "", "Rope"])
    XCTAssertEqual(lines.keys, [2, 4, 1])
  }
}
