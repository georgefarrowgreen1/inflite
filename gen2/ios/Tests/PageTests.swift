import XCTest

/// What the pages of their own work out: a route’s line and the flight along it, how a conversation’s laid out, and what’s left in the box.
final class PageTests: XCTestCase {
  /// Two kilometres east, then one north.
  private let bend = "__owH~bmA?krDkw@?"

  private func paper(_ name: String) throws -> Paper {
    let at = try XCTUnwrap(Bundle(for: PageTests.self).url(forResource: "paper-\(name)", withExtension: "json"), name)
    return try Paper.read(try JSONSerialization.jsonObject(with: Data(contentsOf: at)))
  }

  func testPapersAreAllDrawn() throws {
    for name in ["heart", "season", "routes", "route", "activity", "activity-all", "people", "person", "chat", "group", "chat-answer", "chat-held", "chat-long", "library", "note", "trip", "mail", "letter", "money", "settings", "fitness", "fitness-front", "fitness-done", "fitness-rest", "fits", "fits-done", "fits-rest", "fits-ill", "fits-noheart", "fits-nopower", "fits-norace", "fits-noplan", "fits-new", "fits-half", "shelf", "shelf-quiet", "shelf-first", "shelf-guest", "shelf-hidden", "shelf-locked", "shelf-sealed", "shelf-done", "shelf-away", "shelf-half", "shelf-plain", "shelf-few", "shelf-kept", "shelf-purse", "shelf-purse-plain", "shelf-purse-behind", "shelf-purse-waits", "shelf-purse-over", "shelf-purse-year", "shelf-purse-loose", "astra", "astra-ride", "ride-ready", "ride-on", "ride-turn", "ride-climb", "ride-session", "ride-push", "ride-paused", "ride-free", "ride-finished",
      "fit-plan", "workouts", "workout", "outings", "progress", "numbers", "races", "race", "gear", "shoes", "friends", "planner", "planner-through", "planner-empty", "planner-busy",
      "mail-new", "held", "company", "search", "file", "space", "bin", "rain", "chat-about", "welcome", "garage", "events", "event", "times", "second", "jobs", "job", "likes", "checked", "connections", "signing", "storage", "look", "lock", "add", "second-ride"] {
      let one = try paper(name)
      XCTAssertFalse(one.hasMore, name)
      XCTAssertEqual(Set(one.parts.map(\.id)).count, one.parts.count, name)
      let acts = one.parts.flatMap { part -> [Act] in
        switch part.what {
        case .acts(let a): return a.acts
        case .list(let l): return l.rows.flatMap { $0.acts ?? [] } + (l.end.map { [$0] } ?? [])
        default: return []
        }
      }
      XCTAssertLessThanOrEqual((acts + (one.acts ?? [])).filter { $0.kind == .go }.count, 1, name)
    }
  }

  func testPagesReadOffTheWebAreAllDrawn() throws {
    for name in ["read-month", "read-trip", "read-notices", "read-weather", "read-workout", "read-sheet", "read-menu", "read-write", "read-who", "read-chart", "read-garage", "read-add"] {
      let one = try paper(name)
      XCTAssertFalse(one.parts.isEmpty, name)
      func look(_ parts: [Part]) {
        for part in parts {
          XCTAssertNotEqual(part.what, .other, "\(name): \(part.id)")
          if case .fold(let f) = part.what { look(f.parts) }
          if case .card(let c) = part.what { look(c.parts) }
          if case .drawn(let d) = part.what {
            for shape in d.shapes { XCTAssertFalse(DrawnSums.moves(shape.d).isEmpty, "\(name): \(shape.d.prefix(40))") }
            for word in d.words { XCTAssertNotNil(DrawnSums.colour(word.ink), word.ink) }
          }
        }
      }
      look(one.parts)
    }
  }

  // MARK: What can’t be read

  /// A made-up page as the web would say it, with something changed.
  private func said(_ name: String, _ change: (inout [String: Any]) -> Void) throws -> [String: Any] {
    let at = try XCTUnwrap(Bundle(for: PageTests.self).url(forResource: "paper-\(name)", withExtension: "json"), name)
    var page = try XCTUnwrap(try JSONSerialization.jsonObject(with: Data(contentsOf: at)) as? [String: Any], name)
    change(&page)
    return page
  }
  private func page(_ parts: [[String: Any]], at: String = "/week", look: String = "plain", acts: [[String: Any]]? = nil) -> [String: Any] {
    var page: [String: Any] = ["at": at, "title": "21 to 27 December", "look": look, "parts": parts]
    if let acts { page["acts"] = acts }
    return page
  }
  /// Fitness’s seven, all in one paper: always all of them and in this order, nothing in one called what something in another is, and one button at most that stands out on each.
  func testFitnessIsSevenPages() throws {
    for name in ["fits", "fits-done", "fits-rest", "fits-ill", "fits-noheart", "fits-nopower", "fits-norace", "fits-noplan", "fits-new", "fits-half", "fits-kept", "fits-left"] {
      let one = try paper(name), seven = one.parts.compactMap { part -> FitsMore? in if case .fits(let p) = part.what { p } else { nil } }
      XCTAssertEqual(seven.map(\.id), FitsId.allCases, name)
      XCTAssertEqual(one.fits.count, 7, name)
      XCTAssertEqual(one.fitsNotes.count, one.parts.count - 7, name)
      let ids = one.parts.map(\.id) + seven.flatMap { ($0.now + $0.parts).map(\.id) }
      XCTAssertEqual(Set(ids).count, ids.count, name)
      for page in seven {
        XCTAssertFalse(page.label.isEmpty || page.says.isEmpty || page.title.isEmpty, name)
        XCTAssertLessThanOrEqual(goes(page), 1, "\(name) \(page.id)")
      }
    }
  }
  /// And Library’s, the same way: six of them for a guest, and never in another order.
  func testLibraryIsSevenPages() throws {
    for name in ["shelf", "shelf-quiet", "shelf-first", "shelf-guest", "shelf-hidden", "shelf-locked", "shelf-sealed", "shelf-done", "shelf-away", "shelf-half", "shelf-plain", "shelf-few", "shelf-kept", "shelf-purse", "shelf-purse-plain", "shelf-purse-behind", "shelf-purse-waits", "shelf-purse-over", "shelf-purse-year", "shelf-purse-loose"] {
      let one = try paper(name), all = one.parts.compactMap { part -> ShelfMore? in if case .shelf(let p) = part.what { p } else { nil } }
      XCTAssertEqual(all.map(\.id), name == "shelf-guest" ? ShelfId.allCases.filter { $0 != .mail } : ShelfId.allCases, name)
      XCTAssertEqual(one.shelfIds, all.map(\.id), name)
      XCTAssertEqual(one.shelf.count, all.count, name)
      XCTAssertEqual(one.shelfNotes.count, one.parts.count - all.count, name)
      XCTAssertTrue(one.fits.isEmpty, name)
      let ids = one.parts.map(\.id) + all.flatMap { $0.now.map(\.id) }
      XCTAssertEqual(Set(ids).count, ids.count, name)
      for page in all {
        XCTAssertFalse(page.label.isEmpty || page.says.isEmpty, name)
        XCTAssertFalse((page.add.acts ?? []).isEmpty, "\(name) \(page.id): + with nothing in it")
        XCTAssertLessThanOrEqual((page.asks ?? []).filter { $0.kind == .go }.count, 1, "\(name) \(page.id)")
      }
    }
  }
  func testOneOfLibrarysThatCantBeReadIsAllThatsLost() throws {
    let wrong: [(String, (inout [String: Any]) -> Void)] = [
      ("money", { $0["waits"] = true }), ("files", { $0["got"] = nil }), ("notes", { $0["add"] = nil }), ("lists", { page in self.got(&page) { $0["now"] = 9 } }), ("mail", { page in self.got(&page) { $0["faces"] = [] as [Any] } }),
      ("trips", { page in self.got(&page) { $0["now"] = ["after": 40, "part": 0.5] as [String: Any] } }),
    ]
    for (id, change) in wrong {
      let one = try Paper.read(try said("shelf") { page in
        page["parts"] = (page["parts"] as? [[String: Any]] ?? []).map { part in
          var part = part
          if part["id"] as? String == id { change(&part) }
          return part
        }
      })
      XCTAssertEqual(Set(ShelfId.allCases.map(\.rawValue)).subtracting(one.shelf.keys.map(\.rawValue)), [id])
      XCTAssertEqual(one.shelfIds, ShelfId.allCases, "it keeps its place")
      XCTAssertTrue(one.hasMore)
    }
  }
  /// As it’s kept to open on (`native.keep`): the same seven with nothing over them, where they rode only on its way, and every button a way to a page.
  func testFitnessAsItsKeptIsAllSevenAndOnlyLeadsSomewhere() throws {
    let whole = try paper("fits"), kept = try paper("fits-kept")
    XCTAssertEqual(kept.at, "/fitness")
    XCTAssertFalse(kept.hasMore, "all of it can be read")
    XCTAssertTrue(kept.fitsNotes.isEmpty)
    XCTAssertNotEqual(kept, whole)
    guard case .all(let all)? = kept.fits[.all], case .all(let its)? = whole.fits[.all], case .ride(let ride)? = kept.fits[.ride] else { return XCTFail("one can’t be read") }
    XCTAssertEqual(all.got?.title, its.got?.title)
    XCTAssertEqual(all.got?.week, its.got?.week)
    XCTAssertEqual(all.got?.next?.acts?.map(\.id), ["start"])
    if case .waits = ride.state {} else { XCTFail("a ride is a map of where they were") }
    var acts = all.got?.next?.acts ?? []
    for page in kept.fits.values {
      acts += page.asks ?? []
      for part in page.now + page.parts {
        if case .acts(let p) = part.what { acts += p.acts }
        if case .list(let p) = part.what { for row in p.rows { XCTAssertNotNil(row.href, row.id) } }
      }
    }
    for act in acts { XCTAssertNotNil(act.href, act.id) }
  }
  /// The same of Library: what notes, lists and files are called, in the places they’ll have, and nothing said of what’s in them; and the rest on its way.
  func testLibraryAsItsKeptIsAllSevenAndHasOnlyNames() throws {
    let whole = try paper("shelf"), kept = try paper("shelf-kept"), pages = ShelfPages(kept.shelf), its = ShelfPages(whole.shelf)
    XCTAssertEqual(kept.at, "/library")
    XCTAssertFalse(kept.hasMore, "all of it can be read")
    XCTAssertTrue(kept.shelfNotes.isEmpty)
    XCTAssertNil(kept.acts)
    let all = try XCTUnwrap(pages.all), files = try XCTUnwrap(pages.files), notes = try XCTUnwrap(pages.notes), lists = try XCTUnwrap(pages.lists)
    XCTAssertNil(all.head, "it isn’t known whether all’s quiet")
    XCTAssertNil(all.money)
    XCTAssertNil(all.acts)
    XCTAssertEqual(all.files, its.all?.files)
    XCTAssertEqual(files.items.map(\.id), its.files?.items.map(\.id))
    XCTAssertEqual(files.items.first?.when, "Yesterday")
    XCTAssertTrue(files.items.allSatisfy { $0.pic == nil && $0.is == nil } && files.ends.isEmpty && files.folders.isEmpty)
    XCTAssertTrue(notes.items.allSatisfy { $0.words == nil && $0.when == nil && $0.sealed == nil })
    XCTAssertTrue(notes.items.allSatisfy(\.isNamed))
    XCTAssertEqual(notes.items.first?.title, its.notes?.items.first?.title)
    XCTAssertEqual(lists.lists.map(\.title), its.lists?.lists.map(\.title))
    for one in lists.lists {
      XCTAssertFalse(one.isDone, "nor that it’s done")
      XCTAssertNil(ShelfRings.says(one, done: 0))
      XCTAssertNil(ShelfRings.left(one, done: 0))
      XCTAssertEqual(ShelfRings.aloud(one, done: 0), "\(one.title), what’s on it isn’t here yet", "neither empty nor done")
    }
    for id in [ShelfId.mail, .money, .trips] {
      let page = try XCTUnwrap(pages[id])
      XCTAssertFalse(page.isGot, id.rawValue)
      XCTAssertNil(page.asks, id.rawValue)
      XCTAssertEqual(page.says, "\(page.label), not here yet")
    }
    // (+ has the same on each, and the bar its places, as they will once it’s here)
    for id in ShelfId.allCases { XCTAssertEqual(pages[id]?.add, its[id]?.add, id.rawValue) }
    XCTAssertNil(ShelfPages(try paper("shelf-few").shelf).lists?.lists.first { $0.says == nil || $0.left == nil }, "a page itself always says")
    // (and no note on a page itself is only its name: one that says nothing has when)
    for name in ["shelf", "shelf-few", "shelf-sealed"] { XCTAssertNil(ShelfPages(try paper(name).shelf).notes?.items.first(where: \.isNamed), name) }
  }
  private func goes(_ page: FitsMore) -> Int {
    var acts: [Act] = []
    switch page {
    case .all(let p): acts += p.got?.next?.acts ?? []
    case .power(let p): acts += [p.got?.helps?.act].compactMap { $0 }
    default: break
    }
    for part in page.now + page.parts {
      switch part.what {
      case .acts(let a): acts += a.acts
      case .list(let l): acts += l.rows.flatMap { $0.acts ?? [] }
      default: break
      }
    }
    return acts.filter { $0.kind == .go }.count + (page.asks ?? []).filter { $0.kind == .go }.count
  }
  /// Whatever’s wrong with one of the seven, that page is all that’s lost, and a word that’s wrong inside it takes no other with it.
  func testOneOfTheSevenThatCantBeReadIsAllThatsLost() throws {
    let wrong: [(String, (inout [String: Any]) -> Void)] = [
      ("ready", { $0["waits"] = true }), ("ready", { $0["got"] = nil }), ("week", { $0["now"] = [["id": "x", "k": "say", "text": 4]] }),
      ("shape", { page in self.got(&page) { got in got["spans"] = (got["spans"] as? [[String: Any]] ?? []).map { $0.merging(["fit": [1, 2]]) { _, new in new } } } }),
      ("race", { page in self.got(&page) { $0["now"] = 400 } }), ("power", { page in self.got(&page) { $0["petals"] = [] as [Any] } }),
    ]
    for (id, change) in wrong {
      let one = try Paper.read(try said("fits") { page in
        page["parts"] = (page["parts"] as? [[String: Any]] ?? []).map { part in
          var part = part
          if part["id"] as? String == id { change(&part) }
          return part
        }
      })
      XCTAssertEqual(Set(FitsId.allCases.map(\.rawValue)).subtracting(one.fits.keys.map(\.rawValue)), [id])
      XCTAssertEqual(one.parts.map(\.id), FitsId.allCases.map(\.rawValue))
      XCTAssertTrue(one.hasMore)
    }
  }
  /// And a part inside one of them is left out by itself, as on any page, even where it’s the only one there: what’s drawn is still drawn. One that the page would mislead without takes that page.
  func testOnePartInsideOneOfTheSevenIsAllThatsLost() throws {
    let bad: [String: Any] = ["id": "late", "k": "acts", "acts": [["id": "x", "label": "Go", "kind": "leap"]]]
    let without: [String: Any] = ["id": "late", "k": "choose", "label": "How was it?", "on": 4]
    for (key, put) in [("now", [odd]), ("parts", [odd]), ("now", [bad]), ("parts", [bad]), ("now", [without]), ("parts", [good, bad])] {
      let one = try Paper.read(try said("fits") { page in
        page["parts"] = (page["parts"] as? [[String: Any]] ?? []).map { $0["id"] as? String == "shape" ? $0.merging([key: put]) { _, new in new } : $0 }
      })
      XCTAssertEqual(one.fits.count, 7, key)
      XCTAssertEqual(one.fits[.shape]?.isGot, true, key)
      let its = key == "now" ? one.fits[.shape]?.now : one.fits[.shape]?.parts
      XCTAssertEqual(its?.last?.what, .other, key)
      XCTAssertEqual(its?.count, put.count, key)
      XCTAssertTrue(one.hasMore, key)
    }
  }
  private func got(_ page: inout [String: Any], _ change: (inout [String: Any]) -> Void) {
    var got = page["got"] as? [String: Any] ?? [:]
    change(&got)
    page["got"] = got
  }
  private let good: [String: Any] = ["id": "days", "k": "list", "rows": [["id": "itm_1", "title": "Lunch with Priya"]]]
  /// A word this app hasn’t got, in a part it has.
  private let odd: [String: Any] = ["id": "late", "k": "list", "rows": [["id": "itm_2", "title": "Post the form", "tone": "glowing"]]]

  func testOnePartThatCantBeReadIsAllThatsLost() throws {
    for name in ["today", "week", "people", "library-front", "trip", "note", "fitness-front", "fits", "shelf", "held"] {
      let whole = try paper(name), last = whole.parts.count
      let one = try Paper.read(try said(name) { page in page["parts"] = (page["parts"] as? [Any] ?? []) + [self.odd] })
      XCTAssertEqual(one.parts.map(\.id), whole.parts.map(\.id) + ["late"], name)
      XCTAssertEqual(Array(one.parts.prefix(last)), whole.parts, name)
      XCTAssertEqual(one.parts.last?.what, .other, name)
      XCTAssertTrue(one.hasMore, name)
      XCTAssertFalse(whole.hasMore, name)
    }
    // (one with no name of its own still has one, for the page to tell it by)
    var nameless = odd
    nameless["id"] = nil
    XCTAssertEqual(try Paper.read(page([good, nameless])).parts.map(\.id), ["days", "lost:1"])
  }

  func testWhatsInsideAPartIsTriedByItselfToo() throws {
    let fold: [String: Any] = ["id": "more", "k": "fold", "label": "More", "open": true, "press": "fold:More", "parts": [good, odd]]
    let card: [String: Any] = ["id": "card", "k": "card", "parts": [good, odd]]
    let one = try Paper.read(page([fold, card]))
    guard case .fold(let f)? = one.parts.first?.what, case .card(let c)? = one.parts.last?.what else { return XCTFail("they’re gone") }
    XCTAssertEqual(f.parts.map(\.id), ["days", "late"])
    XCTAssertEqual(c.parts.map(\.id), ["days", "late"])
    XCTAssertTrue(one.hasMore)
    XCTAssertFalse(try Paper.read(page([["id": "card", "k": "card", "parts": [good]]])).hasMore)
    // (one with nothing left in it is lost itself, and isn’t drawn empty)
    XCTAssertEqual(try Paper.read(page([good, ["id": "card", "k": "card", "parts": [odd]]])).parts.last?.what, .other)
  }

  func testNothingIsEverAskedLessThanItShouldBe() throws {
    let bad: [String: Any] = ["id": "bin", "label": "Delete", "kind": "danger", "sure": ["title": "Delete it?"]]
    let fine: [String: Any] = ["id": "keep", "label": "Keep"]
    // In a row of buttons it takes them all; in the corner, itself; and in a menu, the menu.
    let row = try Paper.read(page([good, ["id": "go", "k": "acts", "acts": [fine, bad]]]))
    XCTAssertEqual(row.parts.last?.what, .other)
    let corner = try Paper.read(page([good], acts: [fine, bad, ["id": "more", "label": "More", "acts": [fine, bad]]]))
    XCTAssertEqual(corner.acts?.map(\.id), ["keep"])
    XCTAssertTrue(corner.hasMore)
    XCTAssertFalse(try Paper.read(page([good], acts: [fine])).hasMore)
    // One on a line of a list takes the list.
    let line: [String: Any] = ["id": "days", "k": "list", "rows": [["id": "itm_1", "title": "Lunch", "acts": [bad]], ["id": "itm_2", "title": "Tea"]]]
    XCTAssertEqual(try Paper.read(page([good, line])).parts.last?.what, .other)
  }

  func testAPageThatWouldMisleadIsntShown() throws {
    let broken: [String: [String: Any]] = [
      "say": ["text": 4], "note": ["bad": true], "write": ["label": "Words"], "input": ["label": "Name"], "talk": ["items": [["id": "m1"]]],
      "mind": ["state": "asleep"], "ride": [:], "planner": [:], "people": ["label": "Bcc", "items": [["id": "out:Tom"]], "value": "", "options": [Any]()],
      "pick": ["label": "Repeats", "on": "week"], "slide": ["label": "Tickets", "value": "two", "from": 0, "to": 8, "step": 1],
    ]
    for (kind, rest) in broken {
      let part = rest.merging(["id": "it", "k": kind]) { was, _ in was }
      XCTAssertThrowsError(try Paper.read(page([good, part])), kind)
      XCTAssertThrowsError(try Paper.read(page([good, ["id": "card", "k": "card", "parts": [good, part]]])), "\(kind) in a card")
    }
    XCTAssertThrowsError(try Paper.read(page([good, ["id": "it"]])), "it doesn’t say what it is")
    // Nor one with nothing left of it, but one that’s all of a newer kind still says there’s more.
    XCTAssertThrowsError(try Paper.read(page([odd])))
    XCTAssertTrue(try Paper.read(page([["id": "new", "k": "hologram"]])).hasMore)
    // A sheet, the way in and a ride on the TV are whole or not at all.
    let fold: [String: Any] = ["id": "more", "k": "fold", "label": "More", "open": true, "press": "fold:More", "parts": [good, odd]]
    let noAct: [[String: Any]] = [["id": "bin"]]
    for (at, look) in [("/~over", "plain"), ("/signin", "full"), ("/astra/ride", "full"), ("/astra/phone", "full")] {
      XCTAssertNoThrow(try Paper.read(page([good], at: at, look: look)), at)
      XCTAssertThrowsError(try Paper.read(page([good, odd], at: at, look: look)), at)
      XCTAssertThrowsError(try Paper.read(page([good, fold], at: at, look: look)), at)
      XCTAssertThrowsError(try Paper.read(page([good], at: at, look: look, acts: noAct)), at)
    }
    // (being set up, that’s a page like the others)
    XCTAssertTrue(try Paper.read(page([good, odd], at: "/astra/ride")).hasMore)
  }

  func testALetterNeverHidesWhoItGoesTo() throws {
    let bcc: [String: Any] = ["id": "type:Bcc", "k": "people", "label": "Bcc", "items": [["id": "out:Tom", "label": "Tom Example"]], "value": "", "options": [Any]()]
    let with = { (its: [String: Any]) in try self.said("mail-new") { page in page["parts"] = [its] + (page["parts"] as? [Any] ?? []) } }
    let whole = try XCTUnwrap(LetterWritten(try Paper.read(try with(bcc)).parts))
    XCTAssertEqual(Set(whole.who.map(\.its.label)), ["To", "Bcc"])
    XCTAssertThrowsError(try Paper.read(try with(bcc.merging(["items": [["id": 4]]]) { _, now in now })))
  }

  func testWhatsOnlyHowItLooksIsntMissed() throws {
    var one = page([good])
    one["scene"] = ["view": "moon"]
    one["hero"] = ["sort": "comet"]
    one["up"] = ["href": "/"]
    let read = try Paper.read(one)
    XCTAssertNil(read.scene)
    XCTAssertNil(read.hero)
    XCTAssertNil(read.up)
    XCTAssertEqual(read.parts.count, 1)
    XCTAssertFalse(read.hasMore)
    one["at"] = "/~over"
    XCTAssertThrowsError(try Paper.read(one))
    XCTAssertThrowsError(try Paper.read(page([good], look: "sideways")))
  }

  func testWhatWasUnderstoodIsInTheWords() throws {
    let one = try paper("read-add")
    guard case .input(let its)? = one.parts.first?.what, let said = its.said else { return XCTFail("nothing said") }
    let words = Array(its.value.utf16)
    XCTAssertEqual(said.marks.map { String(decoding: words[$0[0]..<$0[1]], as: UTF16.self) }, ["Priya", "Saturday at one"])
    XCTAssertEqual(said.bits.compactMap(\.of).sorted(), [0, 1])
  }

  func testARideIsAllThere() throws {
    for (name, faces) in [("on", "road figures"), ("climb", "climb road figures"), ("session", "session road figures"), ("paused", "road"), ("free", "road figures")] {
      let ride = try XCTUnwrap(try paper("ride-\(name)").ride, name)
      XCTAssertEqual(ride.shown.map(\.rawValue).joined(separator: " "), faces, name)
      if let hills = ride.hills { XCTAssertNotNil(OutRidge(hills), name) }
    }
    XCTAssertTrue(NativePaths.isMade("/fitness/record"))
    XCTAssertEqual(try paper("ride-climb").ride?.pill?.turn, nil)
    XCTAssertEqual(try paper("ride-finished").ride?.felt?.words.count, 10)
  }

  func testARideIndoorsIsAllThere() throws {
    for name in ["on", "paused", "waits", "free", "clock", "taken"] {
      let ride = try XCTUnwrap(try paper("inside-\(name)").ride, name), inside = try XCTUnwrap(ride.inside, name)
      XCTAssertEqual(ride.state == .on, ride.act("pause") != nil, name)
      XCTAssertEqual(ride.tv?.id, ride.state == .on ? "tv" : nil, name)
      let lay = InsideLay(inside.bits.map(\.wide), room: 353)
      XCTAssertEqual(inside.bits.isEmpty, name == "free", name)
      for i in inside.bits.indices { XCTAssertGreaterThan(lay.block(i).wide, 2, name) }
      if let line = inside.line { XCTAssertNotNil(lay.trace(line, at: inside.at, tall: 64).now, name) } else { XCTAssertEqual(name, "clock") }
    }
    let on = try XCTUnwrap(try paper("inside-on").ride?.inside)
    XCTAssertEqual(on.figures.map(\.value), ["164", "92", "25:18"])
    XCTAssertEqual(on.turns?.less.id, "easier")
    XCTAssertEqual(on.turns?.more?.id, "harder")
    XCTAssertEqual(on.left.map { InsideSaid.left($0) }, "1 minute 42 to go")
    XCTAssertEqual(try paper("inside-clock").ride?.inside?.main.unit, "to go")
    // (and what’s from before this has none of it)
    XCTAssertNil(try paper("ride-session").ride?.inside)
  }

  func testATimeThatsLeftIsSaidAsOne() {
    for (words, said) in [("1:42 to go", "1 minute 42 to go"), ("0:09 to go", "9 seconds to go"), ("0:01 to go", "1 second to go"), ("3:00 to go", "3 minutes to go"), ("1:02:03 to go", "1 hour 2 minutes 3 to go"), ("0:00", "0 seconds"), ("Soon", "Soon"), ("", "")] { XCTAssertEqual(InsideSaid.left(words), said, words) }
    func side(_ now: Double?) -> String? { InsideSaid.side(OutPart.Inside.Bar(from: 0.4, to: 0.6, now: now)) }
    XCTAssertEqual([side(0.39), side(0.4), side(0.6), side(1), side(nil), InsideSaid.side(nil)], ["a little under", nil, nil, "a little over", nil, nil])
  }

  func testTheRoadAheadIsARidge() throws {
    // (ten kilometres: flat, then five hundred metres of up at ten in a hundred, then flat)
    let heights = (0...200).map { i in min(50, max(0, (Double(i) * 50 - 5000) / 10)) }
    func hills(_ along: Double) -> OutPart.Hills { OutPart.Hills(heights: heights, far: 10_000, along: along, shows: 2000, top: OutPart.Mark(at: 0.55, text: "500 m at 10%")) }
    let ridge = try XCTUnwrap(OutRidge(hills(0.48)))
    XCTAssertEqual(ridge.me.x, 0.2, accuracy: 0.001)
    XCTAssertEqual(ridge.me.y, 0, accuracy: 0.001)
    XCTAssertEqual(try XCTUnwrap(ridge.top).x, 0.55, accuracy: 0.001)
    // (fifty metres isn’t a mountain, so it doesn’t fill it)
    XCTAssertEqual(ridge.places.map(\.y).max() ?? 0, 50 / 60, accuracy: 0.001)
    XCTAssertEqual(ridge.places.first { $0.x > 0.42 }?.steep, .most)
    XCTAssertEqual(ridge.places.last?.steep, .flat)
    XCTAssertEqual(ridge.places.filter(\.isBehind).count, 15)
    // (at either end there’s nothing past it to show)
    XCTAssertEqual(try XCTUnwrap(OutRidge(hills(0))).me.x, 0)
    XCTAssertEqual(try XCTUnwrap(OutRidge(hills(1))).me.x, 1)
    XCTAssertNil(OutRidge(hills(0))?.top)
    XCTAssertNil(OutRidge(OutPart.Hills(heights: [1], far: 10, along: 0, shows: 10, top: nil)))
    XCTAssertNil(OutRidge(OutPart.Hills(heights: [1, .nan], far: 10, along: 0, shows: 10, top: nil)))
  }

  func testPowerIsWater() {
    XCTAssertEqual(OutLevel.of(205, low: 205, high: 225), 0)
    XCTAssertEqual(OutLevel.of(215, low: 205, high: 225), 0.5)
    XCTAssertEqual(OutLevel.of(225, low: 205, high: 225), 1)
    // (never off the page, however hard or however little)
    XCTAssertGreaterThan(OutLevel.of(0, low: 205, high: 225), -1.71)
    XCTAssertLessThan(OutLevel.of(1400, low: 205, high: 225), 1.81)
    XCTAssertLessThan(OutLevel.of(180, low: 205, high: 225), OutLevel.of(190, low: 205, high: 225))
    XCTAssertEqual(OutLevel.of(200, low: 200, high: 200), 0.5)
    XCTAssertTrue(OutLevel.isEnough(205, low: 205))
    XCTAssertFalse(OutLevel.isEnough(204, low: 205))
  }

  func testTheWayIsInTwo() throws {
    let line = try XCTUnwrap(LineSums(bend)), behind = OutLine.cut(line, 0, 0.5), ahead = OutLine.cut(line, 0.5, 1)
    XCTAssertEqual(behind.last, ahead.first)
    XCTAssertEqual(behind.first, line.points.first)
    XCTAssertEqual(ahead.last, line.points.last)
    XCTAssertEqual(ahead.count, 3)
    XCTAssertTrue(OutLine.cut(line, 0, 0).isEmpty)
    let drawn = OutLine.fit(line.points, width: 200, height: 200)
    XCTAssertEqual(drawn.count, line.points.count)
    XCTAssertEqual(drawn[0].x, 0, accuracy: 0.001)
    XCTAssertEqual(drawn[drawn.count - 1].x, 200, accuracy: 0.001)
    // (north’s up, and it’s half as tall as it’s wide)
    XCTAssertEqual(drawn[0].y - drawn[drawn.count - 1].y, 100, accuracy: 2)
    XCTAssertTrue(OutLine.fit([], width: 10, height: 10).isEmpty)
  }

  func testAClimbHasThePageAsItBegins() {
    var faces = OutFaces([.road, .figures])
    faces.step(1)
    XCTAssertEqual(faces.on, .figures)
    faces.step(1)
    XCTAssertEqual(faces.on, .figures)
    faces.become([.climb, .road, .figures])
    XCTAssertEqual(faces.on, .climb)
    // (looking at something else in the middle of one is theirs to choose)
    faces.step(1)
    faces.become([.climb, .road, .figures])
    XCTAssertEqual(faces.on, .road)
    faces.show(.climb)
    faces.become([.road, .figures])
    XCTAssertEqual(faces.on, .road)
    faces.become([])
    XCTAssertEqual(faces.on, .road)
  }

  func testADrawingIsRead() {
    XCTAssertEqual(DrawnSums.moves("M10 20.5L-3 4C1 2 3 4 5 6Z"), [.move(10, 20.5), .line(-3, 4), .curve(1, 2, 3, 4, 5, 6), .close])
    XCTAssertEqual(DrawnSums.moves(""), [])
    XCTAssertEqual(DrawnSums.moves("M1 2L3"), [.move(1, 2)])
    XCTAssertEqual(DrawnSums.moves("M1 2A3 3 0 0 1 4 4"), [.move(1, 2)])
    XCTAssertEqual(DrawnSums.colours("#ff000080>#00ff00ff").map(\.much), [128.0 / 255, 1])
    XCTAssertNil(DrawnSums.colour("#fff"))
    XCTAssertEqual(DrawnSums.colours(nil), [])
  }

  func testWhatsTypedIsntUndone() {
    var echo = Echo()
    echo.sent("B")
    echo.sent("Bl")
    XCTAssertNil(echo.came("B", over: "Bl"))
    XCTAssertFalse(echo.isStill)
    XCTAssertNil(echo.came("Bl", over: "Bl"))
    XCTAssertTrue(echo.isStill)
    // (sent off with Return, the page empties it)
    XCTAssertEqual(echo.came("", over: "Bl"), "")
    XCTAssertTrue(Echo.isReturn("milk", "milk\n"))
    XCTAssertFalse(Echo.isReturn("milk", "mil\nk"))
    XCTAssertEqual(Echo.cut("milk", to: 3), "mil")
    XCTAssertEqual(Echo.cut("ab👍🏽c", to: 6), "ab👍🏽")
    XCTAssertEqual(Echo.cut("ab👍🏽c", to: 5), "ab")
    XCTAssertEqual(Echo.cut("milk", to: 0), "")
  }

  func testWhatsWrittenIsSaidBack() {
    let lines = [
      WroteLine(k: "heading", runs: [WroteRun(t: "Said again")]), WroteLine(k: "text", runs: [WroteRun(t: "It’s the "), WroteRun(t: "valve", b: true), WroteRun(t: "\nas we thought")]),
      WroteLine(k: "text", runs: []), WroteLine(k: "bullet", runs: [WroteRun(t: "Ring them")]), WroteLine(k: "bullet", deep: 1, runs: [WroteRun(t: "before nine", i: true)]),
      WroteLine(k: "thing", thing: 7, pic: "a", says: "The boiler"), WroteLine(k: "text", runs: [WroteRun(t: "their page", href: "https://alder.example/a"), WroteRun(t: " and so on")]), WroteLine(k: "bullet", runs: []),
    ]
    let all = WriteSums.text(lines)
    XCTAssertEqual(WriteSums.lines(all, last: LineMark("bullet")), lines)
    XCTAssertEqual(WriteSums.lines(all, last: LineMark()).last, WroteLine(k: "text", runs: []))
    XCTAssertEqual(WriteSums.lines(WriteSums.text([]), last: LineMark()), [WroteLine(k: "text", runs: [])])
    // (typed on either side of a picture, it’s a line of its own still)
    all.replaceCharacters(in: NSRange(location: (all.string as NSString).range(of: WriteSums.object).location, length: 0), with: NSAttributedString(string: "Here"))
    XCTAssertEqual(WriteSums.lines(all, last: LineMark()).filter { $0.k == "thing" }.count, 1)
    XCTAssertEqual(WriteSums.key(lines), WriteSums.key(lines.map { l in
      var l = l
      l.pic = nil
      return l
    }))
  }

  func testAListIsNumbered() {
    let marks = [LineMark("number"), LineMark("number"), LineMark("number", 1), LineMark("bullet", 1), LineMark("number"), LineMark(), LineMark("number")]
    XCTAssertEqual(WriteSums.numbers(marks), [1, 2, 1, 1, 3, 0, 1])
    XCTAssertEqual(WriteSums.begins("-"), LineMark("bullet"))
    XCTAssertNil(WriteSums.begins("a"))
  }

  func testALinkLeadsSomewhere() {
    XCTAssertEqual(WriteSums.leads(" alder.example/a "), "https://alder.example/a")
    XCTAssertEqual(WriteSums.leads("sam@reyes.example"), "mailto:sam@reyes.example")
    XCTAssertEqual(WriteSums.leads("tel:07700900100"), "tel:07700900100")
    for not in ["", "nowhere", "javascript:alert(1)", "two words.com"] { XCTAssertNil(WriteSums.leads(not), not) }
  }

  func testDaysMeanWhatTheySay() throws {
    for (words, kind) in [("2026-12-31", "date"), ("07:05", "time"), ("2026-06-01T18:30", "datetime-local")] {
      XCTAssertEqual(WrittenDate.write(try XCTUnwrap(WrittenDate.read(words, kind)), kind), words)
    }
    XCTAssertNil(WrittenDate.read("", "date"))
    XCTAssertNil(WrittenDate.read("tomorrow", "date"))
  }

  func testAnyPageMayBeDrawn() {
    for path in ["/", "/settings/mail/who", "/fitness/workouts/new", "/people/per_1", "/settings/connections/calendar-link~6d46"] { XCTAssertTrue(NativePaths.has(path), path) }
    for path in ["", "settings", "//elsewhere.example", "/~over", "/signin", "/a b"] { XCTAssertFalse(NativePaths.has(path), path) }
    XCTAssertTrue(NativePaths.isMade("/day/2026-12-31"))
    XCTAssertTrue(NativePaths.isMade("/fitness/routes/new"))
    XCTAssertFalse(NativePaths.isMade("/fitness/workouts/new/fit"))
    XCTAssertTrue(NativePaths.isMade("/month"))
  }

  func testALineIsRead() throws {
    let line = try XCTUnwrap(LineSums(bend))
    XCTAssertEqual(line.points.count, 3)
    XCTAssertEqual(line.points[0], LineSums.Point(lat: 51.2, lon: -0.4))
    XCTAssertEqual(line.length, 3000, accuracy: 100)
    XCTAssertEqual(line.at(-5), line.points[0])
    XCTAssertEqual(line.at(line.length + 5), line.points[2])
    XCTAssertEqual(line.at(line.marks[1] / 2).lon, (line.points[0].lon + line.points[1].lon) / 2, accuracy: 1e-6)
    XCTAssertEqual(LineSums.bearing(line.points[0], line.points[1]), 90, accuracy: 0.1)
    XCTAssertEqual(LineSums.bearing(line.points[1], line.points[2]), 0, accuracy: 0.1)
    for wrong in ["", "__owH~bmA", "__owH~bmA?", "__owH~bmA????", "nothing like one\n"] { XCTAssertNil(LineSums(wrong), wrong) }
  }

  func testTheShortWayRound() {
    XCTAssertEqual(LineSums.wrap(350), -10)
    XCTAssertEqual(LineSums.wrap(-190), 170)
    XCTAssertEqual(LineSums.wrap(90), 90)
  }

  func testAFlight() throws {
    let start = FlightSums(try XCTUnwrap(LineSums(bend)))
    var flight = start, secs = 0.0, turn = 0.0
    XCTAssertEqual(flight.heading, 90, accuracy: 0.1)
    while !flight.isDone, secs < 200 {
      let was = flight
      flight.step(1.0 / 60)
      secs += 1.0 / 60
      XCTAssertGreaterThanOrEqual(flight.metres, was.metres)
      turn = max(turn, abs(LineSums.wrap(flight.heading - was.heading)))
    }
    XCTAssertTrue(flight.isDone)
    XCTAssertEqual(secs, start.lasts, accuracy: 5)
    XCTAssertEqual(flight.part, 1)
    XCTAssertLessThan(turn, 2.5, "never snaps round, in one picture of sixty a second")
    XCTAssertLessThan(abs(LineSums.wrap(flight.heading)), 20, "it’s come round to north")
    // (a phone that was busy for a while doesn’t leap along it)
    var late = start
    late.step(30)
    XCTAssertLessThan(late.metres, start.speed * 0.2)
  }

  func testAFlightOfAnyLength() throws {
    let short = FlightSums(try XCTUnwrap(LineSums("__owH~bmA?gE")))
    XCTAssertGreaterThanOrEqual(short.lasts, 22)
    XCTAssertGreaterThanOrEqual(short.far, 900)
    let long = FlightSums(try XCTUnwrap(LineSums("__owH~bmA_ibE_ibE")))
    XCTAssertEqual(long.lasts, 100)
    XCTAssertLessThanOrEqual(long.far, 7000)
  }

  func testAllOfItAtOnce() throws {
    let line = try XCTUnwrap(LineSums(bend)), all = line.whole(wide: 0.5)
    XCTAssertEqual(all.lat, (51.2 + line.points[2].lat) / 2, accuracy: 1e-9)
    XCTAssertEqual(all.lon, (-0.4 + line.points[1].lon) / 2, accuracy: 1e-9)
    // (two kilometres across a picture half as wide as it’s high, seen through thirty degrees)
    XCTAssertGreaterThan(all.far, 2000 / 0.5 / 0.536)
    XCTAssertLessThan(all.far, 14_000)
    XCTAssertGreaterThan(line.whole(wide: 0.3).far, all.far)
    XCTAssertEqual(try XCTUnwrap(LineSums("__owH~bmA?gE")).whole(wide: 1).far, 800, "never so near there’s nothing round it")
  }

  func testComingFromOnePlaceToAnother() {
    let a = Aloft(lat: 51, lon: -0.4, far: 1000, heading: 350, pitch: 35), b = Aloft(lat: 52, lon: -0.2, far: 4000, heading: 20, pitch: 65), half = a.to(b, 0.5)
    XCTAssertEqual(a.to(b, -1).far, 1000, accuracy: 1e-6)
    XCTAssertEqual(a.to(b, 2).far, 4000, accuracy: 1e-6)
    XCTAssertEqual(half.heading, 5, accuracy: 1e-9)
    XCTAssertEqual(half.far, 2000, accuracy: 1e-6)
    XCTAssertEqual(half.lat, 51.5, accuracy: 1e-9)
    XCTAssertEqual(half.pitch, 50, accuracy: 1e-9)
  }

  func testHeights() {
    XCTAssertEqual(LineSums.shape([100, 200, 150]), [0, 1, 0.5])
    XCTAssertEqual(LineSums.shape([10, 16]), [0, 0.1], "nearly flat looks it")
    XCTAssertEqual(LineSums.shape([5]), [])
    XCTAssertEqual(LineSums.shape((0..<1000).map(Double.init), most: 5), [0, 0.25, 0.5, 0.75, 1])
  }

  // MARK: Talk

  private func said(_ id: String, me: Bool = false, who: String? = nil, day: String? = nil) -> TalkPart.Said {
    TalkPart.Said(id: id, me: me, who: who.map { Face(id: $0, name: $0) }, text: id, time: "10:00", day: day)
  }

  func testAFewInARow() {
    let rows = TalkRow.all([said("a", who: "jo"), said("b", who: "jo"), said("c", who: "ellis"), said("d", me: true), said("e", me: true, day: "Today")])
    XCTAssertEqual(rows.map(\.first), [true, false, true, true, true])
    XCTAssertEqual(rows.map(\.last), [false, true, true, true, true])
    XCTAssertEqual(TalkRow.all([]), [])
    XCTAssertEqual(rows[0].spoken, "jo, a, 10:00")
    XCTAssertEqual(rows[3].spoken, "You, d, 10:00")
  }

  func testWhatHasCome() {
    let was = [said("b"), said("c")]
    XCTAssertEqual(TalkChange.of(was, was), .none)
    XCTAssertEqual(TalkChange.of(was, was + [said("d")]), .foot(mine: false))
    XCTAssertEqual(TalkChange.of(was, was + [said("d", me: true)]), .foot(mine: true))
    XCTAssertEqual(TalkChange.of(was, [said("a")] + was), .top)
    XCTAssertEqual(TalkChange.of(was, [said("c")]), .none, "one taken away")
    XCTAssertEqual(TalkChange.of(was, []), .none)
    XCTAssertEqual(TalkChange.of(was, [said("b")]), .none, "the newest taken away")
    XCTAssertEqual(TalkChange.of([said("b", me: true), said("c")], [said("b", me: true)]), .none)
    XCTAssertEqual(TalkChange.of(was, [said("b"), said("d")]), .foot(mine: false), "and another come since")
    XCTAssertEqual(TalkChange.of([], was), .foot(mine: false))
  }

  func testComingBackLaterIsAnother() {
    var a = said("a"), b = said("b"), c = said("c")
    a.time = "10:00"
    b.time = "10:04"
    c.time = "10:09"
    XCTAssertEqual(TalkRow.all([a, b, c]).map(\.first), [true, false, true])
    XCTAssertTrue(TalkRow.near("ten", "10:00"))
  }

  func testTypingIsntSaid() {
    let was = [said("b")], typing = TalkPart.Said(id: "typing", me: false, time: "", state: "Sam is typing")
    XCTAssertEqual(TalkChange.of(was, was + [typing]), .none)
    XCTAssertEqual(TalkChange.of(was + [typing], was + [said("c")]), .foot(mine: false))
    XCTAssertEqual(TalkRow.all(was + [typing]).map(\.last), [true, true])
    XCTAssertEqual(TalkRow.all([typing])[0].spoken, "Sam is typing")
  }

  func testAnInvitationIsAnswered() throws {
    XCTAssertEqual(PlanSaid.answer("yes:m7"), .yes)
    XCTAssertNil(PlanSaid.answer("keep:m7"))
    XCTAssertEqual(PlanSaid.shown(.yes, pressed: .no), .no)
    XCTAssertEqual(PlanSaid.shown(.yes, pressed: nil), .yes)
    for name in ["chat", "group"] {
      let plans = try paper(name).parts.flatMap { part -> [TalkPart.Plan] in if case .talk(let talk) = part.what { return talk.items.compactMap(\.plan) } else { return [] } }
      XCTAssertEqual(plans.count, 1, name)
      XCTAssertEqual(plans[0].acts?.compactMap { PlanSaid.answer($0.id) }, [.yes, .maybe, .no], name)
    }
  }

  func testWhatIsTypedIsKept() {
    XCTAssertEqual(Typed.now("", was: nil, said: "Hello"), "Hello")
    XCTAssertEqual(Typed.now("Hello", was: "Hello", said: nil), "", "they hadn’t touched it")
    XCTAssertEqual(Typed.now("Hello Sam", was: "Hello", said: nil), "Hello Sam")
    XCTAssertEqual(Typed.now("Mine", was: nil, said: "Theirs"), "Mine")
    XCTAssertNil(Typed.sends(" \n"))
    XCTAssertEqual(Typed.sends(" Ten?\n"), "Ten?")
  }
}
