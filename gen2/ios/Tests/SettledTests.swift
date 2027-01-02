import XCTest

/// Settings’ pages: all that the web page says of each is read, so that none is ever left for the web’s own; no two things on one are told by the same name; and each is known by its address before it’s there.
final class SettledTests: XCTestCase {
  private func papers() throws -> [(String, Paper)] {
    let at = try XCTUnwrap(Bundle(for: SettledTests.self).urls(forResourcesWithExtension: "json", subdirectory: nil)).filter { $0.lastPathComponent.hasPrefix("paper-set-") }
    return try at.map { url in
      let its = try XCTUnwrap(try JSONSerialization.jsonObject(with: Data(contentsOf: url)) as? [String: Any], url.lastPathComponent)
      return (url.lastPathComponent, try Paper.read(its))
    }
  }
  func testEachIsReadWhole() throws {
    let all = try papers()
    XCTAssertGreaterThan(all.count, 50)
    for (name, one) in all {
      XCTAssertFalse(one.hasMore, name)
      XCTAssertEqual(Set(one.parts.map(\.id)).count, one.parts.count, name)
      let path = one.at.split(separator: "?").first.map(String.init) ?? one.at
      XCTAssertTrue(NativePaths.isMade(path), name)
      XCTAssertEqual(LateSums.ghost(path), .rows, name)
    }
  }
  func testEachIsCalledSomethingBeforeItsThere() {
    for (path, name) in [("/settings/access", "What can get in"), ("/settings/mail/senders", "Senders you’ve sorted"), ("/settings/people/first", "The older InFlite"), ("/settings/key", "A new account key"), ("/fitness/sources", "Where it comes from")] { XCTAssertEqual(LateSums.name(path), name) }
    // (never what somebody’s own thing is called)
    for path in ["/settings/access/app_1", "/settings/connections/strava"] { XCTAssertNil(LateSums.name(path), path) }
  }
}
