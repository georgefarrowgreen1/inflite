import XCTest

/// A message that’s held: its reactions, what can be done with it, and where the six, the message and what’s under it go.
final class TalkHoldTests: XCTestCase {
  private typealias Mark = TalkPart.Mark
  private let six = [TalkPart.Six(r: "❤️", name: "Love"), TalkPart.Six(r: "👍", name: "Yes")]

  private func talk(_ name: String) throws -> TalkPart {
    let at = try XCTUnwrap(Bundle(for: TalkHoldTests.self).url(forResource: "paper-\(name)", withExtension: "json"), name)
    let paper = try Paper.read(try JSONSerialization.jsonObject(with: Data(contentsOf: at)))
    return try XCTUnwrap(paper.parts.compactMap { if case .talk(let t) = $0.what { t } else { nil } }.first, name)
  }

  // MARK: Its reactions

  func testWhatsOnItsCorner() {
    XCTAssertEqual(TalkHold.look(nil), .none)
    XCTAssertEqual(TalkHold.look([]), .none)
    XCTAssertEqual(TalkHold.look([Mark(r: "❤️", n: 1, mine: true)]), .mine("❤️"))
    XCTAssertEqual(TalkHold.look([Mark(r: "❤️", n: 1)]), .several([Mark(r: "❤️", n: 1)], total: nil), "theirs isn’t the disc")
    XCTAssertEqual(TalkHold.look([Mark(r: "👍", n: 2, mine: true)]), .several([Mark(r: "👍", n: 2, mine: true)], total: 2))
    let four = [Mark(r: "👍", n: 2), Mark(r: "😂", n: 1), Mark(r: "😮", n: 1), Mark(r: "🙏", n: 1, mine: true)]
    XCTAssertEqual(TalkHold.look(four), .several(Array(four.prefix(3)), total: 5))
    XCTAssertEqual(TalkHold.look(Array(four[1...2])), .several(Array(four[1...2]), total: nil))
  }

  func testTheSameOneAgainTakesItOff() {
    XCTAssertEqual(TalkHold.value("👍", given: nil), "👍")
    XCTAssertEqual(TalkHold.value("👍", given: "😂"), "👍")
    XCTAssertEqual(TalkHold.value("👍", given: "👍"), "")
    XCTAssertEqual(TalkHold.value("❤", given: "❤️"), "", "it’s written in two ways")
  }

  func testHowTheyllBe() {
    let was = [Mark(r: "👍", n: 2, mine: true, says: "Yes from you and Sam"), Mark(r: "😂", n: 1, says: "Funny from Ada")]
    XCTAssertEqual(TalkHold.now(was, pressed: nil), was)
    XCTAssertEqual(TalkHold.now(was, pressed: "👍"), was, "it’s theirs already")
    XCTAssertEqual(TalkHold.now(was, pressed: ""), [Mark(r: "👍", n: 1), was[1]])
    XCTAssertEqual(TalkHold.now(was, pressed: "😂"), [Mark(r: "👍", n: 1), Mark(r: "😂", n: 2, mine: true)])
    XCTAssertEqual(TalkHold.now([Mark(r: "❤️", n: 1, mine: true)], pressed: ""), [])
    XCTAssertEqual(TalkHold.now(nil, pressed: "❤️", six: six), [Mark(r: "❤️", n: 1, mine: true, says: "Love from you")])
    XCTAssertEqual(TalkHold.now(nil, pressed: ""), [])
  }

  func testTheFirstEmojiThatsTyped() {
    XCTAssertEqual(TalkHold.emoji("🎉"), "🎉")
    XCTAssertEqual(TalkHold.emoji("so 👨‍👩‍👧 then"), "👨‍👩‍👧")
    XCTAssertEqual(TalkHold.emoji("❤️"), "❤️")
    for none in ["", "hello", "7", "#", "©"] { XCTAssertNil(TalkHold.emoji(none), none) }
  }

  // MARK: What can be done with it

  func testItsRows() {
    let hold = TalkPart.Hold(six: six, acts: [.init(id: "answer", label: "Reply"), .init(id: "copy", label: "Copy"), .init(id: "later", label: "Remind me"), .init(id: "details", label: "Details", more: true)])
    XCTAssertEqual(TalkHold.rows(hold, can: ["details", "later", "mark", "answer"], more: false).map(\.id), ["answer", "later"], "in their own order, and one it doesn’t know is kept")
    XCTAssertEqual(TalkHold.rows(hold, can: ["details", "later", "mark", "answer"], more: true).map(\.id), ["details"])
    XCTAssertEqual(TalkHold.rows(hold, can: [], more: false), [])
    XCTAssertEqual(TalkHold.press("hide", "m4"), "hide:m4")
  }

  func testWhatsSaidOfIt() throws {
    let talk = try talk("chat"), rows = TalkRow.all(talk.items)
    XCTAssertEqual(rows.first { $0.id == "m6" }?.spoken, "answering you, Jealous! Still on for the 14th?, Yes. Bring proper boots, 11:04, Yes from you, Funny from Sam")
    XCTAssertEqual(talk.hold?.six.map(\.name), ["Love", "Yes", "Funny", "Surprised", "Sad", "Thanks"])
    XCTAssertEqual(talk.hold.map { TalkHold.rows($0, can: talk.items.first { $0.id == "m4" }?.can ?? [], more: false).map(\.label) }, ["Reply", "Copy", "Send on", "Make a plan from it", "Hide it for me"])
    XCTAssertEqual(TalkRow(said: TalkPart.Said(id: "a", me: false, who: Face(id: "j", name: "Jo Reyes"), text: "Ten", time: "10:00", re: .init(id: "b", who: "Ada Lind", text: "When?", href: "/"), over: "Forwarded"), first: true, last: true).spoken, "Jo Reyes, Forwarded, answering Ada Lind, When?, Ten, 10:00")
  }

  /// What a page says to an app from before is read as it was, and so is one that says more than this app knows.
  func testOlderAndNewer() throws {
    let old = try JSONDecoder().decode(TalkPart.self, from: Data(#"{"items":[{"id":"a","me":true,"text":"Yes","time":"10:00","other":{"label":"👍","href":"/people/chat/x?at=a"}}]}"#.utf8))
    XCTAssertNil(old.hold)
    XCTAssertNil(old.items[0].can)
    XCTAssertEqual(TalkRow.all(old.items)[0].spoken, "You, Yes, 👍, 10:00")
    let new = try JSONDecoder().decode(TalkPart.self, from: Data(#"{"items":[{"id":"a","me":true,"text":"Yes","time":"10:00","can":["mark","wave"],"marks":[{"r":"👍","n":1,"says":"Yes from Sam","when":3}]}],"hold":{"six":[],"acts":[{"id":"wave","label":"Wave","big":true}],"seven":1}}"#.utf8))
    XCTAssertEqual(new.hold.map { TalkHold.rows($0, can: new.items[0].can ?? [], more: false).map(\.label) }, ["Wave"])
  }

  // MARK: Where everything goes

  private let room = 60.0...780.0
  /// Nothing’s over anything else, nor off the screen.
  private func fits(_ its: TalkHold.Place, in room: ClosedRange<Double>, strip: Double, line: UInt = #line) {
    XCTAssertGreaterThanOrEqual(its.strip, room.lowerBound, line: line)
    XCTAssertLessThanOrEqual(its.strip + strip + (strip > 0 ? 10 : 0), its.said, line: line)
    XCTAssertLessThanOrEqual(its.said + its.saidTall + (its.menuTall > 0 ? 10 : 0), its.menu, line: line)
    XCTAssertLessThanOrEqual(its.menu + its.menuTall, room.upperBound, line: line)
  }

  func testItStaysWhereItWas() {
    let its = TalkHold.place(top: 300, tall: 60, room: room, strip: 58, menu: 250)
    XCTAssertEqual(its, TalkHold.Place(strip: 232, said: 300, saidTall: 60, menu: 370, menuTall: 250))
    XCTAssertEqual(TalkHold.place(top: 300, tall: 60, room: room, strip: 0, menu: 100).strip, 300, "there’s no strip for one that hasn’t gone yet")
    XCTAssertEqual(TalkHold.place(top: 740, tall: 40, room: room, strip: 58, menu: 0).said, 740, "nor a menu while an emoji’s chosen")
  }

  func testItsMovedJustEnough() {
    let high = TalkHold.place(top: 20, tall: 60, room: room, strip: 58, menu: 250), low = TalkHold.place(top: 700, tall: 60, room: room, strip: 58, menu: 250)
    XCTAssertEqual(high.strip, 60)
    XCTAssertEqual(high.said, 128)
    XCTAssertEqual(low.menu + low.menuTall, 780)
    XCTAssertEqual(low.saidTall, 60)
    // (over the keyboard)
    let keys = TalkHold.place(top: 380, tall: 60, room: 60...440, strip: 58, menu: 250)
    for (its, room) in [(high, room), (low, room), (keys, 60.0...440.0)] { fits(its, in: room, strip: 58) }
  }

  func testALongOneIsCutAndThenTheMenuScrolls() {
    let small = 20.0...560.0, long = TalkHold.place(top: -200, tall: 900, room: small, strip: 58, menu: 250)
    fits(long, in: small, strip: 58)
    XCTAssertEqual(long.saidTall, 540 - 68 - 260)
    XCTAssertEqual(long.menuTall, 250)
    let words = TalkHold.place(top: 100, tall: 900, room: small, strip: 58, menu: 900)
    fits(words, in: small, strip: 58)
    XCTAssertEqual(words.saidTall, 96)
    XCTAssertEqual(words.menuTall, 540 - 68 - 96 - 10)
  }

  /// From an iPhone with Display Zoom to the widest there is.
  func testSevenAcross() {
    for (wide, each) in [(320.0, 41.0), (390.0, 51.0), (440.0, 57.0)] {
      let strip = TalkHold.stripWide(wide - 32)
      XCTAssertEqual(TalkHold.spot(strip), each, accuracy: 1)
      for (from, to, isMine) in [(16.0, 200.0, false), (54.0, 120.0, false), (wide - 90, wide - 16, true)] {
        let left = TalkHold.left(from: from, to: to, isMine: isMine, wide: strip, room: 16...(wide - 16))
        XCTAssertGreaterThanOrEqual(left, 16)
        XCTAssertLessThanOrEqual(left + strip, wide - 16)
      }
    }
    XCTAssertEqual(TalkHold.left(from: 200, to: 374, isMine: true, wide: 240, room: 16...374), 134, "its end is the message’s")
    XCTAssertEqual(TalkHold.left(from: 54, to: 200, isMine: false, wide: 240, room: 16...374), 54)
  }

  // MARK: Pulled

  func testPulledFarEnoughItsAnswered() {
    XCTAssertEqual([-20, 30, 300].map { TalkHold.pulled($0) }, [0, 30, 72])
    XCTAssertTrue(TalkHold.answers(reached: 56, ended: 50))
    XCTAssertFalse(TalkHold.answers(reached: 30, ended: 200), "thrown isn’t pulled")
    XCTAssertFalse(TalkHold.answers(reached: 72, ended: 0), "taken away")
  }
}
