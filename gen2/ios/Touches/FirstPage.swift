import XCTest

/// The first page any app shows on a Mac that’s only just started can take iOS many minutes (454 seconds, once), and one after it seconds. That’s the Mac, and nothing’s being
/// tried about it: so there’s been one before anything’s timed, whichever tests are first. How long it took is said.
@MainActor enum FirstPage {
  private static var isHere = false
  static func comes() {
    guard !isHere else { return }
    isHere = true
    let from = Date(), app = XCUIApplication()
    app.launchArguments = ["-IFPretend", "1", "-IFPretendNew", "1"]
    for _ in 0..<3 {
      app.launch()
      let its = app.descendants(matching: .any).matching(NSPredicate(format: "label CONTAINS 'Today, pretending'")).firstMatch.waitForExistence(timeout: 300)
      app.terminate()
      if its { break }
    }
    print("WARM the first page took \(Int(Date().timeIntervalSince(from))) s")
  }
}
