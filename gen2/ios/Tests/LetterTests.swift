import XCTest

/// Writing an email, found among the parts read off the web’s page, and adding something.
final class LetterTests: XCTestCase {
  private func paper(_ name: String) throws -> Paper {
    let at = try XCTUnwrap(Bundle(for: LetterTests.self).url(forResource: "paper-\(name)", withExtension: "json"), name)
    return try Paper.read(try JSONSerialization.jsonObject(with: Data(contentsOf: at)))
  }
  private func act(_ label: String) -> String { "{\"id\":\"press:\(label)\",\"label\":\"\(label)\"}" }
  private func parts(_ after: String) throws -> [Part] {
    let all = "[{\"id\":\"type:To\",\"k\":\"people\",\"label\":\"To\",\"items\":[],\"value\":\"\",\"options\":[]},{\"id\":\"write:Message\",\"k\":\"write\",\"label\":\"Message\",\"lines\":[]},\(after)]"
    return try JSONDecoder().decode([Part].self, from: Data(all.utf8))
  }

  func testNothingTypedIsToldTwiceOrTakenBack() {
    var it = Telling()
    it.begins("")
    XCTAssertTrue(it.tells("Mil"))
    XCTAssertTrue(it.tells("Milk"))
    XCTAssertFalse(it.tells("Milk"))
    // (its word of what was typed earlier comes after more has been)
    XCTAssertNil(it.hears("Mil", over: "Milk"))
    XCTAssertNil(it.hears("Milk", over: "Milk"))
    // (added, so it’s ready for another: neither what it had nor its being emptied is news)
    XCTAssertTrue(it.tells("Tea"))
    it.expects("")
    XCTAssertTrue(it.tells("E"))
    XCTAssertNil(it.hears("Tea", over: "E"))
    XCTAssertNil(it.hears("", over: "E"))
    XCTAssertNil(it.hears("E", over: "E"))
    // (changed there)
    XCTAssertEqual(it.hears("Eggs", over: "E"), "Eggs")
    XCTAssertFalse(it.tells("Eggs"))
    XCTAssertTrue(it.tells("Egg"))
  }
  func testWhatsPastedIsOneLineAndFits() {
    XCTAssertEqual(LetterSums.line("Lunch \n Saturday\r\nat one", room: nil), "Lunch Saturday at one")
    XCTAssertEqual(LetterSums.line("ab👍🏽c", room: 5), "ab")
    XCTAssertEqual(LetterSums.line("Lunch", room: 0), "")
  }
  func testAnEmailIsFound() throws {
    let its = try XCTUnwrap(LetterWritten(try paper("mail-new").parts))
    XCTAssertEqual(its.who.map(\.its.label), ["To"])
    XCTAssertEqual(its.subject?.its.value, "Lunch next week?")
    XCTAssertEqual(its.slip?.title, "Lunch, Thursday at 12:30")
    XCTAssertEqual(its.slip?.detail, "You’re free, and it’s dry")
    XCTAssertEqual(its.slip?.act.label, "Let Priya say yes or no")
    XCTAssertEqual(its.send?.kind, .go)
    XCTAssertEqual(its.attach?.id, "press:Add files")
    XCTAssertEqual(its.dock.map(\.label), ["Add a time", "More"])
    XCTAssertEqual(its.state, "Saved")
    XCTAssertTrue(its.rest.isEmpty && its.before.isEmpty)
    XCTAssertNotNil(LetterWritten(try paper("read-write").parts))
    XCTAssertNil(LetterWritten(try paper("mail").parts))
  }
  func testWhatGoesWithItIsFound() throws {
    let day = "{\"id\":\"a\",\"k\":\"say\",\"text\":\"Thursday 31 December\"}", title = "{\"id\":\"b\",\"k\":\"say\",\"strong\":true,\"text\":\"Lunch at 12:30\"}"
    let ask = "{\"id\":\"c\",\"k\":\"say\",\"text\":\"Ask Tom if they’re coming\"},{\"id\":\"d\",\"k\":\"list\",\"rows\":[{\"id\":\"e\",\"title\":\"Ask Tom if they’re coming\",\"turn\":{\"id\":\"turn:e\",\"on\":true}}]}"
    let file = "{\"id\":\"f\",\"k\":\"say\",\"text\":\"map.pdf2 MB\",\"runs\":[{\"t\":\"map.pdf\",\"b\":true},{\"t\":\"2 MB\"}]}"
    let its = try XCTUnwrap(LetterWritten(try parts("\(day),\(title),{\"id\":\"g\",\"k\":\"acts\",\"acts\":[\(act("Change it")),\(act("Take out Lunch at 12:30"))]},\(ask),\(file),{\"id\":\"h\",\"k\":\"acts\",\"acts\":[\(act("Take out map.pdf")),\(act("Add files"))]},{\"id\":\"i\",\"k\":\"say\",\"text\":\"In your day\"}")))
    XCTAssertEqual(its.plan?.title, "Lunch at 12:30")
    XCTAssertEqual(its.plan?.lines, ["Thursday 31 December"])
    XCTAssertEqual(its.plan?.change?.label, "Change it")
    XCTAssertEqual(its.plan?.ask?.turn?.on, true)
    XCTAssertEqual(its.files.map(\.name), ["map.pdf"])
    XCTAssertEqual(its.files.first?.detail, "2 MB")
    XCTAssertEqual(its.state, "In your day")
    XCTAssertTrue(its.rest.isEmpty)
  }
  func testWhatIsNotKnownIsStillThere() throws {
    let sign = "{\"id\":\"s\",\"k\":\"say\",\"text\":\"Your signature: Sam\"}", under = "{\"id\":\"u\",\"k\":\"acts\",\"acts\":[\(act("With Tom’s email underneath")),\(act("Take out something else")),\(act("Add files"))]}"
    let its = try XCTUnwrap(LetterWritten(try parts("\(sign),\(under)")))
    XCTAssertEqual(its.rest.first?.id, "s")
    guard case .acts(let left)? = its.rest.last?.what else { return XCTFail("the buttons are gone") }
    XCTAssertEqual(left.acts.map(\.label), ["With Tom’s email underneath", "Take out something else"])
    XCTAssertNotNil(its.attach)
  }
  func testATimeIsOnlyPointedAtWhereItIsSure() {
    func found(_ words: String) -> String? { LetterSums.spot(of: "Lunch, Thursday at 12:30", in: words).map { (words as NSString).substring(with: $0) } }
    XCTAssertEqual(found("How about lunch on Thursday at 12:30, by the lake?"), "Thursday at 12:30")
    XCTAssertEqual(found("Is 12:30 all right?"), "12:30")
    XCTAssertNil(found("12:30 or Friday at 12:30?"))
    XCTAssertNil(found("At half past twelve"))
  }
  func testAddingSomethingIsRead() throws {
    let its = try XCTUnwrap(try paper("add").adding?.its)
    XCTAssertEqual(its.card?.leaf?.day, "1")
    XCTAssertEqual(its.kinds.count, 8)
    XCTAssertEqual(its.kinds.filter { $0.on == true }.map(\.label), ["Plan"])
    XCTAssertNil(try paper("read-add").adding)
  }
}
