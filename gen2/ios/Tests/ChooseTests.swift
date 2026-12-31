import XCTest

/// A file the page asks for: where it may come from, by what the page’s field has written on it, and what something new is called.
final class ChooseTests: XCTestCase {
  private func ways(_ accept: String?, capture: String? = nil, many: Bool = false, folders: Bool = false, camera: Bool = true, scan: Bool = true) -> [FileFrom] {
    var said: [String: Any] = [:]
    said["accept"] = accept
    said["capture"] = capture ?? NSNull()
    return FileWant(said, many: many, folders: folders).ways(camera: camera, scan: scan)
  }

  func testWhereItMayComeFrom() {
    for any in [nil, "", " , ", "*/*"] as [String?] { XCTAssertEqual(ways(any, many: true), [.photos, .camera, .scan, .files], any ?? "nothing") }
    XCTAssertEqual(ways("image/*"), [.photos, .camera, .files], "a scan’s a PDF, and no picture")
    XCTAssertEqual(ways("Image/*, VIDEO/*"), [.photos, .camera, .files])
    XCTAssertEqual(ways("application/pdf"), [.scan, .files])
    XCTAssertEqual(ways(".pdf,.jpg"), [.photos, .camera, .scan, .files])
    // (one way is no choice, so nothing’s asked)
    for only in [".ics,.ical,.vcf,text/calendar", ".gpx,application/gpx+xml", ".fit,.gpx,.tcx,.zip", ".csv,.ofx,text/csv"] { XCTAssertEqual(ways(only), [.files], only) }
    XCTAssertEqual(ways(nil, folders: true), [.files])
  }

  func testWhatThisIPhoneHasNotGotIsNotOffered() {
    XCTAssertEqual(ways(nil, camera: false, scan: false), [.photos, .files])
    XCTAssertEqual(ways("image/*", camera: false), [.photos, .files])
  }

  func testStraightToTheCamera() {
    XCTAssertEqual(ways("image/*", capture: "environment"), [.camera])
    XCTAssertEqual(ways("image/*", capture: "", camera: false), [.photos, .files], "there isn’t one, so it’s asked as usual")
    XCTAssertEqual(FileWant(["capture": "user"], many: false, folders: false).camera, .them)
    XCTAssertEqual(FileWant(["capture": "environment"], many: false, folders: false).camera, .away)
    XCTAssertNil(FileWant(["capture": NSNull()], many: false, folders: false).camera)
  }

  func testAnEndingIsNoReasonToHideAFile() {
    XCTAssertTrue(FileWant(["accept": ".gpx,application/gpx+xml"], many: false, folders: false).byEnding)
    XCTAssertFalse(FileWant(["accept": "image/*"], many: true, folders: false).byEnding)
  }

  func testWhatSomethingNewIsCalled() throws {
    let at = Date(timeIntervalSince1970: 1_798_725_900), london = try XCTUnwrap(TimeZone(identifier: "Europe/London"))
    XCTAssertEqual(ChooseSums.name("Scan", "pdf", at, london), "Scan 31 December 2026, 14.05.pdf")
  }

  func testAScannedPageKeepsItsShape() {
    let tall = ChooseSums.page(wide: 3000, high: 4000), flat = ChooseSums.page(wide: 4000, high: 3000)
    XCTAssertEqual(tall.high, 841.89, accuracy: 0.01)
    XCTAssertEqual(tall.wide, 631.42, accuracy: 0.01)
    XCTAssertEqual(flat.wide, 841.89, accuracy: 0.01)
    XCTAssertEqual(ChooseSums.page(wide: 0, high: 9).high, 841.89, accuracy: 0.01)
  }

  func testACopyWaitsTwoDaysAtMost() {
    let now = Date(timeIntervalSince1970: 1_798_725_900)
    XCTAssertFalse(ChooseSums.isOld(now.addingTimeInterval(-47 * 3600), now: now))
    XCTAssertTrue(ChooseSums.isOld(now.addingTimeInterval(-49 * 3600), now: now))
  }
}
