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
}
