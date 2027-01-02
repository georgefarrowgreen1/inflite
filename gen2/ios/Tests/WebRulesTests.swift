import XCTest

final class WebRulesTests: XCTestCase {
  private let site = "inflite.ai"
  private func way(_ url: String, _ frame: WebRules.Frame = .main, download: Bool = false, tapped: Bool = false) -> WebRules.Way {
    WebRules.where(URL(string: url), frame: frame, download: download, tapped: tapped, site: site)
  }

  func testOurOwnPage() {
    for url in ["https://inflite.ai/", "https://inflite.ai/item/itm_1?a=1#b", "https://inflite.ai:443/", "HTTPS://INFLITE.AI/"] {
      XCTAssertEqual(way(url), .load, url)
      XCTAssertEqual(way(url, .newWindow), .loadHere, url)
    }
  }

  func testTheOlderInFliteIsNeverOpenedHere() {
    for path in ["/gen1/", "/gen1/day", "/hive/a", "/auth", "/auth/#invite=a", "/Account/b", "/%67en1/a", "/identity-recovery"] {
      let url = "https://inflite.ai\(path)"
      for frame in [WebRules.Frame.main, .newWindow] {
        XCTAssertEqual(way(url, frame), .older, url)
        XCTAssertEqual(way(url, frame, tapped: true), .older, url)
      }
      // (what a page of ours has inside it, and a file of theirs)
      XCTAssertEqual(way(url, .inside), .load, url)
      XCTAssertEqual(way(url, download: true), .save, url)
    }
    for url in ["https://inflite.ai/accounts", "https://inflite.ai/item/gen1", "https://inflite.ai/"] { XCTAssertEqual(way(url), .load, url) }
    XCTAssertEqual(way("https://news.example/auth"), .outside)
  }

  func testOurFilesOpenOverThePage() {
    // (in the page’s place they’d fill the screen, with no way back)
    for url in ["https://inflite.ai/v2/files/itm_1", "https://inflite.ai/v2/mail/files/fil_1?a=1", "https://inflite.ai/v2/openapi.json"] {
      XCTAssertEqual(way(url, .newWindow, tapped: true), .save, url)
      XCTAssertEqual(way(url, .main, tapped: true), .save, url)
      XCTAssertEqual(way(url, .inside), .load, "\(url) shown in the page")
    }
    let back = "https://inflite.ai/v2/connections/apple-health/back"
    XCTAssertEqual(way("\(back)?code=1&state=2"), .load, "back from another service, which leads to a page")
    XCTAssertEqual(way("\(back)/more"), .save)
    XCTAssertEqual(way("https://inflite.ai/v2"), .load)
  }

  func testAnotherSiteOpensOutside() {
    for url in ["https://2.inflite.ai/", "https://2-next.inflite.ai/", "https://inflite.ai.example/", "https://inflite.ai:8443/", "https://inflite.ai@news.example/"] {
      XCTAssertEqual(way(url), .outside, url)
      XCTAssertEqual(way(url, .newWindow), .outside, url)
    }
  }

  func testAnOlderAddressOpensOutsideOnceItsTapped() {
    for url in ["http://news.example/", "HTTP://news.example/a?b=c", "http://inflite.ai/"] {
      XCTAssertEqual(way(url, tapped: true), .outside, url)
      XCTAssertEqual(way(url, .newWindow, tapped: true), .outside, url)
      XCTAssertEqual(way(url), .refuse, "\(url) with no tap")
      XCTAssertEqual(way(url, .newWindow), .refuse, "\(url) with no tap")
      XCTAssertEqual(way(url, .inside, tapped: true), .refuse, "\(url) in a frame")
    }
    XCTAssertEqual(way("http:news", tapped: true), .refuse)
  }

  func testAFrameInsideThePage() {
    for url in ["https://inflite.ai/frame/mail", "https://maps.example/", "about:blank", "about:srcdoc", "blob:https://inflite.ai/1"] {
      XCTAssertEqual(way(url, .inside), .load, url)
    }
    for url in ["http://news.example/", "file:///etc/hosts", "data:text/html,hello", "javascript:void(0)"] { XCTAssertEqual(way(url, .inside), .refuse, url) }
  }

  func testDownloads() {
    for url in ["https://inflite.ai/v2/files/itm_1", "blob:https://inflite.ai/1", "data:text/plain,hello"] { XCTAssertEqual(way(url, download: true), .save, url) }
    XCTAssertEqual(way("https://news.example/a.pdf", download: true), .outside)
    XCTAssertEqual(way("blob:https://inflite.ai/1"), .refuse)
  }

  func testAFileThatIsOnItsWayIsNotFetchedAgain() {
    let file = URL(string: "https://inflite.ai/v2/files/itm_1"), other = URL(string: "https://inflite.ai/v2/files/itm_2")
    XCTAssertTrue(WebRules.isSameFile(file, file))
    XCTAssertFalse(WebRules.isSameFile(file, other))
    XCTAssertFalse(WebRules.isSameFile(nil, nil))
    for made in ["blob:https://inflite.ai/1", "data:text/plain,hello"] { XCTAssertFalse(WebRules.isSameFile(URL(string: made), URL(string: made)), made) }
  }

  func testOtherApps() {
    for url in ["mailto:ada@home.example", "tel:01632960000", "sms:01632960000", "maps:?q=Leeds"] {
      XCTAssertEqual(way(url, .main, tapped: true), .outside, url)
      XCTAssertEqual(way(url, .newWindow, tapped: true), .outside, url)
      XCTAssertEqual(way(url), .refuse, "\(url) with no tap")
    }
  }

  func testRefused() {
    for url in ["file:///etc/hosts", "javascript:void(0)", "about:blank", "ftp://news.example/", "otherapp://open"] {
      XCTAssertEqual(way(url, tapped: true), .refuse, url)
      XCTAssertEqual(way(url, .newWindow, tapped: true), .refuse, url)
    }
    XCTAssertEqual(WebRules.where(nil, frame: .main, site: site), .refuse)
  }

  func testAnswers() {
    let ours = URL(string: "https://inflite.ai/v2/files/itm_1")
    func answer(_ url: URL?, main: Bool = true, status: Int = 200, shows: Bool = true, attached: Bool = false) -> WebRules.Answer {
      WebRules.answer(url, main: main, status: status, shows: shows, attached: attached, site: site)
    }
    XCTAssertEqual(answer(ours), .show)
    XCTAssertEqual(answer(ours, status: 404), .show, "the page says so itself")
    XCTAssertEqual(answer(ours, status: 503), .trouble)
    XCTAssertEqual(answer(ours, main: false, status: 503), .show)
    XCTAssertEqual(answer(ours, shows: false), .save)
    XCTAssertEqual(answer(ours, attached: true), .save)
    XCTAssertEqual(answer(ours, status: 404, attached: true), .stop)
    XCTAssertEqual(answer(URL(string: "https://maps.example/a.zip"), main: false, shows: false), .stop)
  }

  func testFileNames() {
    for (given, kept) in [
      ("Soup.pdf", "Soup.pdf"), ("../../Soup.pdf", "Soup.pdf"), (".hidden", "hidden"), ("", "File"), ("...", "File"), ("a/b\\c:d.txt", "abcd.txt"),
      ("photo\u{202E}gpj.app", "photogpj.app"), ("Café menu.pdf", "Café menu.pdf"), ("line\nbreak.txt", "linebreak.txt"),
    ] { XCTAssertEqual(WebRules.fileName(given), kept, given) }
    let long = WebRules.fileName(String(repeating: "é", count: 300) + ".pdf")
    XCTAssertTrue(long.hasSuffix(".pdf"))
    XCTAssertLessThanOrEqual(long.utf8.count, 200)
  }

  func testARefusedLinkIsSaidOnlyToWhoeverPressedIt() {
    func tells(_ url: String, _ frame: WebRules.Frame = .main, tapped: Bool = false, since: TimeInterval = 0.2) -> Bool { WebRules.tells(URL(string: url), frame: frame, tapped: tapped, since: since) }
    XCTAssertTrue(tells("otherapp://open"))
    XCTAssertTrue(tells("otherapp://open", .newWindow))
    XCTAssertTrue(tells("ftp://news.example/", tapped: true, since: 900), "pressed on the web page itself")
    XCTAssertTrue(tells("otherapp://open", since: 3), "a busy iPhone’s slow over it")
    XCTAssertFalse(tells("otherapp://open", since: 5), "the page did it by itself")
    XCTAssertFalse(tells("otherapp://open", since: -5), "the clock’s been put back")
    XCTAssertFalse(tells("otherapp://open", .inside, tapped: true))
    for url in ["about:blank", "blob:https://inflite.ai/1", "data:text/html,hello", "javascript:void(0)", "news"] { XCTAssertFalse(tells(url, tapped: true), url) }
    XCTAssertFalse(WebRules.tells(nil, frame: .main, tapped: true, since: 0))
  }

  // MARK: - What the page didn’t hear

  private let then = Date(timeIntervalSinceReferenceDate: 1000)
  private func pressed(_ id: String, at path: String = "/", careful: Bool = false, after: TimeInterval = 0) -> Untold.One {
    Untold.One(what: .press(at: path, id: id, value: nil), careful: careful, at: then.addingTimeInterval(after))
  }
  private func ids(_ all: [Untold.One]) -> [String] { all.compactMap { $0.what.words["id"] as? String ?? $0.what.words["url"] as? String ?? $0.what.words["t"] as? String } }

  func testWhatIsPressedBeforeThePageIsThereIsToldInOrder() {
    var untold = Untold()
    for id in ["a", "b", "c"] { untold.wait(pressed(id)) }
    let (tell, isLate) = untold.taken(now: then.addingTimeInterval(300))
    XCTAssertEqual(ids(tell), ["a", "b", "c"], "the page was only slow, and it’s all still wanted")
    XCTAssertFalse(isLate)
    XCTAssertTrue(untold.isEmpty, "it’s only told once")
    for i in 0..<80 { untold.wait(pressed("\(i)")) }
    XCTAssertEqual(untold.all.count, Untold.most)
    XCTAssertEqual(ids(untold.all).last, "79")
  }

  func testWhatWasBeingToldAsItEndedComesFirst() {
    var untold = Untold()
    // (two told as it went, and two pressed after it had, in whichever order that’s found out)
    untold.wait(pressed("c"))
    untold.back(pressed("a"))
    untold.wait(pressed("d"))
    untold.back(pressed("b"))
    XCTAssertEqual(ids(untold.taken(now: then).tell), ["a", "b", "c", "d"])
  }

  func testOneFromTooLongAgoIsSaidAndNotDone() {
    var untold = Untold()
    untold.back(pressed("old"))
    untold.back(pressed("new", after: 50))
    let (tell, isLate) = untold.taken(now: then.addingTimeInterval(61))
    XCTAssertEqual(ids(tell), ["new"])
    XCTAssertTrue(isLate)
  }

  func testWhatIsNeverDoneByItselfLater() {
    func end(_ one: Untold.One, after: TimeInterval = 1) -> Untold.End { Untold.end(of: one, now: then.addingTimeInterval(after)) }
    XCTAssertEqual(end(pressed("tick:t1")), .again)
    XCTAssertEqual(end(pressed("tick:t1"), after: 60), .say, "too long ago")
    XCTAssertEqual(end(pressed("remove", careful: true)), .say, "they were asked first")
    XCTAssertEqual(end(pressed("press:Add it", at: "/~over")), .say, "the sheet it was on has gone")
    XCTAssertEqual(end(pressed("close", at: "/~over")), .drop, "and so there’s nothing to shut")
    XCTAssertEqual(end(pressed("said:undo")), .say)
    XCTAssertEqual(end(Untold.One(what: .go("/week"), at: then)), .again)
    XCTAssertEqual(end(Untold.One(what: .back(to: "/"), at: then)), .again)
    XCTAssertEqual(end(Untold.One(what: .back(to: nil), at: then), after: 90), .say)
    XCTAssertEqual(end(Untold.One(what: .asked(text: "Am I free?", on: "/"), at: then)), .again)
    XCTAssertEqual(end(Untold.One(what: .heat(level: 2, low: false), at: then)), .drop)
    XCTAssertEqual(end(Untold.One(what: .shares, at: then)), .drop)
  }

  func testWhatThePageEndedOnTwiceIsntToldAThirdTime() {
    for what in [FromApp.go("/week"), .back(to: "/"), .asked(text: "Am I free?", on: "/"), .press(at: "/", id: "tick:t1", value: nil)] {
      let one = Untold.One(what: what, at: then)
      XCTAssertEqual(Untold.end(of: one, now: then.addingTimeInterval(1)), .again)
      var untold = Untold()
      untold.back(one)
      let again = untold.taken(now: then.addingTimeInterval(2)).tell
      XCTAssertEqual(again.count, 1)
      for one in again + [one.again] { XCTAssertEqual(Untold.end(of: one, now: then.addingTimeInterval(3)), .say, "it may be what ends it") }
    }
    XCTAssertEqual(Untold.end(of: Untold.One(what: .shares, at: then).again, now: then), .drop)
  }

  /// A recovery key, a code or a password is for the step it was typed on, and that went with its page.
  func testWhatsTypedToSignInIsNeverKeptForAnotherPage() {
    func end(_ id: String, _ value: String?) -> Untold.End { Untold.end(of: Untold.One(what: .press(at: NativePaths.wayIn, id: id, value: value), at: then), now: then.addingTimeInterval(1)) }
    XCTAssertEqual(end("type:a1-3", "K7QP"), .drop)
    XCTAssertEqual(end("type:a1-3:enter", nil), .drop)
    XCTAssertEqual(end("act:Let it in", nil), .say, "what’s asked next may be something else")
    XCTAssertEqual(end("in", nil), .again, "the first page is the same one again")
  }

  func testALinkTakesThePlaceOfWhereTheyWereGoing() {
    var untold = Untold()
    untold.wait(Untold.One(what: .go("/week"), at: then))
    untold.wait(pressed("tick:t1"))
    XCTAssertTrue(untold.drop { if case .go = $0 { return true } else { return false } })
    XCTAssertFalse(untold.drop { if case .go = $0 { return true } else { return false } })
    XCTAssertEqual(ids(untold.all), ["tick:t1"])
  }
}
