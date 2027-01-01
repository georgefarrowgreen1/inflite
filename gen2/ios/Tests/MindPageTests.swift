import XCTest

/// Ask’s answer as it’s read and laid out: every sort of picture and block, where a day’s pins go, lines that never overshoot, and words that never move once they’ve come.
final class MindPageTests: XCTestCase {
  private func mind(_ json: String) throws -> MindPart {
    let paper = try JSONDecoder().decode(Paper.self, from: Data(#"{"at":"/ask","title":"Ask","look":"full","parts":[{"id":"mind","k":"mind",\#(json)}]}"#.utf8))
    return try XCTUnwrap(paper.mind)
  }
  private func pin(_ id: String, _ at: Double, _ kind: MindPin.Kind? = nil) -> MindPin { MindPin(id: id, at: at, time: "", glyph: "bike", face: nil, kind: kind) }

  // MARK: - What’s said

  func testAnAnswerIsRead() throws {
    let its = try mind(
      #""state":"made","asked":"Can I still get my long ride in?","title":"Yes, if you’re out by 7:20","says":"You’d meet Ada’s train.","writing":true,"undo":"undo:1","first":true,"openers":[{"id":"o","label":"What’s next?"}],"picture":{"p":"day","pins":[{"id":"ride","at":7.33,"time":"7:20","glyph":"bike","is":"new"},{"id":"ride","at":10,"time":"10:00","glyph":"bike","is":"was"}],"wet":[[13,21]],"wetSaid":"Rain","up":6.2,"down":19.1,"says":"Saturday"},"blocks":[{"id":"r","b":"rows","items":[{"id":"1","time":"7:20","title":"Long ride","new":true}]}],"pill":{"keep":{"id":"keep","label":"Keep it"},"drop":"drop","field":"say"}"#)
    XCTAssertEqual(its.state, .made)
    XCTAssertTrue(its.writing && its.first)
    XCTAssertEqual(its.pill.keep?.label, "Keep it")
    XCTAssertEqual(its.openers.count, 1)
    guard case .day(let day) = its.picture else { return XCTFail("no day") }
    XCTAssertEqual(day.pins.map(\.key), ["ride", "ride was"])
    XCTAssertEqual(day.wet, [[13, 21]])
    XCTAssertEqual(MindSums.ground(its, isLake: true), .lake)
    XCTAssertFalse(its.hidesLake)
  }

  func testEveryPictureIsRead() throws {
    let all: [(String, String, MindSums.Ground)] = [
      ("day", #""pins":[],"up":6,"down":18"#, .lake), ("line", #""points":[0,1],"was":[0,0.5],"now":0.4,"dip":[0.2,0.6],"flag":{"at":1,"label":"Fell Hundred"}"#, .sky(.day)),
      ("bars", #""items":[{"part":0.5,"ink":"base"},{"part":1,"ink":4,"missed":true,"label":"Mon"}],"flag":true"#, .sky(.dusk)), ("bars", #""items":[{"part":0.5,"ink":2}]"#, .sky(.day)),
      ("climb", #""heights":[0,0.4,1],"marks":[{"from":0,"to":1,"label":"11 min at 6%","hard":1}]"#, .sky(.night)),
      ("effort", #""bars":[0.4,null,0.6],"heart":[null,0.5,0.9],"marks":[{"at":2,"label":"171"}]"#, .sky(.red)),
      ("swap", #""a":{"day":"Today","glyph":"bike","title":"Hill repeats","on":true},"b":{"day":"Tomorrow","glyph":"moon","title":"Rest"}"#, .lake),
      ("ways", #""lines":[{"line":"_p~iF~ps|U_ulLnnqC","ink":1}],"at":[54.6,-3.13]"#, .map), ("photo", #""pic":"p1""#, .photo),
    ]
    for (kind, json, ground) in all {
      let its = try mind(#""state":"made","blocks":[],"pill":{},"picture":{"p":"\#(kind)","says":"What it shows",\#(json)}"#)
      XCTAssertEqual(its.picture?.kind, kind)
      XCTAssertEqual(its.picture?.says, "What it shows")
      XCTAssertEqual(MindSums.ground(its, isLake: true), ground, kind)
      XCTAssertEqual(its.hidesLake, ground != .lake)
    }
  }

  func testEveryBlockIsRead() throws {
    let its = try mind(
      #""state":"made","figure":"£1,960","pill":{},"blocks":[{"id":"1","b":"finds","items":[{"id":"a","glyph":"mail","tone":"sun","title":"Ada’s train is at 11:32","quote":true},{"id":"b","glyph":"rain","tone":"mauve","title":"Wet"}]},{"id":"2","b":"keys","items":[{"ink":"build","name":"Longer climbs"},{"ink":3,"day":"Sat","name":"Easy","end":"24 km"}]},{"id":"3","b":"blocks","says":"An hour","items":[{"wide":0.2,"high":0.4,"zone":2}]},{"id":"4","b":"figures","items":[{"value":"1 h","label":"long"}]},{"id":"5","b":"words","text":"So?","large":true},{"id":"6","b":"list","items":["One"],"ticks":true},{"id":"7","b":"table","heads":["Day"],"rows":[["Mon"]]},{"id":"8","b":"source","who":"Hollin Plumbing","lines":[{"text":"£1,840","lit":true}]},{"id":"9","b":"draft","to":"Ada","text":"Hi","via":"chat"},{"id":"10","b":"wrote","text":"A note"},{"id":"11","b":"chips","items":[{"id":"t","label":"Trains"}]},{"id":"12","b":"line","points":[0,1],"says":"Up"},{"id":"13","b":"rows","items":[]}]"#)
    XCTAssertEqual(its.blocks.map(\.id), (1...13).map(String.init))
    guard case .finds(let finds) = its.blocks[0].what, case .keys(let keys) = its.blocks[1].what else { return XCTFail("not in order") }
    // (a colour that’s new here is the usual one)
    XCTAssertEqual(finds[1].tone, .sun)
    XCTAssertEqual(keys.map(\.ink), [.phase(.build), .number(3)])
    XCTAssertEqual(MindSums.ground(its, isLake: false), .plain)
  }

  func testWhatANewerPageHasIsLeftOut() throws {
    let its = try mind(#""state":"made","title":"Yes","picture":{"p":"globe","says":"x"},"blocks":[{"id":"1","b":"hologram"},{"id":"2","b":"words","text":"Still here"}],"openers":[{"id":"x"}],"pill":{"words":"Go on","press":"go"}"#)
    XCTAssertNil(its.picture)
    XCTAssertEqual(its.blocks.map(\.id), ["2"])
    XCTAssertEqual(its.openers, [])
  }

  /// Those that are made up for the pictures: nothing in them is left out, and each has the ground it was drawn on.
  func testTheMadeUpAnswersAreRead() throws {
    let all: [(String, MindSums.Ground)] = [
      ("hear", .lake), ("look", .lake), ("day", .lake), ("again", .lake), ("photo", .photo), ("mail", .plain), ("trip", .map), ("first", .lake), ("plan", .sky(.dusk)), ("life", .sky(.day)), ("session", .sky(.night)),
      ("after", .sky(.red)), ("back", .sky(.day)), ("wrote", .plain), ("table", .plain), ("ready", .lake), ("done", .lake), ("held", .lake),
    ]
    for (name, ground) in all {
      let at = try XCTUnwrap(Bundle(for: MindPageTests.self).url(forResource: "paper-mind-\(name)", withExtension: "json"), name)
      let data = try Data(contentsOf: at), paper = try JSONDecoder().decode(Paper.self, from: data)
      let its = try XCTUnwrap(paper.mind, name)
      let raw = try XCTUnwrap(((JSONSerialization.jsonObject(with: data) as? [String: Any])?["parts"] as? [[String: Any]])?.first { $0["k"] as? String == "mind" }, name)
      XCTAssertEqual(its.blocks.count, (raw["blocks"] as? [Any])?.count, name)
      XCTAssertEqual(its.picture == nil, raw["picture"] == nil, name)
      XCTAssertEqual(Set(its.blocks.map(\.id)).count, its.blocks.count, name)
      XCTAssertEqual(MindSums.ground(its, isLake: paper.look == .full), ground, name)
    }
  }

  // MARK: - The day

  func testTheArcIsHighestInTheMiddleOfTheDay() {
    let arc = MindArc(hours: [7.33, 19.5], up: 6.4, down: 19, wide: 360, rise: 92)
    XCTAssertEqual(arc.x(arc.first), 0)
    XCTAssertEqual(arc.x(arc.last), 360)
    XCTAssertEqual(arc.y(12.7), 0, accuracy: 0.0001)
    XCTAssertEqual(max(arc.y(arc.first), arc.y(arc.last)), 92, accuracy: 0.0001)
    XCTAssertEqual(arc.hour(x: arc.x(14)), 14, accuracy: 0.0001)
    XCTAssertEqual(arc.x(-3), 0)
    XCTAssertEqual(arc.x(.nan), 0)
  }
  func testAnEarlyStartAndALateNightAreOnIt() {
    let arc = MindArc(hours: [3, 23.5], up: 6, down: 18, wide: 300, rise: 80)
    XCTAssertGreaterThan(arc.x(3), 0)
    XCTAssertLessThan(arc.x(23.5), 300)
    // (somewhere the sun doesn’t set)
    XCTAssertEqual(MindArc(hours: [], up: 0, down: 0, wide: 300, rise: 80).noon, 12.7)
  }
  func testPinsMakeRoomForTheOneItsAbout() {
    let arc = MindArc(hours: [], up: 6.4, down: 19, wide: 360, rise: 92)
    let places = arc.places([pin("a", 10), pin("b", 10.5, .found), pin("c", 15)])
    let x = Dictionary(uniqueKeysWithValues: places.map { ($0.key, arc.x($0.hour)) })
    XCTAssertGreaterThanOrEqual(x["b"]! - x["a"]!, 39.99)
    XCTAssertLessThan(abs(x["b"]! - arc.x(10.5)), abs(x["a"]! - arc.x(10)))
    XCTAssertEqual(x["c"]!, arc.x(15), accuracy: 0.01)
  }
  func testTooManyPinsKeepsTheOneItsAbout() {
    let arc = MindArc(hours: [], up: 6, down: 19, wide: 360, rise: 92)
    let places = arc.places((0..<20).map { pin("p\($0)", 6 + Double($0) * 0.6) } + [pin("lit", 20, .new), pin("lit", 21, .was)])
    XCTAssertEqual(places.count, 10)
    XCTAssertTrue(places.contains { $0.key == "lit" } && places.contains { $0.key == "lit was" })
    XCTAssertTrue(places.allSatisfy { arc.x($0.hour) >= 0 && arc.x($0.hour) <= 360 })
  }
  func testAPinSetsOutFromWhereItWas() {
    let pins = [pin("ride", 7.33, .new), pin("ride", 10, .was)]
    XCTAssertEqual(MindArc.from(pins[0], among: pins, last: [:]), 10)
    XCTAssertEqual(MindArc.from(pins[0], among: pins, last: ["ride": 8]), 8)
    XCTAssertEqual(MindArc.from(pins[1], among: pins, last: [:]), 10)
  }
  func testTheRainFollowsTheArc() {
    let arc = MindArc(hours: [], up: 6, down: 19, wide: 360, rise: 92), way = arc.way(from: 13, to: 21)
    XCTAssertEqual(way.first!.x, arc.x(13), accuracy: 0.001)
    XCTAssertEqual(way.last!.y, arc.y(21), accuracy: 0.001)
    XCTAssertTrue(arc.way(from: 9, to: 9).isEmpty)
  }

  func testTheRainIsSaidClearOfThePins() {
    let arc = MindArc(hours: [], up: 8.3, down: 15.9, wide: 360, rise: 92), size = (wide: 44.0, tall: 21.0)
    func covers(_ at: (x: Double, y: Double), _ pins: [MindPin]) -> Bool {
      arc.places(pins).contains { place in
        abs(arc.x(place.hour) - at.x) < size.wide / 2 + 15 && abs(arc.y(place.hour) - at.y) < size.tall / 2 + 15
      }
    }
    // (with nothing there, it’s where it’s always been)
    let alone = arc.words(from: 13, to: 20, size: size, pins: [])
    XCTAssertEqual(alone.x, arc.x(13 + 7 * 0.38) + 8, accuracy: 0.01)
    XCTAssertEqual(alone.y, arc.y(13 + 7 * 0.38) - 28, accuracy: 0.01)
    for hour in stride(from: 6.0, through: 21, by: 0.5) {
      for kind in [nil, .new, .found] as [MindPin.Kind?] {
        let pins = [pin("a", hour, kind), pin("b", hour + 2), pin("c", 12)]
        for wet in [(13.0, 20.0), (9, 11), (15, 15.5), (0, 24)] {
          let at = arc.words(from: wet.0, to: wet.1, size: size, pins: pins)
          XCTAssertFalse(covers(at, pins), "\(hour) \(wet)")
          XCTAssertTrue(at.x >= size.wide / 2 && at.x <= 360 - size.wide / 2 && at.y >= size.tall / 2 - 72.01, "\(hour) \(wet)")
        }
      }
    }
  }

  // MARK: - Lines, bars and pieces

  func testALineGoesThroughItsPointsAndNeverPastThem() {
    let values = [0.1, 0.1, 0.8, 0.4, 0.95], curve = MindCurve(values)
    for (i, value) in values.enumerated() { XCTAssertEqual(curve.at(place: Double(i)), value, accuracy: 0.0001) }
    for step in 0...100 {
      let p = Double(step) / 25, i = min(3, Int(p)), low = min(values[i], values[i + 1]), high = max(values[i], values[i + 1])
      XCTAssertGreaterThanOrEqual(curve.at(place: p), low - 0.0001)
      XCTAssertLessThanOrEqual(curve.at(place: p), high + 0.0001)
    }
    XCTAssertEqual(MindCurve([]).at(0.5), 0)
    XCTAssertEqual(MindCurve([0.4]).at(0.5), 0.4)
    XCTAssertEqual(MindCurve([.nan, 2]).values, [0, 1])
  }
  func testBarsFitWithTheirFlag() {
    for (count, flag) in [(1, false), (19, true), (31, false), (90, true)] {
      let its = MindSums.bars(count, wide: 361, flag: flag)
      XCTAssertEqual(its.starts.count, count)
      XCTAssertGreaterThanOrEqual(its.starts[0], 0)
      XCTAssertLessThanOrEqual(its.starts[count - 1] + its.wide, 361)
    }
    XCTAssertEqual(MindSums.bars(0, wide: 300, flag: true).starts, [])
  }
  func testPiecesFillTheRoom() {
    let its = MindSums.pieces([0.2, 0.3, 0.5], wide: 320, gap: 4)
    XCTAssertEqual(its.last!.x + its.last!.wide, 320, accuracy: 0.001)
    XCTAssertTrue(MindSums.pieces([0, 0], wide: 320, gap: 4).isEmpty)
  }
  func testWhatsAtTheFoot() throws {
    func foot(_ json: String, hears: Bool = false) throws -> MindFoot { MindFoot.of(try JSONDecoder().decode(MindPart.self, from: Data(json.utf8)), hears: hears) }
    XCTAssertEqual(MindFoot.of(nil, hears: false), .places)
    XCTAssertEqual(MindFoot.of(nil, hears: true), .hears)
    XCTAssertEqual(try foot(#"{"state":"ready","blocks":[],"pill":{"field":"say"}}"#), .places)
    XCTAssertEqual(try foot(#"{"state":"look","blocks":[],"pill":{"words":"Looking at Saturday","press":"stop","busy":true}}"#), .busy("Looking at Saturday", press: "stop"))
    XCTAssertEqual(try foot(#"{"state":"made","blocks":[],"pill":{"words":"Writing it down","busy":true}}"#), .busy("Writing it down", press: nil))
    XCTAssertEqual(try foot(#"{"state":"made","blocks":[],"pill":{"keep":{"id":"keep","label":"Keep it"},"drop":"drop"}}"#), .drop("drop"))
    XCTAssertEqual(try foot(#"{"state":"done","blocks":[],"pill":{"words":"Tell Ada","press":"next:0"}}"#), .next("Tell Ada", press: "next:0"))
    XCTAssertEqual(try foot(#"{"state":"made","blocks":[],"pill":{}}"#), .asks)
    XCTAssertTrue(MindFoot.isSmall(.drop("drop"), keeps: true))
    XCTAssertFalse(MindFoot.isSmall(.hears, keeps: true) || MindFoot.isSmall(.asks, keeps: false))
  }

  /// What’s said aloud once they’ve said yes: that it’s being done, and why it wasn’t.
  func testWhatWasntKeptSaysWhy() throws {
    func part(_ json: String) throws -> MindPart { try JSONDecoder().decode(MindPart.self, from: Data(json.utf8)) }
    let keeping = try part(#"{"state":"made","blocks":[],"pill":{"words":"Doing that now","busy":true}}"#)
    let writing = try part(#"{"state":"made","blocks":[],"pill":{"words":"Writing it down","press":"stop","busy":true}}"#)
    let failed = try part(#"{"state":"made","title":"Yes","blocks":[{"id":"wrong","b":"words","text":"That time’s gone"}],"pill":{}}"#)
    XCTAssertTrue(keeping.isKeeping)
    XCTAssertFalse(writing.isKeeping || failed.isKeeping)
    XCTAssertNil(keeping.missed)
    XCTAssertEqual(failed.missed, "That time’s gone")
  }

  func testAPlaceIsAPartOrAPoint() {
    XCTAssertEqual(MindSums.along(0.3, of: 96, among: [0.3, 0.93]), 0.3)
    XCTAssertEqual(MindSums.along(36, of: 41, among: [8, 36]), 0.9)
    XCTAssertEqual(MindSums.along(1, of: 41, among: [1, 36]), 0.025)
    XCTAssertEqual(MindSums.along(.nan, of: 4, among: []), 0)
  }
  func testATableIsAsWideAsItsWords() {
    let heads = ["Shop", "Price", "Ready"], rows = [["Northside Cycles", "£64", "Saturday"], ["Nolan’s", "£95", "Tuesday"]]
    let wide = MindSums.columns(heads, rows, letter: 9, most: 220, gap: 16, room: 361), narrow = MindSums.columns(heads, rows, letter: 9, most: 220, gap: 16, room: 200)
    XCTAssertTrue(wide.fits)
    XCTAssertEqual(wide.wides.reduce(0, +) + 32, 361, accuracy: 0.001)
    XCTAssertFalse(narrow.fits)
    // (four of them, on an ordinary phone at an ordinary size)
    let four = MindSums.columns(heads + ["Away"], rows.map { $0 + ["11 km"] }, letter: 8.6, most: 230, gap: 14, room: 361)
    XCTAssertTrue(four.fits)
    XCTAssertEqual(MindSums.columns([], [], letter: 9, most: 220, gap: 16, room: 361).wides, [])
    XCTAssertTrue(MindSums.isFigures(rows, 1))
    XCTAssertFalse(MindSums.isFigures(rows, 0) || MindSums.isFigures(rows, 2))
  }
  func testAFigureIsAnAnswerByItself() {
    XCTAssertTrue(["£1,960", "58 km", "7:20"].allSatisfy(MindSums.isFigure))
    XCTAssertFalse(["Eight works", "20 to 23 May, 262 km", "Yes"].contains(where: MindSums.isFigure))
  }
  func testATitleThatsOnlyBegunIsntAFigure() {
    // (“20” of “20 to 23 May, 262 km” was written as large as a price, and then shrank)
    XCTAssertNil(MindSums.big(figure: nil, title: "20", writing: true))
    XCTAssertEqual(MindSums.big(figure: "£1,960", title: "£1,960", writing: true), "£1,960")
    XCTAssertEqual(MindSums.big(figure: nil, title: "58 km", writing: false), "58 km")
    XCTAssertNil(MindSums.big(figure: nil, title: "20 to 23 May, 262 km", writing: false))
  }
  func testWhatWasFoundIsntWhatsBeingWritten() throws {
    let found = #"{"id":"finds","b":"finds","items":[{"id":"f","glyph":"train","tone":"go","title":"Ada’s train"}]}"#
    XCTAssertNil(MindSums.written(try mind(#""state":"made","writing":true,"blocks":[\#(found)],"pill":{}"#).blocks))
    XCTAssertEqual(MindSums.written(try mind(#""state":"made","writing":true,"blocks":[{"id":"w","b":"words","text":"You"},\#(found)],"pill":{}"#).blocks), "w")
  }
  func testAColumnGrowsWithTheLettersAndNeverPastThePage() {
    XCTAssertEqual(MindSums.widest(letter: 8.6, room: 345), 230)
    XCTAssertEqual(MindSums.widest(letter: 20, room: 345), 280)
    XCTAssertEqual(MindSums.widest(letter: 30, room: 345), 345)
  }
  func testAMapIsClearOfWhatsOverIt() {
    let its = MindSums.seen(x: 1000, y: 2000, wide: 300, high: 900, in: (393, 360), side: 24, top: 110, foot: 60)
    let scale = its.wide / 393
    XCTAssertGreaterThanOrEqual((2000 - its.y) / scale, 109.99)
    XCTAssertLessThanOrEqual((2900 - its.y) / scale, 300.01)
    XCTAssertEqual(its.x + its.wide / 2, 1150, accuracy: 0.001)
  }
  func testAHeartThatDropsOutIsInStretches() {
    let runs = MindBeats.runs([nil, 0.4, 0.5, nil, nil, 0.7])
    XCTAssertEqual(runs.map(\.from), [1, 5])
    XCTAssertEqual(runs[0].values, [0.4, 0.5])
    XCTAssertEqual(MindBeats.near([nil, 0.4, 0.5, nil], 3), 0.5)
    XCTAssertNil(MindBeats.near([nil, nil], 0))
    // (over the bars, from one end of its own room to the other, and level where it hardly moved)
    let raised = MindBeats.raised([0.3, nil, 0.7, 0.5]).map { $0.map { ($0 * 100).rounded() / 100 } }
    XCTAssertEqual(raised, [0.34, nil, 0.96, 0.65])
    XCTAssertEqual(MindBeats.raised([0.5, 0.5]), [0.65, 0.65])
    // (a figure’s over the top of the line about there)
    let beats: [Double?] = (0..<48).map { (i: Int) -> Double? in i == 20 ? 0.9 : i == 40 ? 0.95 : 0.4 }
    XCTAssertEqual(MindBeats.top(beats, 18), 20)
    XCTAssertEqual(MindBeats.top(beats, 30), 30)
    XCTAssertNil(MindBeats.top([nil, nil], 0))
  }

  // MARK: - Words

  func testAWordComesOnceItsWhole() {
    XCTAssertEqual(MindWord.split("You’d meet Ad", writing: true).map(\.text), ["You’d", "meet"])
    XCTAssertEqual(MindWord.split("You’d meet Ada", writing: false).map(\.text), ["You’d", "meet", "Ada"])
    XCTAssertEqual(MindWord.split("One.\n\nTwo\nthree").map(\.breaks), [0, 2, 1])
    XCTAssertEqual(MindWord.split("  \n "), [])
    // (what’s been written keeps who it is as more comes)
    XCTAssertEqual(Array(MindWord.split("a b c d").prefix(2)), MindWord.split("a b c", writing: true))
  }
  func testALongOneIsDrawnByItsParagraphs() {
    let its = MindWord.stretches("One two.\n\nThree.\nFour. \n\n\n")
    XCTAssertEqual(its.map(\.text), ["One two.", "Three.", "Four."])
    XCTAssertEqual(its.map(\.breaks), [0, 2, 1])
    XCTAssertEqual(MindWord.stretches(" \n"), [])
  }
  func testMoreWordsNeverMoveTheOnesBefore() {
    let all: [MindFlow.Size] = (0..<60).map { (i: Int) -> MindFlow.Size in
      let wide: Int = 20 + (i * 37) % 70
      return MindFlow.Size(wide: Double(wide), high: 22, breaks: i == 30 ? 2 : 0)
    }
    let whole = MindFlow(all, room: 340, space: 5, line: 3, paragraph: 12)
    for count in 1...60 {
      let some = MindFlow(Array(all.prefix(count)), room: 340, space: 5, line: 3, paragraph: 12)
      for i in 0..<count {
        XCTAssertEqual(some.spots[i].x, whole.spots[i].x)
        XCTAssertEqual(some.spots[i].y, whole.spots[i].y)
      }
    }
    XCTAssertLessThanOrEqual(whole.wide, 340.5)
    XCTAssertEqual(MindFlow([], room: 340, space: 5, line: 3, paragraph: 12).high, 0)
  }
  func testWordsComeOneAfterAnotherAndNoneWaitsLong() {
    var pace = MindTurns()
    XCTAssertEqual(pace.wait(0, of: 3, now: 10), 0)
    XCTAssertEqual(pace.wait(2, of: 3, now: 10), 0.09, accuracy: 0.0001)
    XCTAssertEqual(pace.wait(1, of: 3, now: 10), 0.045, accuracy: 0.0001)
    // (one that’s written a while later comes at once)
    XCTAssertEqual(pace.wait(3, of: 4, now: 20), 0)
    var many = MindTurns()
    XCTAssertLessThanOrEqual(many.wait(399, of: 400, now: 0), 1.8)
  }

  // MARK: - Talking to it

  func testSlidingAwayAndSayingNothing() {
    XCTAssertFalse(MindHold.isAway(-40, -40))
    XCTAssertTrue(MindHold.isAway(-80, -80))
    XCTAssertFalse(MindHold.said(" … "))
    XCTAssertTrue(MindHold.said("Hi"))
    XCTAssertEqual(MindHold.next(said: false, quiet: 3), .goesOn)
    XCTAssertEqual(MindHold.next(said: false, quiet: 8), .asks, "what they said may still be being worked out")
    XCTAssertEqual(MindHold.next(said: true, quiet: 1), .goesOn)
    XCTAssertEqual(MindHold.next(said: true, quiet: 2.5), .asks)
  }
  func testLettingGoAsksWhetherOrNotTheWordsHaveCome() {
    XCTAssertEqual(MindHold.left(isAway: false, isCancelled: false, isStarting: false), .asks)
    XCTAssertEqual(MindHold.left(isAway: true, isCancelled: false, isStarting: false), .stops)
    XCTAssertEqual(MindHold.left(isAway: true, isCancelled: false, isStarting: true), .stops)
    XCTAssertEqual(MindHold.left(isAway: false, isCancelled: true, isStarting: false), .stops, "the phone took the finger")
    XCTAssertEqual(MindHold.left(isAway: false, isCancelled: true, isStarting: true), .waits, "iOS is asking whether it may listen")
  }

  func testAHillsWordsStayOnThePageAndClearOfIt() {
    let wide = 393.0, curve = MindCurve([0, 0.24, 0.45, 0.6, 0.76, 0.88, 1]), hill = { (x: Double) in 190 * (1 - curve.at(x / wide)) }
    let ends = [0.12, 0.4].map { (x: $0 * wide, y: hill($0 * wide)) }, sizes = [(wide: 89.0, high: 18.0), (wide: 85.0, high: 18.0)]
    let its = MindSums.labels(ends, sizes: sizes, top: -60, hill: hill)
    XCTAssertEqual(its[0].x, 16, "it would have begun off the side")
    for x in stride(from: its[0].x, through: its[0].x + 89, by: 2) { XCTAssertLessThan(its[0].y + 18, hill(x)) }
    XCTAssertGreaterThanOrEqual(abs(its[0].y - its[1].y), 18, "nor on the other’s")
    let beside = MindSums.labels([ends[0], (x: ends[1].x, y: its[0].y + 40)], sizes: sizes, top: -60, hill: hill)
    XCTAssertEqual(beside[1].y, its[0].y + 8, accuracy: 0.001)
    XCTAssertEqual(beside[0].y, beside[1].y - 20, accuracy: 0.001, "lifted over it, where they’d meet")
    XCTAssertEqual(its[1].x, ends[1].x - 95, accuracy: 0.001, "one with room is where it was")
    XCTAssertEqual(its[1].y, ends[1].y - 32, accuracy: 0.001)
    XCTAssertEqual(MindSums.labels([(x: 200, y: 4)], sizes: [(wide: 80, high: 18)], top: -20, hill: hill)[0].y, -20, "never over the top")
    XCTAssertTrue(MindSums.labels([], sizes: [], top: 0, hill: hill).isEmpty)
  }

  func testWhatsHeardIsInTwo() {
    let its = MindHold.parts("Can I still get", settled: 5)
    XCTAssertEqual(its.settled + "|" + its.rest, "Can I| still get")
    XCTAssertEqual(MindHold.parts("Hi", settled: 90).settled, "Hi")
    XCTAssertEqual(MindHold.parts("Hi", settled: -1).rest, "Hi")
  }
  func testTheVoiceIsAlwaysAsManyBars() {
    XCTAssertEqual(MindHold.bars([], count: 24).count, 24)
    let its = MindHold.bars(Array(repeating: 1, count: 28), count: 24)
    XCTAssertEqual(its.count, 24)
    XCTAssertEqual(its.max()!, 1)
    XCTAssertGreaterThan(its[12], its[0])
    XCTAssertGreaterThan(MindHold.bars([.nan], count: 3).min()!, 0)
  }
}
