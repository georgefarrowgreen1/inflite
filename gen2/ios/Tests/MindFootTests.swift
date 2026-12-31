import XCTest

/// The foot of a page of Ask’s: what’s over the line and what the line is, in every way they can be at it; that the orb’s where the menu’s is; and that nothing’s pressed they didn’t mean to press.
final class MindFootTests: XCTestCase {
  private func part(_ pill: String, _ state: String = "made") throws -> MindPart { try JSONDecoder().decode(MindPart.self, from: Data(#"{"state":"\#(state)","title":"Eight works","blocks":[],"pill":{\#(pill)}}"#.utf8)) }
  private let line = #""field":"say","line":{"words":"Say more about Saturday","less":["More about Saturday","Say more"],"about":"Saturday"}"#
  private let gold = #""slot":{"s":"gold","id":"keep","label":"Put it in at eight"}"#
  private let next = #""next":[{"id":"next:0","label":"What if it rains?"},{"id":"next:1","label":"Try Sunday"},{"id":"next:2","label":"One too many"}]"#
  private let sending = #""slot":{"s":"doing","words":"Sending to Ben","stop":"stop","till":1000}"#
  private var its: MindFootNow.Slot { .doing("Sending to Ben", stop: "stop", till: Date(timeIntervalSince1970: 1)) }

  func testWhatsOverTheLine() throws {
    let page = try part("\(line),\(gold),\(next)")
    func now(_ hands: MindFootNow.Hands, _ hasWords: Bool, isSent: Bool = false) -> MindFootNow? { MindFootNow.of(page, hands: hands, hasWords: hasWords, isSent: isSent) }
    XCTAssertEqual(now(.rest, false), MindFootNow(slot: .gold(id: "keep", label: "Put it in at eight", going: false), line: .rests(hasWords: false)))
    XCTAssertEqual(now(.rest, true), MindFootNow(slot: .nothing, line: .rests(hasWords: true)), "nobody can press it with what they’ve typed still unsaid")
    XCTAssertEqual(now(.rest, false, isSent: true)?.slot, .nothing, "nor before the page has what’s just been asked")
    XCTAssertEqual(now(.talks, false), MindFootNow(slot: .nothing, line: .talks))
    XCTAssertEqual(now(.talks, true)?.slot, .nothing)
    XCTAssertEqual(now(.note, false), MindFootNow(slot: .done, line: .rests(hasWords: false)))
    XCTAssertEqual(now(.types, true), MindFootNow(slot: .nothing, line: .types(hasWords: true)))
    guard case .quiet(let two)? = now(.types, false)?.slot else { return XCTFail("nothing they might say") }
    XCTAssertEqual(two.map(\.label), ["What if it rains?", "Try Sunday"], "two, and only until the first letter")
  }

  func testWhatsGoingCanAlwaysBeStopped() throws {
    let page = try part("\(line),\(sending),\(next)", "done")
    for hands in [MindFootNow.Hands.rest, .types, .note] {
      for hasWords in [false, true] { XCTAssertEqual(MindFootNow.of(page, hands: hands, hasWords: hasWords)?.slot, its, "\(hands) \(hasWords)") }
    }
  }

  func testTheOtherThings() throws {
    XCTAssertEqual(MindFootNow.of(try part(line), hands: .rest, hasWords: false)?.slot, .nothing)
    XCTAssertEqual(MindFootNow.of(try part("\(line),\"slot\":{\"s\":\"quiet\",\"items\":[]}"), hands: .rest, hasWords: false)?.slot, .nothing)
    XCTAssertEqual(MindFootNow.of(try part(line), hands: .types, hasWords: false)?.slot, .nothing, "with nothing they might say")
    XCTAssertEqual(MindFootNow.of(try part("\(line),\"slot\":{\"s\":\"gold\",\"id\":\"keep\",\"label\":\"Keeping\",\"going\":true}"), hands: .rest, hasWords: false)?.slot, .gold(id: "keep", label: "Keeping", going: true))
    let kinds: [MindFootNow.Slot] = [.nothing, .gold(id: "keep", label: "Do both", going: false), .quiet([]), its, .done]
    XCTAssertEqual(Set(kinds.map(\.kind)).count, 5)
  }

  func testAPageWithNoLineHasTheFootFromBefore() throws {
    let before = try part(#""keep":{"id":"keep","label":"Keep it"},"drop":"drop","field":"say""#)
    XCTAssertNil(MindFootNow.of(nil, hands: .rest, hasWords: false))
    XCTAssertNil(MindFootNow.of(before, hands: .talks, hasWords: false))
    XCTAssertEqual(MindFoot.of(before, hears: false), .drop("drop"))
    // (and what can’t be read of the new ones never costs them their answer)
    let odd = try part(#""words":"Tell Ada","press":"next:0","line":{"no":1},"slot":{"s":"later"},"next":[{"bad":1}]"#)
    XCTAssertEqual(odd.title, "Eight works")
    XCTAssertFalse(odd.hasLine)
    XCTAssertNil(MindFootNow.of(odd, hands: .rest, hasWords: false))
    XCTAssertEqual(MindFoot.of(odd, hears: false), .next("Tell Ada", press: "next:0"))
    XCTAssertEqual(MindFootNow.of(try part("\(line),\"slot\":{\"s\":\"later\"}"), hands: .rest, hasWords: false), MindFootNow(slot: .nothing, line: .rests(hasWords: false)))
  }

  func testTheWordsAreNeverCut() throws {
    let saying = try XCTUnwrap(try part(line).pill.line)
    XCTAssertEqual(FootLine.ways(saying, isLargest: false), ["Say more about Saturday", "More about Saturday", "Say more"])
    XCTAssertEqual(FootLine.ways(saying, isLargest: true), ["Say more"])
    XCTAssertEqual(FootLine.ways(MindSaying(words: "Ask anything"), isLargest: true), ["Ask anything"])
    // “Say more” is under five of its own heights across, so there’s always room for that, at any size on any phone
    for wide in [320.0, 375, 390, 393, 402, 430, 440] {
      for text in [0.82, 1, 1.35, 3.1] { XCTAssertGreaterThan(FootLine.room(wide: wide, hasCross: false), FootLine.size(wide: wide, text: text) * 4.6, "\(wide) \(text)") }
      XCTAssertGreaterThan(FootLine.room(wide: wide, hasCross: true), 100)
    }
  }

  func testTheOrbIsWhereTheMenusIs() {
    // (the menu’s own is as wide as it’s high, at the end of it)
    XCTAssertEqual(FootLine.orb, FootLine.high / 2)
    for wide in [320.0, 375, 390, 402, 440] {
      let inner = FootLine.orb - FootLine.capsuleIn, half = 19.0
      XCTAssertGreaterThan(FootLine.capsuleHigh / 2 + 0.01, inner, "it’s in the round end of its capsule")
      XCTAssertGreaterThan(FootLine.capsule(wide: wide) - inner - half, FootLine.sign(wide: wide) + 9, "and the sign’s clear of it")
    }
    XCTAssertEqual([FootLine.slot(tall: 667), FootLine.slot(tall: 844)], [52, 60])
    XCTAssertEqual([FootLine.capsule(wide: 375), FootLine.capsule(wide: 390)], [80, 96])
    XCTAssertEqual([375.0, 390, 402, 440].map { FootLine.size(wide: $0) }, [17, 17.5, 18, 18.5])
    XCTAssertEqual([375.0, 390, 402, 440].map { FootLine.gold(wide: $0) }, [18.5, 19, 19.5, 20])
    XCTAssertEqual(FootLine.across(wide: 402), 362)
    XCTAssertEqual(FootLine.across(wide: 874), 460, "as wide as the menu ever is")
  }

  func testLargeText() {
    XCTAssertEqual(FootLine.slot(tall: 844, text: 1.1), 60)
    XCTAssertGreaterThan(FootLine.slot(tall: 844, text: 1.35), 60)
    XCTAssertEqual(FootLine.slot(tall: 844, text: 2.4), FootLine.slot(tall: 844, text: 3.1), "it’s only so large")
    XCTAssertTrue(FootLine.holdsGold(tall: 844, text: 3.1, isLargest: true))
    XCTAssertTrue(FootLine.holdsGold(tall: 667, text: 3.1, isLargest: true))
    XCTAssertFalse(FootLine.holdsGold(tall: 390, text: 3.1, isLargest: true), "on its side")
    XCTAssertTrue(FootLine.holdsGold(tall: 390, text: 1, isLargest: false))
    // the line’s as tall as ever: a line of its words is never taller than it is
    for text in [1, 1.6, 3.1] { XCTAssertLessThan(FootLine.size(wide: 440, text: text) * 1.2, FootLine.high) }
  }

  func testGoldThatHasNoRoomIsOnThePage() throws {
    let page = try part("\(line),\(gold)"), quiet = try part("\(line),\"slot\":{\"s\":\"quiet\",\"items\":[{\"id\":\"undo\",\"label\":\"Put it back\"}]}")
    let now = MindFootNow.of(page, hands: .rest, hasWords: false, holdsGold: false)
    XCTAssertEqual(now, MindFootNow(slot: .nothing, line: .rests(hasWords: false), isGoldInPage: true))
    XCTAssertEqual(MindFootNow.of(page, hands: .rest, hasWords: true, holdsGold: false)?.isGoldInPage, false, "nor is it there with their words unsaid")
    XCTAssertEqual(MindFootNow.of(page, hands: .types, hasWords: false, holdsGold: false)?.isGoldInPage, false)
    XCTAssertEqual(MindFootNow.of(quiet, hands: .rest, hasWords: false, holdsGold: false)?.slot.kind, 2, "only gold goes")
    XCTAssertEqual(MindFootNow.of(try part("\(line),\(sending)"), hands: .rest, hasWords: false, holdsGold: false)?.slot, its, "and never what stops it")
  }

  func testTheRoomKeptForIt() {
    func clear(_ slot: MindFootNow.Slot, atRest: MindFootNow.Slot? = nil, isStart: Bool = false, isOverKeys: Bool = false, grown: Double = 0) -> Double {
      FootLine.clear(slot: slot, atRest: atRest ?? slot, isStart: isStart, isOverKeys: isOverKeys, down: isOverKeys ? -FootLine.overKeys : 12, tall: 844, text: 1, grown: grown)
    }
    XCTAssertEqual(clear(.done), 62 + 18 + 60)
    XCTAssertEqual(clear(.nothing), clear(.done), "nothing on the page moves as it comes and goes")
    XCTAssertEqual(clear(.nothing, isStart: true), 62, "the menu’s own room, where nothing’s been asked")
    XCTAssertEqual(clear(.done, isStart: true), 140)
    XCTAssertEqual(clear(.nothing, atRest: .done, isStart: true), 140, "nor as they begin to talk")
    XCTAssertEqual(clear(.nothing, isOverKeys: true), 62 + 14 + 12)
    XCTAssertEqual(clear(.done, isOverKeys: true), 62 + 14 + 12 + 78)
    XCTAssertEqual(clear(.nothing, isOverKeys: true, grown: 44), 62 + 14 + 12 + 44)
  }

  func testGoldRestsAMomentAfterItsWordsChange() {
    let then = Date(timeIntervalSince1970: 100), rest = MindRest(changed: then)
    XCTAssertFalse(rest.may(began: then.addingTimeInterval(0.1), rests: true))
    XCTAssertFalse(rest.may(began: then.addingTimeInterval(0.39), rests: true))
    XCTAssertTrue(rest.may(began: then.addingTimeInterval(0.41), rests: true))
    XCTAssertFalse(rest.may(began: then.addingTimeInterval(-0.2), rests: true), "the finger came down on other words")
    XCTAssertFalse(rest.may(began: then.addingTimeInterval(-0.2), rests: false), "nor for a quiet one")
    XCTAssertTrue(rest.may(began: then.addingTimeInterval(0.1), rests: false))
  }

  func testReturnAsks() {
    XCTAssertEqual(FootTyped.returned("What about nine\n", was: "What about nine"), "What about nine")
    XCTAssertEqual(FootTyped.returned("I don’t\n", was: "I dont"), "I don’t", "a word put right as it’s pressed")
    XCTAssertEqual(FootTyped.returned("What\n about nine", was: "What about nine"), "What about nine", "with the cursor in the middle")
    XCTAssertEqual(FootTyped.returned("\n", was: ""), "")
    XCTAssertNil(FootTyped.returned("What about nine", was: "What about nin"))
    XCTAssertNil(FootTyped.returned("Two eggs\nHalf a pint of milk", was: ""), "lines that are pasted are theirs")
    XCTAssertNil(FootTyped.returned("Two eggs\nMilk\nFlour\n", was: ""))
    XCTAssertEqual(FootTyped.returned("Two eggs\nMilk\n", was: "Two eggs\nMilk"), "Two eggs\nMilk")
    XCTAssertNil(FootTyped.returned("Two eggs", was: "Two eggs\n"))
  }

  func testTheSecondsLeft() {
    let till = Date(timeIntervalSince1970: 1000)
    XCTAssertEqual(FootLine.left(till: till, now: till.addingTimeInterval(-10)), 1, accuracy: 0.001)
    XCTAssertEqual(FootLine.left(till: till, now: till.addingTimeInterval(-2.5)), 0.25, accuracy: 0.001)
    XCTAssertEqual(FootLine.left(till: till, now: till.addingTimeInterval(4)), 0)
    XCTAssertEqual(FootLine.left(till: till, now: till.addingTimeInterval(-90)), 1)
  }

  func testTheLineStandsOutFromEveryLake() {
    // the lightest each lake is where the line’s drawn, and a middling bit of it: measured off the lakes in the pictures, before the evening’s drawn over them
    let lakes: [String: [[Double]]] = [
      "dusk": [[0.154, 0.126, 0.198], [0.51, 0.361, 0.502]], "evening": [[0.502, 0.362, 0.357], [0.765, 0.565, 0.471]], "midday": [[0.347, 0.476, 0.595], [0.537, 0.616, 0.694]],
      "mist": [[0.49, 0.572, 0.644], [0.537, 0.608, 0.667]], "night": [[0.054, 0.075, 0.151], [0.086, 0.114, 0.2]], "sunset": [[0.33, 0.22, 0.231], [0.514, 0.322, 0.247]],
    ]
    let white = [1.0, 1, 1]
    for (name, lights) in lakes {
      for lake in lights {
        // (the least that’s ever over it there: AskDusk’s after dark, and half of what MindGround’s ends in)
        let under = FootLine.over(FootLine.over(lake, [0.05, 0.05, 0.13], 0.34), [0.03, 0.04, 0.1], 0.5)
        for light in [FootLine.light.top, FootLine.light.foot] {
          let line = FootLine.over(under, white, light)
          XCTAssertGreaterThan(FootLine.apart(line, under), 1.8, "\(name): the line against the lake beside it")
          XCTAssertGreaterThan(FootLine.apart(FootLine.over(line, white, 0.94), line), 4.5, "\(name): its words")
          XCTAssertGreaterThan(FootLine.apart(FootLine.over(FootLine.over(line, white, 0.2), white, 0.94), FootLine.over(line, white, 0.2)), 3, "\(name): its sign")
        }
        let quiet = FootLine.over(under, white, FootLine.quietLight)
        XCTAssertLessThan(FootLine.apart(quiet, under), 1.5, "\(name): so the eye goes to the line first")
        XCTAssertGreaterThan(FootLine.apart(white, quiet), 4.5, "\(name): a quiet one’s words")
      }
    }
    let plain = [0.039, 0.051, 0.078]
    XCTAssertGreaterThan(FootLine.apart(FootLine.over(plain, white, FootLine.light.foot), plain), 1.8, "and on plain dark")
  }
}
