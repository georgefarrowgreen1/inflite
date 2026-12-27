import Foundation

/// What this build is for, as its Info.plist says. Every target carries the same values: README.md, section 3.
enum Settings {
  static let host = text("IFSiteHost", "invalid.invalid")
  static let site = URL(string: "https://\(host)")!
  static let scheme = text("IFScheme", "inflite")
  static let group = text("IFAppGroup", "")
  static let appBundle = text("IFAppBundle", "")
  static let apnsHost = text("IFApns", "") == "production" ? "api.push.apple.com" : "api.sandbox.push.apple.com"
  static let staging = text("IFStaging", "NO") == "YES"
  static let version = text("CFBundleShortVersionString", "0")
  static let build = text("CFBundleVersion", "0")

  private final class Marker {}
  /// The app or extension this is part of. Tests have no app, so theirs is the bundle the tests are in.
  private static let bundle = Bundle.main.object(forInfoDictionaryKey: "IFSiteHost") == nil ? Bundle(for: Marker.self) : Bundle.main

  private static func text(_ key: String, _ otherwise: String) -> String {
    guard let value = bundle.object(forInfoDictionaryKey: key) as? String, !value.isEmpty else { return otherwise }
    return value
  }
}
