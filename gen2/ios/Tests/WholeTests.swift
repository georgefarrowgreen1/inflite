import XCTest

/// What’s over the whole screen, and a letter in its frame, which may be from anybody: what it may do is nothing, however it asks.
final class WholeTests: XCTestCase {
  private func read(_ name: String) throws -> Paper {
    let file = try XCTUnwrap(Bundle(for: WholeTests.self).url(forResource: "paper-\(name)", withExtension: "json"), name)
    return try JSONDecoder().decode(Paper.self, from: Data(contentsOf: file))
  }
  private func paper(_ parts: String) -> Paper? { try? JSONDecoder().decode(Paper.self, from: Data("{\"at\":\"/~over\",\"title\":\"A\",\"look\":\"plain\",\"parts\":[\(parts)]}".utf8)) }

  // MARK: - What the page says

  func testEachIsReadAsItsOwn() throws {
    for name in ["whole-view", "whole-view-one", "whole-view-long", "whole-view-waits", "whole-view-lost", "whole-view-away", "whole-once", "whole-map", "whole-map-plain"] { XCTAssertNotNil(try read(name).wholeScreen, name) }
    for name in ["whole-key", "whole-code", "whole-crop", "whole-letter", "whole-letter-night", "whole-letter-own", "whole-letter-waits"] {
      let its = try read(name)
      XCTAssertNil(its.wholeScreen, name)
      XCTAssertTrue(its.parts.contains { if case .whole = $0.what { true } else { false } }, name)
    }
  }
  func testWhatsSeenOnceIsKnownToBe() throws {
    XCTAssertTrue(try read("whole-once").isOnce)
    XCTAssertTrue(try read("whole-key").isOnce)
    for name in ["whole-view", "whole-code", "whole-crop", "whole-letter", "whole-map"] { XCTAssertFalse(try read(name).isOnce, name) }
  }
  /// A key on a card, or folded away, is as much a key: it’s covered as they leave, and never kept.
  func testAKeyInsideSomethingIsKnownToo() {
    let key = #"{"id":"s","k":"secret","label":"A","value":"MADE-UP"}"#
    for inside in [#"{"id":"c","k":"card","parts":[\#(key)]}"#, #"{"id":"f","k":"fold","label":"A","open":false,"press":"f","parts":[{"id":"c","k":"card","parts":[\#(key)]}]}"#] { XCTAssertEqual(paper(inside)?.isOnce, true, inside) }
    XCTAssertEqual(paper(#"{"id":"c","k":"card","parts":[{"id":"q","k":"qr","label":"A","value":"B"}]}"#)?.isOnce, false)
  }
  func testTheOneTheyreAtIsNeverLetGoOfForRoom() {
    let wanted = ["a": 1, "b": 4, "c": 3, "d": 2]
    XCTAssertEqual(WholeSums.spare(wanted, at: "a", most: 1).sorted(), ["b", "c", "d"])
    XCTAssertEqual(WholeSums.spare(wanted, at: "a", most: 3), ["d"])
    XCTAssertEqual(WholeSums.spare(wanted, at: nil, most: 3), ["a"])
    XCTAssertEqual(WholeSums.spare(wanted, at: "gone", most: 3), ["a"])
    XCTAssertEqual(WholeSums.spare(wanted, at: "a", most: 9), [])
  }
  func testOneThatMakesNoSenseIsntHalfShown() {
    XCTAssertNotNil(paper(#"{"id":"v","k":"view","items":[{"id":"a","title":"A"}],"at":"a"}"#))
    for bad in [
      #"{"id":"v","k":"view","items":[],"at":"a"}"#, #"{"id":"v","k":"view","items":[{"id":"a","title":"A"}],"at":"b"}"#, #"{"id":"s","k":"secret","label":"A"}"#, #"{"id":"g","k":"ground","label":"A","lines":[]}"#,
      #"{"id":"g","k":"ground","label":"A","lines":[{"line":[[4,-3]]}]}"#, #"{"id":"g","k":"ground","label":"A","lines":[{"line":[[4,-3],[540,-3]]}]}"#, #"{"id":"g","k":"ground","label":"A","lines":[{"line":[[4,-3],[4.1,-3]],"runs":[[2,1]]}]}"#,
      #"{"id":"g","k":"ground","label":"A","lines":[{"line":[[4,-3],[4.1,-3]],"runs":[[1,8]]}]}"#, #"{"id":"g","k":"ground","label":"A","lines":[{"line":[[4,-3],[4.1,-3]]}],"stops":[{"i":2,"title":"A"}]}"#,
    ] { XCTAssertNil(paper(bad), bad) }
  }
  func testALineIsInItsColoursWithNoGap() throws {
    guard case .ground(let its)? = try read("whole-map").wholeScreen?.its else { return XCTFail("it isn’t a map") }
    let runs = its.drawn
    XCTAssertEqual(runs.first?.from, 0)
    XCTAssertEqual(runs.last?.to, its.lines[0].line.count - 1)
    for (a, b) in zip(runs, runs.dropFirst()) { XCTAssertEqual(a.to, b.from) }
    guard case .ground(let plain)? = try read("whole-map-plain").wholeScreen?.its else { return XCTFail("it isn’t a map") }
    XCTAssertEqual(plain.drawn, [GroundPart.Run(line: 0, from: 0, to: plain.lines[0].line.count - 1, level: 0)])
  }

  // MARK: - A finger

  func testPulledFarOrFastItsPutAway() {
    XCTAssertFalse(WholeSums.shuts(0, speed: 2000))
    XCTAssertFalse(WholeSums.shuts(60, speed: 100))
    XCTAssertTrue(WholeSums.shuts(60, speed: 900))
    XCTAssertTrue(WholeSums.shuts(140, speed: 0))
    XCTAssertEqual(WholeSums.gone(-50, high: 800), 0)
    XCTAssertEqual(WholeSums.gone(4000, high: 800), 1)
    XCTAssertEqual(WholeSums.size(0, high: 800), 1)
  }
  func testAFingerIsAtTheNearestPlaceAndStaysOnItsWayRound() {
    // (out along a road, and back along it)
    let there: [(x: Double, y: Double)] = (0...10).map { (x: Double($0) * 20, y: 0) }
    let road = there + (1...10).map { (x: 200 - Double($0) * 20, y: 4) }
    XCTAssertNil(WholeSums.stop(at: (x: 100, y: 80), in: road, was: nil, reach: 30))
    XCTAssertEqual(WholeSums.stop(at: (x: 101, y: -3), in: road, was: nil, reach: 30), 5)
    XCTAssertEqual(WholeSums.stop(at: (x: 101, y: 1.9), in: road, was: 14, reach: 30), 15, "it went to the other way along")
    XCTAssertEqual(WholeSums.stop(at: (x: 101, y: 2.1), in: road, was: 4, reach: 30), 5)
    XCTAssertNil(WholeSums.stop(at: (x: 0, y: 0), in: [], was: nil, reach: 30))
    XCTAssertNil(WholeSums.stop(at: (x: 0, y: 0), in: [(x: .infinity, y: .infinity)], was: nil, reach: 30))
  }
  func testThePartThatsKeptIsNeverPastTheEdge() {
    let start = WholeSums.Crop()
    XCTAssertEqual(start.said(wide: 400, high: 300), "0.125000,0.000000,1.000000,0")
    XCTAssertEqual(start.turned().said(wide: 400, high: 300), "0.000000,0.125000,1.000000,1")
    var far = start.closer(2)
    far.x = 50
    far.y = -50
    XCTAssertEqual(far.within(wide: 400, high: 300).said(wide: 400, high: 300), "0.000000,0.500000,0.500000,0")
    XCTAssertEqual(start.closer(99).near, 4)
    XCTAssertEqual(start.turned().turned().turned().turned(), start)
    var left = WholeSums.Crop(x: 0.2, y: 0.1, near: 2, turn: 0).closer(4)
    left = left.within(wide: 300, high: 300)
    XCTAssertEqual(left.x, 0.4, accuracy: 1e-9, "what’s in the middle moved")
  }

  // MARK: - In pieces

  func testPiecesComeInOrderAndNoMoreThanWasSaid() {
    var its = BigPieces(.film)
    XCTAssertEqual(its.take(at: 0, whole: 10, count: 4), .first)
    XCTAssertEqual(its.take(at: 4, whole: 10, count: 4), .more)
    XCTAssertEqual(its.take(at: 8, whole: 10, count: 2), .all)
    for (at, whole, count) in [(1, 10, 4), (0, 0, 0), (0, 10, 11), (0, BigPieces.most(.letter) + 1, 5), (0, 10, 0), (0, 2_000_000, BigPieces.piece + 1)] {
      var one = BigPieces(.letter)
      XCTAssertEqual(one.take(at: at, whole: whole, count: count), .lost, "\(at) \(whole) \(count)")
    }
    var other = BigPieces(.pic)
    _ = other.take(at: 0, whole: 10, count: 4)
    XCTAssertEqual(other.take(at: 4, whole: 12, count: 4), .lost, "it grew")
  }
  func testAFilmIsNeverFromAnywhereElse() {
    XCTAssertEqual(BigPieces.address("/v2/files/f_1"), "/v2/files/f_1")
    for bad in ["https://elsewhere.example/a", "//elsewhere.example/a", "/\\elsewhere.test", "/v2/../x", "file:///a", "big:film:1", ""] { XCTAssertNil(BigPieces.address(bad), bad) }
  }

  // MARK: - A letter that means harm

  private func document(_ body: String, pictures: Bool = false, own: Bool = false) -> String { LetterRules.document(body, own: own, pictures: pictures, size: 17, label: "A letter") }

  /// To run: there’s nowhere a script may come from, said before anything of the letter’s.
  func testItRunsNothing() throws {
    let all = document("<script>run()</script><meta http-equiv=\"Content-Security-Policy\" content=\"script-src *\">")
    let rules = try XCTUnwrap(all.range(of: "Content-Security-Policy")), letter = try XCTUnwrap(all.range(of: "<script>"))
    XCTAssertLessThan(rules.lowerBound, letter.lowerBound)
    for pictures in [true, false] {
      let policy = LetterRules.policy(pictures: pictures)
      for one in ["default-src 'none'", "script-src 'none'", "connect-src 'none'", "frame-src 'none'", "object-src 'none'", "form-action 'none'", "base-uri 'none'"] { XCTAssertTrue(policy.contains(one), one) }
      XCTAssertFalse(policy.contains("unsafe-eval"))
      XCTAssertFalse(policy.contains("http:"))
      XCTAssertEqual(policy.contains("https:"), pictures)
    }
  }
  /// To go anywhere: by itself, by being pressed, in a frame of its own, or by being what the app itself is thought to have put there.
  func testItGoesNowhere() {
    XCTAssertTrue(LetterRules.goes(URL(string: "about:blank"), isOurs: true, isMain: true, isPressed: false))
    for to in ["https://evil.example/", "http://evil.example/", "data:text/html,x", "javascript:run()", "file:///etc/hosts", "inflite://x", "blob:null/1", "about:srcdoc", "https://inflite.ai/"] {
      XCTAssertFalse(LetterRules.goes(URL(string: to), isOurs: true, isMain: true, isPressed: false), to)
      XCTAssertFalse(LetterRules.goes(URL(string: to), isOurs: true, isMain: true, isPressed: true), to)
    }
    XCTAssertFalse(LetterRules.goes(URL(string: "about:blank"), isOurs: false, isMain: true, isPressed: false), "it loaded itself again")
    XCTAssertFalse(LetterRules.goes(URL(string: "about:blank"), isOurs: true, isMain: false, isPressed: false))
    XCTAssertFalse(LetterRules.goes(nil, isOurs: true, isMain: true, isPressed: false))
  }
  func testALinkIsOnlyEverToAWebPage() {
    XCTAssertEqual(LetterRules.link(URL(string: "https://hollin.example/quote?n=4")), "https://hollin.example/quote?n=4")
    for bad in ["javascript:run()", "data:text/html,x", "file:///etc/hosts", "inflite://x", "mailto:a@b.example", "tel:1", "sms:1", "facetime:a", "https://inflite.ai@evil.example/", "https://a:b@evil.example/", "https://localhost/", "about:blank", "https://a.example/" + String(repeating: "a", count: 5000)] { XCTAssertNil(LetterRules.link(URL(string: bad)), bad) }
    XCTAssertNil(LetterRules.link(nil))
  }
  /// To load, or to say that it’s been opened: every address is stopped, and only a picture’s let through, once they’ve asked, over https and with no cookie.
  func testNothingIsAskedForButPicturesTheyveAskedFor() throws {
    struct Rule: Decodable {
      struct Trigger: Decodable {
        enum CodingKeys: String, CodingKey { case filter = "url-filter", types = "resource-type" }
        var filter: String
        var types: [String]?
      }
      struct Action: Decodable { var type: String }
      var trigger: Trigger
      var action: Action
    }
    func stops(_ url: String, _ type: String, pictures: Bool) throws -> Bool {
      var stopped = false
      for rule in try JSONDecoder().decode([Rule].self, from: Data(LetterRules.blocks(pictures: pictures).utf8)) where url.range(of: rule.trigger.filter, options: [.regularExpression, .caseInsensitive]) != nil && rule.trigger.types?.contains(type) != false {
        switch rule.action.type {
        case "block": stopped = true
        case "ignore-previous-rules": stopped = false
        case "block-cookies": break
        default: XCTFail(rule.action.type)
        }
      }
      return stopped
    }
    let all = ["http://evil.example/a", "https://evil.example/a", "HTTPS://EVIL.TEST/a", "ws://evil.example/", "wss://evil.example/", "ftp://evil.example/a", "file:///etc/hosts", "blob:null/1"]
    for url in all { for type in ["image", "style-sheet", "font", "raw", "document", "media", "ping", "script"] { XCTAssertTrue(try stops(url, type, pictures: false), "\(url) as \(type)") } }
    for url in all { for type in ["style-sheet", "font", "raw", "document", "media", "ping", "script"] { XCTAssertTrue(try stops(url, type, pictures: true), "\(url) as \(type)") } }
    XCTAssertFalse(try stops("https://pictures.example/a.png", "image", pictures: true))
    XCTAssertTrue(try stops("http://pictures.example/a.png", "image", pictures: true))
    XCTAssertFalse(try stops("data:image/png;base64,AA", "image", pictures: false), "what’s in the letter itself can’t be seen")
    XCTAssertTrue(LetterRules.blocks(pictures: true).contains("block-cookies"))
    XCTAssertTrue(document("").contains("no-referrer"))
  }
  /// To cover the screen: it’s cut to its frame, and its frame is never endless, nor grows by its own growing.
  func testItNeverCoversTheScreenOrGrowsForEver() {
    XCTAssertTrue(document("").contains("contain:paint"))
    XCTAssertEqual(LetterRules.tall(was: 60, now: 1e9, times: 1), LetterRules.tallest)
    XCTAssertEqual(LetterRules.tall(was: 60, now: .infinity, times: 1), 60)
    XCTAssertEqual(LetterRules.tall(was: 60, now: .nan, times: 1), 60)
    XCTAssertEqual(LetterRules.tall(was: 60, now: -4, times: 1), 60)
    XCTAssertEqual(LetterRules.tall(was: 60, now: 2, times: 1), 24)
    XCTAssertEqual(LetterRules.tall(was: 400, now: 420.2, times: 400), 421)
    XCTAssertEqual(LetterRules.tall(was: 400, now: 500, times: 401), 400)
    XCTAssertEqual(LetterRules.tall(was: 400, now: 300, times: 401), 300)
  }
  /// Its words are as large as they’ve asked for, and what’s wider than the phone is moved to and never cut off.
  func testItsWordsAreTheirSizeAndNothingIsCutOff() {
    XCTAssertEqual(LetterRules.larger(17, own: true), 100)
    XCTAssertEqual(LetterRules.larger(53, own: true), 312)
    XCTAssertEqual(LetterRules.larger(53, own: false), 160)
    XCTAssertTrue(LetterRules.document("", own: true, pictures: false, size: 34, label: "A").contains("text-size-adjust:200%"))
    XCTAssertTrue(document("").contains("overflow-x:auto"))
    XCTAssertTrue(document("").contains("touch-callout:none"), "a link held would be opened by iOS’s own menu")
  }
  func testWhoItsFromCantBeMarkup() {
    let all = LetterRules.document("", own: true, pictures: false, size: 17, label: "</title><script>run()</script>")
    XCTAssertFalse(all.contains("<script>"))
    XCTAssertTrue(all.contains("light dark"))
    XCTAssertFalse(document("").contains("light dark"), "a letter made for white paper is on it")
  }
  /// One whose colours are said for both is on the page itself, in whichever it is. The rest are on white paper, whatever the phone’s look.
  func testALetterStandsOnThePageByDayAndByNight() throws {
    func made(dark: Bool) -> String { LetterRules.document("", own: false, night: true, dark: dark, pictures: false, size: 17, label: "A") }
    XCTAssertTrue(made(dark: true).contains("color-scheme:dark}:root{--ifl-ground:#000}"))
    XCTAssertTrue(made(dark: false).contains("color-scheme:light}:root{--ifl-ground:#f3f3f7}"))
    for dark in [true, false] { XCTAssertTrue(made(dark: dark).contains("html{background:transparent"), "\(dark)") }
    let other = LetterRules.document("", own: false, night: false, dark: true, pictures: false, size: 17, label: "A")
    XCTAssertTrue(other.contains("color-scheme:light}html{background:#fff"))
    XCTAssertEqual(try framed("deep-letter")?.night, true)
    XCTAssertEqual(try framed("whole-letter-night")?.night, true)
    XCTAssertNil(try framed("whole-letter")?.night, "one from before says nothing of it, and is read")
  }
  private func framed(_ name: String) throws -> FramedPart? {
    for part in try read(name).parts { if case .whole(.framed(let its)) = part.what { return its } }
    return nil
  }
}
