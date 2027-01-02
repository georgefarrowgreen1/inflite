import XCTest

/// Library’s seven pages: read whole, one lost by itself, and what its pictures are worked out from.
final class ShelfTests: XCTestCase {
  // MARK: A trip

  private let sides = [0, 0.5, 1, 1, 1, 1.0], gaps = [48, 48, 96, 80, 49, 44.0]

  func testATripGoesAcrossOnlyWhenTheyTravel() throws {
    let way = ShelfLines.way(sides: sides, gaps: gaps, end: 0)
    XCTAssertEqual(way.stops, [34, 82, 130, 226, 306, 355])
    XCTAssertEqual(way.turns, [.init(0, 34), .init(1, 130), .init(1, 226), .init(1, 306), .init(1, 355), .init(0, 399)])
    XCTAssertEqual(way.side(at: 82), 0.5, accuracy: 0.001, "the change is on the line, half-way over")
    XCTAssertEqual(way.side(at: 200), 1)
    XCTAssertEqual(way.side(at: 0), 0)
    XCTAssertEqual(way.side(at: 900), 0)
    XCTAssertEqual(try XCTUnwrap(way.now(after: 2, part: 0.5)), 178, accuracy: 0.001)
    XCTAssertEqual(try XCTUnwrap(way.now(after: 5, part: 1)), 399, accuracy: 0.001)
    XCTAssertNil(way.now(after: 6, part: 0))
  }
  func testLargerWordsHaveTheRoomTheyWant() {
    let way = ShelfLines.way(sides: sides, gaps: gaps, end: 0, least: [120, 60, 60, 60, 60, 60])
    XCTAssertEqual(way.stops, [34, 154, 214, 310, 390, 450])
    XCTAssertEqual(way.foot, 494, "there’s nothing under the last for it to run into")
  }
  func testTheSmallTripIsTheSameOne() {
    let road = ShelfLines.road(ShelfLines.way(sides: sides, gaps: gaps, end: 0))
    XCTAssertEqual(road.map(\.x), [7, 31, 31, 7])
    XCTAssertEqual(road.first?.y, 4.5)
    XCTAssertEqual(road.last?.y ?? 0, 32, accuracy: 0.001)
    // nothing booked: straight down, and so is a stay with no way there
    XCTAssertEqual(ShelfLines.road(ShelfLines.way(sides: [], gaps: [], end: nil)).map(\.x), [19, 19])
    XCTAssertEqual(ShelfLines.road(ShelfLines.way(sides: [1, 1], gaps: [80, 0], end: nil)).map(\.x), [19, 19])
    // somewhere, home, and somewhere again: three turns at most, and it still ends where it ends
    let long = ShelfLines.road(ShelfLines.way(sides: [0, 1, 1, 0, 0, 1], gaps: [48, 80, 48, 80, 48, 44], end: 0))
    XCTAssertLessThanOrEqual(long.count, 5)
    XCTAssertEqual(long.last?.x, 7)
  }

  // MARK: The rest

  func testANotesOwnWordsAreItsMarks() {
    let all = ShelfLines.marks(name: "Kitchen, second go", words: "Move the sink under the window, and ask about the worktop.")
    XCTAssertEqual(all.count, 3)
    XCTAssertTrue(all.allSatisfy { !$0.isEmpty && $0.count <= 3 && $0.reduce(0, +) + Double($0.count - 1) * 3 <= 38 })
    XCTAssertEqual(ShelfLines.marks(name: "", words: ""), [[], [], []])
    XCTAssertEqual(ShelfLines.marks(name: String(repeating: "a", count: 90), words: "")[0], [38])
  }
  func testTheNextBillIsClearOfToday() {
    XCTAssertEqual(ShelfLines.bill(0.867, today: 24.85), 34.9, accuracy: 0.01)
    XCTAssertEqual(ShelfLines.bill(1, today: 4), 35.5)
    XCTAssertEqual(ShelfLines.bill(1, today: 35), 35.6, "never off the end")
  }
  func testTheFacesFit() {
    for count in 1...5 {
      for quiet in [true, false] {
        let its = ShelfLines.faces(count, isQuiet: quiet, room: 342), wide = its.first + Double(count - 1) * (its.rest + its.gap)
        XCTAssertLessThanOrEqual(wide, 342 - (quiet ? 0 : 30), "\(count)")
      }
    }
  }
  func testTheCoversAreGoneThrough() {
    XCTAssertEqual(ShelfLines.through(-120, from: 0, count: 3), 1)
    XCTAssertGreaterThan(ShelfLines.through(400, from: 0, count: 3), -0.6)
    XCTAssertLessThan(ShelfLines.through(-900, from: 2, count: 3), 2.6)
    XCTAssertEqual(ShelfLines.cover(0).wide, 194)
    XCTAssertEqual(ShelfLines.cover(1).x, 106)
    XCTAssertEqual(ShelfLines.cover(0.5).tall, 244)
    XCTAssertLessThan(ShelfLines.cover(-1).x + 194, 0, "what’s been passed is gone")
    XCTAssertGreaterThan(ShelfLines.cover(6).x, 500)
  }

  // MARK: What’s read

  private func paper(_ parts: String) throws -> Paper { try JSONDecoder().decode(Paper.self, from: Data(#"{"at":"/library","title":"Library","look":"plain","parts":[\#(parts)]}"#.utf8)) }
  private let add = #""add":{"id":"add","label":"Add","glyph":"plus","acts":[{"id":"add:note","label":"Note"}]}"#

  func testOneThatCantBeReadIsLostByItselfAndKeepsItsPlace() throws {
    let its = try paper(#"{"id":"all","k":"shelfAll","label":"All","says":"All","waits":true,\#(add)},{"id":"money","k":"shelfMoney","label":"Money","says":"Money","got":{"value":4},\#(add)},{"id":"notes","k":"shelfNotes","label":"Notes","says":"Notes","none":{"title":"No notes yet"},\#(add)}"#)
    XCTAssertEqual(its.shelfIds, [.all, .money, .notes])
    XCTAssertEqual(Set(its.shelf.keys), [.all, .notes])
    XCTAssertTrue(its.shelfNotes.isEmpty)
    XCTAssertTrue(its.fits.isEmpty)
    // (there has to be something for + to offer, and one of the three there may be)
    let odd = try paper(#"{"id":"all","k":"shelfAll","label":"All","says":"All","waits":true,\#(add)},{"id":"notes","k":"shelfNotes","label":"Notes","says":"Notes","none":{"title":"No notes yet"}},{"id":"lists","k":"shelfLists","label":"Lists","says":"Lists",\#(add)}"#)
    XCTAssertEqual(Set(odd.shelf.keys), [.all])
    XCTAssertEqual(odd.shelfIds, [.all, .notes, .lists])
  }

  // MARK: What Money has more of

  private let purse: [String: String] = [
    "dates": #"["30 November","1 December"]"#,
    "sorts": #"[{"id":"food","ink":0.33,"value":"£28","says":"on food","about":"£28 on food","days":[0.5],"at":["£28 by 30 November"],"was":[0.2,1],"wasName":"November","rows":[{"id":"itm_a","title":"Market","when":"Yesterday","amount":"£28"}]},{"id":"other","value":"£4","says":"on everything else","about":"£4 on everything else","days":[0,0.1],"at":["£0","£4"],"rows":[]}]"#,
    "try": #"{"act":"Try a cost","days":["22 December"],"from":0,"costs":[{"cost":"£120","day":"£27","says":"a day, if you spend £120","is":"just","end":-0.2,"title":"Just about. £28 a day is usual.","wait":true}],"wait":"Wait until payday.","or":"Payday’s the 31st.","acts":[{"id":"try:remind","label":"Remind me then"},{"id":"try:no","label":"Never mind"}]}"#,
    "year": #"{"value":"£1,750","says":"kept this year so far","about":"£1,750 kept","now":1,"row":{"title":"The year","text":"£1,750 kept so far"},"back":"Back to December","months":[{"id":"2026-11","short":"N","part":null,"title":"November","text":"Nothing seen"},{"id":"2026-12","short":"D","part":-1,"title":"December","text":"Not over yet","going":true}]}"#,
    "offer": #"{"text":"When are you paid?","acts":[{"id":"payday","label":"Tell InFlite"}]}"#,
    "rows": #"[{"id":"payday","title":"Payday","text":"31 December"}]"#,
  ]
  private func money(_ more: String, space: String = "") throws -> ShelfPages {
    let days = #"[{"label":"30 November","value":"£32","part":1},{"label":"1 December","value":"£28","part":0.9}]"#, spent = #"[{"id":"food","label":"Food","value":"£28","part":0.9,"ink":0.33},{"id":"other","label":"Other","value":"£4","part":0.1}]"#
    let its = try paper(#"{"id":"money","k":"shelfMoney","label":"Money","says":"Money","got":{"value":"£412","says":"left","about":"£412 left","days":\#(days),"long":36,"bills":[],"spent":\#(spent)\#(more)},\#(add)},{"id":"files","k":"shelfFiles","label":"Files","says":"Files","got":{"items":[{"id":"a","title":"The lake","glyph":"picture","sort":"picture","href":"/file/a"}],"ends":[],"folders":[]\#(space)},\#(add)}"#)
    return ShelfPages(its.shelf)
  }
  private func more(_ changed: [String: String] = [:]) throws -> ShelfPurse? {
    let all = purse.merging(changed) { $1 }.map { #""\#($0)":\#($1)"# }.joined(separator: ",")
    return try XCTUnwrap(try money(#","more":{\#(all)}"#).money, "Money itself stays").more
  }

  func testMoneyIsReadWithWhatThereIsMoreOf() throws {
    let its = try XCTUnwrap(try more())
    XCTAssertEqual(its.dates.count, 2)
    XCTAssertEqual(its.sorts?.map(\.ink), [0.33, nil])
    XCTAssertEqual(its.try?.costs.first?.is, .just)
    XCTAssertEqual(its.year?.months.map(\.part), [nil, -1])
    XCTAssertEqual(its.offer?.acts.map(\.id), ["payday"])
    XCTAssertEqual(its.rows?.map(\.title), ["Payday"])
    XCTAssertNil(try XCTUnwrap(try money("").money).more, "an older page says nothing of it")
    XCTAssertNil(try XCTUnwrap(try money(#","more":7"#).money).more)
  }
  func testEachPartOfItIsLostByItself() throws {
    let wrong: [String: [String]] = [
      "sorts": [try XCTUnwrap(purse["sorts"]).replacingOccurrences(of: #""days":[0.5]"#, with: #""days":[0.5,0.6]"#), try XCTUnwrap(purse["sorts"]).replacingOccurrences(of: #""id":"food""#, with: #""id":"home""#), "{}"],
      "try": [try XCTUnwrap(purse["try"]).replacingOccurrences(of: #""from":0"#, with: #""from":1"#), try XCTUnwrap(purse["try"]).replacingOccurrences(of: #""end":-0.2"#, with: #""end":-2"#)],
      "year": [try XCTUnwrap(purse["year"]).replacingOccurrences(of: #""now":1"#, with: #""now":2"#), "[]"],
      "offer": [#"{"text":"When are you paid?","acts":[]}"#],
      "rows": ["4"],
      "dates": [#"["30 November"]"#, "{}"],
    ]
    for (part, all) in wrong {
      for one in all {
        let its = try XCTUnwrap(try more([part: one])), there = ["sorts": its.sorts != nil, "try": its.try != nil, "year": its.year != nil, "offer": its.offer != nil, "rows": its.rows != nil, "dates": !its.dates.isEmpty]
        XCTAssertEqual(there.filter { !$0.value }.map(\.key), [part], one)
      }
    }
    let odd = try XCTUnwrap(try more(["try": try XCTUnwrap(purse["try"]).replacingOccurrences(of: #""is":"just""#, with: #""is":"fine""#)]))
    XCTAssertEqual(odd.try?.costs.first?.is, .plain, "a word it doesn’t know is no verdict")
  }
  func testTheRoomFilesTakeIsLostByItself() throws {
    let two = #"{"id":"papers","label":"Papers","value":"210 MB","part":0.6},{"id":"photos","label":"Photos","value":"140 MB","part":0.4,"ink":0.33}"#
    XCTAssertEqual(try money("", space: #","space":{"value":"112 files","says":"350 MB of your 1 GB","sorts":[\#(two)]}"#).files?.space?.sorts?.count, 2)
    let odd = try XCTUnwrap(try money("", space: #","space":{"value":"112 files","says":"350 MB of your 1 GB","sorts":[]}"#).files)
    XCTAssertNil(odd.space)
    XCTAssertEqual(odd.items.count, 1)
  }
}
