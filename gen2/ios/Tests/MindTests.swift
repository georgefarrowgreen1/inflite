import XCTest

/// Ask’s mind, ear and eye, as far as they can be tried without a phone: the plan of a shape, the JSON made of what’s said, the look-ups,
/// the words as they’re heard, and the order a picture’s read in.
final class MindTests: XCTestCase {
  private func object(_ json: String) -> Any { (try? JSONSerialization.jsonObject(with: Data(json.utf8), options: [.fragmentsAllowed])) ?? NSNull() }
  private func fields(_ json: String) -> [MindField]? { MindField.read(object(json)) }
  private func thing(_ pairs: [(String, MindValue)]) -> MindValue { .thing(pairs.map { MindValue.Pair(name: $0.0, value: $0.1) }) }

  /// What an answer’s made of, near enough.
  private let reply = [
    MindField(name: "title", about: "the answer", sort: .text), MindField(name: "sure", about: "", sort: .yes),
    MindField(
      name: "blocks", about: "the rest",
      sort: .things([MindField(name: "kind", about: "", sort: .choice(["list", "listing"])), MindField(name: "items", about: "", sort: .words(most: 3), may: true)], most: 2)),
    MindField(name: "far", about: "km", sort: .number, may: true),
  ]
  private var plan: MindPlan { MindPlan(reply, name: "Answer") }

  // MARK: What’s asked for

  func testFieldsAreRead() {
    let read = fields(
      #"""
      [{"name": "day", "about": "which", "is": "text"}, {"name": "n", "about": "", "is": "number", "may": true}, {"name": "go", "about": "", "is": "yes"},
       {"name": "how", "about": "", "is": "choice", "of": ["easy", "hard", "easy"]}, {"name": "bring", "about": "", "is": "list"},
       {"name": "legs", "about": "", "is": "list", "most": 4, "of": [{"name": "to", "about": "", "is": "text"}]},
       {"name": "at", "about": "", "is": "thing", "of": [{"name": "hour", "about": "", "is": "number"}]}]
      """#)
    XCTAssertEqual(
      read,
      [
        MindField(name: "day", about: "which", sort: .text), MindField(name: "n", about: "", sort: .number, may: true), MindField(name: "go", about: "", sort: .yes),
        MindField(name: "how", about: "", sort: .choice(["easy", "hard"])), MindField(name: "bring", about: "", sort: .words(most: MindField.usual)),
        MindField(name: "legs", about: "", sort: .things([MindField(name: "to", about: "", sort: .text)], most: 4)),
        MindField(name: "at", about: "", sort: .thing([MindField(name: "hour", about: "", sort: .number)])),
      ])
  }

  func testWhatIsNotAField() {
    for wrong in [
      #"{}"#, #"[1]"#, #"[{"name": "a", "is": "text"}]"#, #"[{"name": "a b", "about": "", "is": "text"}]"#, #"[{"name": "a", "about": "", "is": "date"}]"#,
      #"[{"name": "a", "about": "", "is": "text"}, {"name": "a", "about": "", "is": "yes"}]"#, #"[{"name": "a", "about": "", "is": "choice", "of": []}]"#,
      #"[{"name": "a", "about": "", "is": "choice"}]"#, #"[{"name": "a", "about": "", "is": "thing"}]"#, #"[{"name": "a", "about": "", "is": "list", "of": []}]"#,
      #"[{"name": "a", "about": "", "is": "list", "most": 0}]"#, #"[{"name": "a", "about": "", "is": "list", "most": 2.5}]"#, #"[{"name": "a", "about": "", "is": "text", "may": "yes"}]"#,
    ] { XCTAssertNil(fields(wrong), wrong) }
    // (five deep)
    var deep = #"{"name": "a", "about": "", "is": "text"}"#
    for _ in 0..<3 { deep = #"{"name": "a", "about": "", "is": "thing", "of": [\#(deep)]}"# }
    XCTAssertNotNil(fields("[\(deep)]"))
    XCTAssertNil(fields(#"[{"name": "a", "about": "", "is": "thing", "of": [\#(deep)]}]"#))
  }

  func testARunIsRead() throws {
    let given = try XCTUnwrap(
      object(
        #"""
        {"looks": [{"name": "read_day", "about": "What’s on a day", "takes": [{"name": "day", "about": "", "is": "text"}]}], "shape": [{"name": "title", "about": "", "is": "text"}],
         "pic": "eye:1F", "loose": true, "most": 300, "live": true}
        """#) as? [String: Any])
    let run = try XCTUnwrap(MindRun.read(given, id: "r1", instructions: "Be plain.", text: "Am I free?"))
    XCTAssertEqual(run.looks, [MindLook(name: "read_day", about: "What’s on a day", takes: [MindField(name: "day", about: "", sort: .text)])])
    XCTAssertEqual(run.shape, [MindField(name: "title", about: "", sort: .text)])
    XCTAssertEqual(run.pic, "eye:1F")
    XCTAssertTrue(run.loose && run.live)
    XCTAssertEqual(run.most, 300)
    let least = try XCTUnwrap(MindRun.read([:], id: "r1", instructions: "Be plain.", text: "Am I free?"))
    XCTAssertEqual(least, MindRun(id: "r1", instructions: "Be plain.", text: "Am I free?"))
    XCTAssertFalse(least.isSetUp(as: run))
    XCTAssertTrue(run.isSetUp(as: MindRun(id: "r2", instructions: "Be plain.", text: "And Sunday?", looks: run.looks)))
    for wrong in [#"{"pic": "acc_ada"}"#, #"{"shape": []}"#, #"{"most": 0}"#, #"{"loose": 1.5}"#, #"{"looks": [{"name": "Read Day", "about": "a", "takes": []}]}"#, #"{"looks": [{"name": "read_day", "about": "", "takes": []}]}"#] {
      XCTAssertNil(MindRun.read(try XCTUnwrap(object(wrong) as? [String: Any]), id: "r1", instructions: "a", text: "a"), wrong)
    }
  }

  func testAConversationIsGoneOnFromWhileItsTheSame() throws {
    func run(_ talk: String, _ instructions: String = "Be plain.") -> MindRun? {
      (object(#"{"looks": [{"name": "read_day", "about": "What’s on a day", "takes": []}], "talk": \#(talk)}"#) as? [String: Any]).flatMap { MindRun.read($0, id: "r1", instructions: instructions, text: "Am I free?") }
    }
    let first = try XCTUnwrap(run(#"{"id": "talk-1"}"#)), next = try XCTUnwrap(run(#"{"id": "talk-1", "more": "And Sunday?"}"#))
    XCTAssertEqual(next.on, MindOn(id: "talk-1", more: "And Sunday?"))
    XCTAssertTrue(next.goesOn(from: first, after: 60) && next.goesOn(from: next, after: 0))
    XCTAssertFalse(next.goesOn(from: first, after: MindRun.lasts), "a while ago")
    XCTAssertFalse(first.goesOn(from: first, after: 1), "it’s to be begun")
    XCTAssertFalse(try XCTUnwrap(run(#"{"id": "talk-2", "more": "And Sunday?"}"#)).goesOn(from: first, after: 1), "another one")
    XCTAssertFalse(try XCTUnwrap(run(#"{"id": "talk-1", "more": "And Sunday?"}"#, "Be brief.")).goesOn(from: first, after: 1), "told something else")
    for wrong in ["1", "{}", #"{"id": ""}"#, #"{"id": "a b"}"#, #"{"id": "a", "more": ""}"#, #"{"id": "a", "more": 1}"#] { XCTAssertNil(run(wrong), wrong) }
    XCTAssertEqual(MindRun.usual(["looks": [["name": "read_day", "about": "a", "takes": [Any]()]]], instructions: "a")?.isSetUp(as: MindRun(id: "r1", instructions: "a", text: "b", looks: [MindLook(name: "read_day", about: "a", takes: [])])), true)
    XCTAssertNil(MindRun.usual([:], instructions: "a"))
  }

  // MARK: The plan of a shape

  func testEveryPartHasANameOfItsOwn() {
    XCTAssertEqual(
      plan,
      .thing(
        name: "Answer",
        slots: [
          .init(name: "title", about: "the answer", plan: .text, may: false), .init(name: "sure", about: nil, plan: .yes, may: false),
          .init(
            name: "blocks", about: "the rest",
            plan: .list(
              .thing(
                name: "AnswerBlocks",
                slots: [.init(name: "kind", about: nil, plan: .choice(name: "AnswerBlocksKind", of: ["list", "listing"]), may: false), .init(name: "items", about: nil, plan: .list(.text, most: 3), may: true)]),
              most: 2), may: false),
          .init(name: "far", about: "km", plan: .number, may: true),
        ]))
    // (these two come to the same name, which Apple’s model won’t have)
    let same = MindPlan(
      [
        MindField(name: "aB", about: "", sort: .choice(["x"])), MindField(name: "a", about: "", sort: .thing([MindField(name: "b", about: "", sort: .choice(["y"]))])),
      ], name: "Answer")
    XCTAssertEqual(
      same,
      .thing(
        name: "Answer",
        slots: [
          .init(name: "aB", about: nil, plan: .choice(name: "AnswerAB", of: ["x"]), may: false),
          .init(name: "a", about: nil, plan: .thing(name: "AnswerA", slots: [.init(name: "b", about: nil, plan: .choice(name: "AnswerAB2", of: ["y"]), may: false)]), may: false),
        ]))
  }

  // MARK: What’s said, as JSON

  func testTheWholeAnswer() throws {
    let said = thing([
      ("title", .text("Yes, “if” you’re out by 7:20\n\"so\" \\ go")), ("sure", .yes(true)), ("blocks", .list([thing([("kind", .text("list")), ("items", .list([.text("Lamps"), .text("Tubes")]))])])),
      ("far", .number(62)),
    ])
    let json = try XCTUnwrap(MindSaid.json(said, plan, .whole))
    let back = try XCTUnwrap(object(json) as? [String: Any])
    XCTAssertEqual(back["title"] as? String, "Yes, “if” you’re out by 7:20\n\"so\" \\ go")
    XCTAssertTrue(json.contains(#""far":62}"#), "a whole number’s said as one")
    XCTAssertTrue(json.hasPrefix(#"{"title""#), "in the order it was asked for")
    XCTAssertNil(MindSaid.json(thing([("title", .text("Yes"))]), plan, .whole), "something’s missing")
    XCTAssertNil(MindSaid.json(thing([("title", .number(3)), ("sure", .yes(true)), ("blocks", .list([]))]), plan, .whole), "it’s not what was asked for")
    XCTAssertEqual(MindSaid.json(thing([("title", .text("Yes")), ("sure", .yes(false)), ("blocks", .list([])), ("far", .none), ("more", .text("x"))]), plan, .whole), #"{"title":"Yes","sure":false,"blocks":[]}"#)
  }

  func testAsItsWritten() {
    func sofar(_ value: MindValue) -> String? { MindSaid.json(value, plan, .sofar) }
    XCTAssertEqual(sofar(.none), "{}")
    XCTAssertEqual(sofar(thing([])), "{}")
    XCTAssertEqual(sofar(thing([("title", .text("Yes, if you"))])), #"{"title":"Yes, if you"}"#, "words come as they’re written")
    XCTAssertEqual(sofar(thing([("title", .text("Yes")), ("sure", .yes(true))])), #"{"title":"Yes"}"#, "it isn’t sure yet")
    XCTAssertEqual(sofar(thing([("title", .text("Yes")), ("sure", .yes(true)), ("blocks", .list([thing([("kind", .text("list"))])]))])), #"{"title":"Yes","sure":true,"blocks":[]}"#, "it may be going to say listing")
    XCTAssertEqual(
      sofar(thing([("title", .text("Yes")), ("sure", .yes(true)), ("blocks", .list([thing([("kind", .text("list")), ("items", .list([.text("La")]))])]))])),
      #"{"title":"Yes","sure":true,"blocks":[{"kind":"list","items":["La"]}]}"#)
    XCTAssertEqual(sofar(thing([("title", .text("Yes")), ("sure", .yes(true)), ("blocks", .list([])), ("far", .number(6))])), #"{"title":"Yes","sure":true,"blocks":[]}"#, "it may be going to say 62")
  }

  func testWhatALookUpsAskedWith() {
    XCTAssertEqual(MindSaid.json(thing([("far", .number(6.5))]), plan, .asked), #"{"far":6.5}"#)
    XCTAssertEqual(MindSaid.json(.text("Saturday"), plan, .asked), "{}")
    XCTAssertEqual(MindSaid.json(thing([("far", .number(.nan))]), plan, .asked), "{}")
    let list = MindPlan([MindField(name: "l", about: "", sort: .words(most: 2))], name: "Look")
    XCTAssertEqual(MindSaid.json(thing([("l", .list([.text("a"), .text("b"), .text("c")]))]), list, .asked), #"{"l":["a","b"]}"#)
  }

  // MARK: Looking things up

  func testTheSameIsntLookedUpTwice() {
    var calls = MindCalls()
    XCTAssertEqual(calls.next("read_day", #"{"day":"saturday"}"#), .ask("c1"))
    XCTAssertEqual(calls.next("read_day", #"{"day":"sunday"}"#), .ask("c2"))
    XCTAssertEqual(calls.next("read_day", #"{"day":"saturday"}"#), .say(MindCalls.already))
    calls.missed("c1")
    XCTAssertEqual(calls.next("read_day", #"{"day":"saturday"}"#), .ask("c3"), "it never came")
    for n in 4...MindCalls.most { XCTAssertEqual(calls.next("find", "\(n)"), .ask("c\(n)")) }
    XCTAssertEqual(calls.next("find", "more"), .say(MindCalls.enough))
    XCTAssertEqual(MindCalls.told(nil), MindCalls.couldnt)
    XCTAssertEqual(MindCalls.told(" \n"), MindCalls.nothing)
    XCTAssertEqual(MindCalls.told("Dinner at 19:00"), "Dinner at 19:00")
  }

  func testAskedAgainWithoutItsPictureItHasWhatWasFound() {
    var calls = MindCalls()
    XCTAssertEqual(calls.next("read_day", "a"), .ask("c1"))
    XCTAssertEqual(calls.next("find", "b"), .ask("c2"))
    calls.came("c1", "Dinner at 19:00")
    calls.again()
    XCTAssertEqual(calls.next("read_day", "a"), .say("Dinner at 19:00"), "it isn’t looked up twice")
    XCTAssertEqual(calls.next("read_day", "a"), .say(MindCalls.already))
    XCTAssertEqual(calls.next("find", "b"), .ask("c4"), "that never came, and a name’s never used again")
    calls.came("c2", "too late")
    calls.again()
    XCTAssertEqual(calls.next("find", "b"), .ask("c5"))
  }

  func testAPictureItWontTakeIsntTheEndOfIt() {
    for why in [BridgeCode.wrong, .failed] { XCTAssertTrue(MindCalls.mayGoWithout(why)) }
    for why in [BridgeCode.stopped, .busy, .off] { XCTAssertFalse(MindCalls.mayGoWithout(why)) }
  }

  func testEightTimesASecondAtMost() {
    var pace = MindPace()
    XCTAssertTrue(pace.isDue("Y", at: 10))
    XCTAssertFalse(pace.isDue("Ye", at: 10.1))
    XCTAssertTrue(pace.isDue("Yes", at: 10.2))
    XCTAssertFalse(pace.isDue("Yes", at: 11), "nothing new")
    // (all of it’s sent each time, so a long one’s sent less often)
    let long = String(repeating: "a", count: 1600)
    XCTAssertTrue(pace.isDue(long, at: 12))
    XCTAssertFalse(pace.isDue(long + "b", at: 12.2))
    XCTAssertTrue(pace.isDue(long + "b", at: 12.31))
  }

  // MARK: Listening

  func testWordsSettle() {
    var heard = HearText()
    heard.hear("Ada’s come", isFinal: false)
    XCTAssertEqual(heard.text, "Ada’s come")
    XCTAssertEqual(heard.settled, 0)
    heard.hear("Ada’s coming on Saturday.", isFinal: true)
    heard.hear(" Can I", isFinal: false)
    XCTAssertEqual(heard.text, "Ada’s coming on Saturday. Can I")
    XCTAssertEqual(heard.text.prefix(heard.settled), "Ada’s coming on Saturday.")
    heard.hear("Can I still ride?", isFinal: true)
    XCTAssertEqual(heard.text, "Ada’s coming on Saturday. Can I still ride?")
    XCTAssertEqual(heard.settled, heard.text.count)
  }

  func testAPauseDoesntLoseWhatWasSaid() {
    // (one phone begins again after a pause)
    var heard = HearText()
    heard.hear(whole: "Ada’s coming", isFinal: true)
    heard.hear(whole: "can I ride", isFinal: false)
    XCTAssertEqual(heard.text, "Ada’s coming can I ride")
    // (and another says all of it again)
    heard.hear(whole: "Ada’s coming. Can I ride", isFinal: false)
    XCTAssertEqual(heard.text, "Ada’s coming. Can I ride")
    XCTAssertTrue(heard.text.prefix(heard.settled).hasPrefix("Ada’s coming"))
    heard.hear(whole: "Ada’s coming. Can I ride?", isFinal: true)
    XCTAssertEqual(heard.text, "Ada’s coming. Can I ride?")
    XCTAssertEqual(heard.settled, heard.text.count)
  }

  func testTheirLanguageThenBritishEnglish() {
    XCTAssertEqual(HearSums.wishes(["cy-GB", "en-GB"]), ["cy-GB", "en-GB"])
    XCTAssertEqual(HearSums.wishes(["fr-FR"]), ["fr-FR", "en-GB"])
    XCTAssertEqual(HearSums.wishes([]), ["en-GB"])
  }

  /// As the phone’s own spelling would say: ordinary words, and names everybody has heard of.
  private func isRight(_ word: String) -> Bool {
    ["what", "is", "bringing", "the", "whale", "bridge", "rode", "will", "mark", "Mark", "Anna", "Steven", "Katherine", "Tomas", "with", "lunch", "fell", "Fell"].contains(word)
  }
  private func mended(_ text: String, _ names: String...) -> String { HearSums.mended(text, names: names, isRight: isRight) }

  func testNamesThatWereNearlyHeard() {
    XCTAssertEqual(mended("Lunch with Tamzin, and Tamzin’s brother", "Tamsin Hale", "Ada Wells"), "Lunch with Tamsin, and Tamsin’s brother")
    XCTAssertEqual(mended("Ride the Braithwate loop", "Braithwaite and back"), "Ride the Braithwaite loop")
    XCTAssertEqual(mended("What is Zoe bringing?", "Zoë Hart"), "What is Zoe bringing?", "it’s hers already")
    XCTAssertEqual(mended("lunch with tamzin", "Tamsin Hale"), "lunch with tamzin", "it wasn’t heard as a name")
    XCTAssertEqual(mended("Will is with Mark", "Willa Hart", "Marc Wells"), "Will is with Mark", "ordinary words")
    XCTAssertEqual(mended("What rode the Fells?", "The Fell bridge"), "What rode the Fells?", "nor is an ordinary word a name because it’s in one")
    XCTAssertEqual(mended("Lunch with Tamsun", "Tamsin Hale", "Tamsen Wells"), "Lunch with Tamsun", "it could be either")
    XCTAssertEqual(mended("Lunch with Tamzin", "Tamsin Hale", "Tamzen Wells"), "Lunch with Tamsin", "but one’s said just the same")
    XCTAssertEqual(mended("Lunch with Tamzin"), "Lunch with Tamzin")
    XCTAssertEqual(mended("", "Tamsin"), "")
  }

  func testANameThatsRightOnlyBecomesOneThatsSaidTheSame() {
    XCTAssertEqual(mended("Lunch with Anna", "Anne Hale"), "Lunch with Anna", "she’s somebody else")
    XCTAssertEqual(mended("Lunch with Steven and Katherine", "Stephen Hale", "Catherine Wells"), "Lunch with Stephen and Catherine")
    XCTAssertEqual(HearSums.sound("Thomas"), HearSums.sound("Tomas"))
    XCTAssertNotEqual(HearSums.sound("Maria"), HearSums.sound("Marie"))
  }

  func testAnotherWayItWasHeardThatHasTheirName() {
    func chosen(_ best: String, _ others: [String], _ names: String...) -> String { HearSums.chosen(best, others, names: names, isRight: isRight) }
    XCTAssertEqual(chosen("Lunch with nave", ["", "Lunch with knave", "Lunch with Niamh"], "Niamh Hale"), "Lunch with Niamh")
    XCTAssertEqual(chosen("Lunch with nave", ["Brunch with Niamh"], "Niamh Hale"), "Lunch with nave", "more is different than the name")
    XCTAssertEqual(chosen("Lunch with Ada", ["Lunch with Niamh"], "Niamh Hale", "Ada Wells"), "Lunch with Ada", "one of theirs was heard")
    XCTAssertEqual(chosen("Lunch with whale", ["Lunch with Mark"], "Mark Hale"), "Lunch with whale", "which may be a word and no name")
    XCTAssertEqual(chosen("Lunch", ["Lunch"]), "Lunch")
  }

  func testWhatItsSpellingIsCheckedIn() {
    XCTAssertEqual(HearSums.tongue("en-GB", of: ["en_US", "en_GB"]), "en_GB")
    XCTAssertEqual(HearSums.tongue("en_IE", of: ["fr_FR", "en_US"]), "en_US")
    XCTAssertNil(HearSums.tongue("cy_GB", of: ["en_GB"]))
  }

  func testHowHighABarStands() {
    XCTAssertEqual(HearSums.level(0), 0)
    XCTAssertEqual(HearSums.level(.nan), 0)
    XCTAssertEqual(HearSums.level(0.001), 0, "a quiet room")
    XCTAssertEqual(HearSums.level(1), 1)
    XCTAssertGreaterThan(HearSums.level(0.1), HearSums.level(0.02))
    let bars = HearSums.pushed([Float](repeating: 0, count: HearSums.bars), [0.2, 0.9])
    XCTAssertEqual(bars.count, HearSums.bars)
    XCTAssertEqual(bars.suffix(2), [0.2, 0.9])
  }

  func testWhyThereAreNoWords() {
    XCTAssertTrue(HearSums.nothing(hasBegun: true).hasPrefix("Didn’t catch that"))
    XCTAssertEqual(HearSums.nothing(hasBegun: false), HearSums.getting, "nothing was listening yet")
  }

  // MARK: Looking

  func testAPhotoThatsSlowToComeCanBeThoughtBetterOf() {
    var pick = EyePick()
    XCTAssertEqual(pick.chose(), .takes)
    XCTAssertEqual(pick.chose(), .nothing, "pressed twice")
    XCTAssertEqual(pick.left(), .leaves)
    XCTAssertEqual(pick.left(), .nothing)
    XCTAssertEqual(pick.chose(), .nothing)
    var other = EyePick()
    XCTAssertEqual(other.left(), .leaves)
  }

  func testHowBigItsKept() {
    XCTAssertTrue(EyeSums.fit(4000, 3000) == (1600, 1200))
    XCTAssertTrue(EyeSums.fit(900, 1200) == (900, 1200))
    XCTAssertTrue(EyeSums.fit(1, 9000) == (1, 1600))
  }

  func testWhatWasOnTheScreen() {
    let tall = EyeSums.seen(3000, 4000, on: (400, 800))
    XCTAssertEqual(tall.wide, 2000, accuracy: 0.01)
    XCTAssertEqual(tall.x, 500, accuracy: 0.01)
    XCTAssertEqual(tall.high, 4000, accuracy: 0.01)
    let across = EyeSums.seen(4000, 3000, on: (400, 800))
    XCTAssertEqual(across.high, 2000, accuracy: 0.01)
    XCTAssertEqual(across.y, 500, accuracy: 0.01)
  }

  func testCornersGoRoundFromTheTopLeft() throws {
    let square = [EyePoint(0.1, 0.1), EyePoint(0.9, 0.15), EyePoint(0.85, 0.9), EyePoint(0.12, 0.85)]
    XCTAssertEqual(EyeSums.round([square[2], square[0], square[3], square[1]]), square)
    XCTAssertNil(EyeSums.round([EyePoint(0, 0), EyePoint(1, 0), EyePoint(0.5, 0.1), EyePoint(0.5, 1)]), "one’s bent inwards")
    XCTAssertNil(EyeSums.round([EyePoint(0, 0), EyePoint(1, 1)]))
    XCTAssertTrue(EyeSums.isPage(square, sure: 0.9))
    XCTAssertFalse(EyeSums.isPage(square, sure: 0.3))
    XCTAssertFalse(EyeSums.isPage([EyePoint(0, 0), EyePoint(1, 0), EyePoint(1, 1), EyePoint(0, 1)], sure: 1), "the picture’s own edge")
    let near = EyeSums.towards(square, square.map { EyePoint($0.x + 0.01, $0.y) }, by: 0.5)
    XCTAssertEqual(near[0].x, 0.105, accuracy: 1e-9)
    let far = square.map { EyePoint($0.x, $0.y + 0.3) }
    XCTAssertEqual(EyeSums.towards(square, far), far)
  }

  private func line(_ text: String, _ x: Double, _ y: Double, _ wide: Double = 0.4) -> EyeLine { EyeLine(text: text, x: x, y: y, wide: wide, high: 0.03) }

  func testAPosterIsReadDownThePage() {
    XCTAssertEqual(
      EyeSums.words([line("Keswick. 161 km, 2,400 m", 0.1, 0.84), line("Sunday 16 May, 8 am", 0.1, 0.8), line("Hundred", 0.1, 0.15), line("Fell", 0.1, 0.1, 0.2)]),
      "Fell\nHundred\n\nSunday 16 May, 8 am\nKeswick. 161 km, 2,400 m")
    XCTAssertEqual(EyeSums.words([]), "")
  }

  func testAPriceStaysWithWhatItsFor() {
    var lines: [EyeLine] = []
    for (n, one) in [("Boiler and tank, fitted", "£1,600"), ("New valve", "£120"), ("Taking the old one away", "£90"), ("Two days’ work", "£150")].enumerated() {
      lines.append(line(one.1, 0.8, 0.202 + Double(n) * 0.04, 0.1))
      lines.append(line(one.0, 0.1, 0.2 + Double(n) * 0.04))
    }
    XCTAssertEqual(EyeSums.words(lines), "Boiler and tank, fitted  £1,600\nNew valve  £120\nTaking the old one away  £90\nTwo days’ work  £150")
  }

  func testTwoColumnsAreReadOneAfterTheOther() {
    var lines = [line("The Northside Cycles newsletter", 0.1, 0.05, 0.8)]
    for n in 0..<4 {
      lines.append(line("left hand column line \(n)", 0.08, 0.2 + Double(n) * 0.04))
      lines.append(line("right hand column line \(n)", 0.53, 0.2 + Double(n) * 0.04))
    }
    let left = (0..<4).map { "left hand column line \($0)" }.joined(separator: "\n"), right = (0..<4).map { "right hand column line \($0)" }.joined(separator: "\n")
    XCTAssertEqual(EyeSums.words(lines), "The Northside Cycles newsletter\n\n\(left)\n\n\(right)")
  }

  // MARK: Tables, lists and codes

  func testATableKeepsWhatsInARowTogether() {
    func cell(_ row: Int, _ column: Int, _ text: String) -> EyeBlock.Cell { EyeBlock.Cell(row: row, column: column, text: text) }
    // (one that’s across several is there once for each)
    let cells = [cell(0, 0, "Swimming\nlessons"), cell(0, 0, "Swimming\nlessons"), cell(1, 1, "Mon"), cell(1, 2, "Wed"), cell(2, 0, "Pool A"), cell(2, 1, "16:10"), cell(3, 0, "Pool B"), cell(3, 2, "17:40")]
    XCTAssertEqual(EyeBlock.table(cells), "Swimming lessons\n | Mon | Wed\nPool A | 16:10\nPool B |  | 17:40")
    XCTAssertNil(EyeBlock.table([cell(0, 0, "A note"), cell(1, 0, "in a box")]), "one place to a row is no table")
    XCTAssertNil(EyeBlock.table([cell(0, 0, "A"), cell(0, 1, "note")]))
    XCTAssertNil(EyeBlock.table([]))
  }

  func testAListHasOneThingToALine() {
    XCTAssertEqual(EyeBlock.list([("•", "• Flour"), ("", "Two lemons,\nunwaxed"), ("•", " ")]), "- Flour\n- Two lemons, unwaxed")
    XCTAssertEqual(EyeBlock.list([("1.", "Peel them"), ("2.", "2. Slice them")]), "1. Peel them\n2. Slice them")
    XCTAssertNil(EyeBlock.list([("•", "Flour")]))
  }

  func testBlocksAreReadInTheirPlace() {
    let lines = [line("Room hire", 0.1, 0.1), line("Hall", 0.1, 0.3, 0.2), line("£18.50", 0.6, 0.3, 0.2), line("Kitchen", 0.1, 0.4, 0.2), line("£7.25", 0.6, 0.4, 0.2), line("Pay by Friday", 0.1, 0.7)]
    let table = EyeBlock("Hall | £18.50\nKitchen | £7.25", x: 0.08, y: 0.27, wide: 0.8, high: 0.2)
    let within = EyeBlock("Kitchen | £7.25", x: 0.08, y: 0.38, wide: 0.8, high: 0.06)
    XCTAssertEqual(EyeSums.words(lines, blocks: [within, table], codes: []), "Room hire\n\nHall | £18.50\nKitchen | £7.25\n\nPay by Friday")
    let plain = EyeSums.words(lines)
    XCTAssertEqual(EyeSums.words(lines, blocks: [], codes: []), plain)
    XCTAssertEqual(EyeSums.words(lines, blocks: [EyeBlock("Hall", x: 0.08, y: 0.27, wide: 0.8, high: 0.2)], codes: []), plain, "it hasn’t got most of it")
    XCTAssertEqual(EyeSums.words(lines, blocks: [EyeBlock("Hall\nKitchen", x: 0.08, y: 0.27, wide: 0.3, high: 0.2)], codes: []), plain, "there’s something beside it")
    XCTAssertEqual(EyeSums.words([], blocks: [], codes: []), "")
  }

  func testWhatACodeSaysIsPutLast() {
    let code = "https://example.org/hall?day=4"
    XCTAssertEqual(EyeSums.words([line("Book the hall", 0.1, 0.1)], blocks: [], codes: [code, code, " ", String(repeating: "a", count: 501)]), "Book the hall\n\nCode: " + code)
    let long = EyeSums.words((0..<400).map { line("Something to read number \($0)", 0.1, Double($0) / 400) }, blocks: [], codes: [code])
    XCTAssertLessThanOrEqual(long.count, EyeSums.mostWords)
    XCTAssertTrue(long.hasSuffix(code))
  }
}
