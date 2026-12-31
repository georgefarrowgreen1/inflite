import Foundation

/// Today as it was last drawn, to open on while the web page gets ready.
struct KeptPage: Codable, Equatable {
  var account: String
  var at: Date
  var paper: Data

  /// Yesterday’s isn’t today, and one from this morning says too little by the evening. Nor is it anybody else’s to see.
  func isGood(for account: String?, now: Date, calendar: Calendar = .current) -> Bool {
    guard let account, account == self.account else { return false }
    return Self.isFresh(at, now: now, calendar: calendar)
  }
  /// The same of a Today that was said at `at`, whoever’s it is.
  static func isFresh(_ at: Date, now: Date, calendar: Calendar = .current) -> Bool {
    let old = now.timeIntervalSince(at)
    return old > -60 && old < 12 * 3600 && calendar.isDate(at, inSameDayAs: now)
  }
}
