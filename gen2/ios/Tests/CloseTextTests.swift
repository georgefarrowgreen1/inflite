import SwiftUI
import XCTest

/// A large figure is as close together as it’s meant to be, and its last part keeps all of its own room: the side of a 5 was cut off.
final class CloseTextTests: XCTestCase {
  private func said(_ value: String) -> [(String, CGFloat?)] { let all = CloseText.made(value, by: -6); return all.runs.map { (String(all[$0.range].characters), $0.swiftUI.tracking) } }

  func testTheLastKeepsItsRoom() {
    for (value, before, last) in [("58", "5", "8"), ("100", "10", "0"), ("7:35", "7:3", "5"), ("−3°", "−3", "°"), ("1👨‍👩‍👧", "1", "👨‍👩‍👧")] {
      let runs = said(value)
      XCTAssertEqual(runs.map(\.0), [before, last], value)
      XCTAssertEqual(runs.first?.1, -6, value)
      XCTAssertNil(runs.last?.1, value)
    }
  }

  func testOneOrNoneIsLeftAsItIs() {
    XCTAssertEqual(said("5").map(\.0), ["5"])
    XCTAssertNil(said("5").first?.1)
    XCTAssertEqual(said("").count, 0)
  }

  /// What it’s given to be drawn in is as wide as its figures are, closeness and all.
  @MainActor func testItsAsWideAsItsFigures() {
    func wide(_ text: Text) -> CGFloat { UIHostingController(rootView: text.font(.system(size: 98, weight: .semibold)).monospacedDigit().fixedSize()).sizeThatFits(in: CGSize(width: 2_000, height: 2_000)).width }
    XCTAssertEqual(wide(.close("58", by: -6)), wide(Text(verbatim: "58")) - 6, accuracy: 1)
    XCTAssertEqual(wide(.close("5", by: -6)), wide(Text(verbatim: "5")), accuracy: 1)
  }
}
