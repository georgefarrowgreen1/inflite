// The iPhone’s own search: swipe down, type a name, and it opens. What’s here is only what the page gave (ios/README.md), it can’t be
// read while the phone’s locked, and it goes when whoever’s it is signs out.
import CoreSpotlight
import CryptoKit
import UniformTypeIdentifiers

@MainActor enum Finds {
  static var can: Bool { CSSearchableIndex.isIndexingAvailable() }

  private static let index = CSSearchableIndex(name: "inflite.finds", protectionClass: .complete)
  /// Whose it has, and a sum of it, so that the same again is nothing to do.
  private static let whose = "finds.of"
  private static let sum = "finds.sum"
  /// One thing at a time, in the order it was asked.
  private static var last: Task<Void, Never>?

  static func keep(_ finds: [FindGiven], for account: String) {
    let print = Self.print(of: finds), notes = UserDefaults.standard
    guard can, notes.string(forKey: whose) != account || notes.string(forKey: sum) != print else { return }
    after {
      // (somebody may have signed out while the last was being done)
      guard Keychain().pass?.account == account else { return }
      // (said first: if this is cut short, what did get in is still known to be theirs, and it’s done again next time)
      notes.set(account, forKey: whose)
      notes.removeObject(forKey: sum)
      do {
        try await index.deleteAllSearchableItems()
        if !finds.isEmpty { try await index.indexSearchableItems(finds.map(item)) }
        notes.set(print, forKey: sum)
      } catch {}
      if Keychain().pass?.account != account { await clear() }
    }
  }

  /// Whoever’s signed in, or nobody: anything that isn’t theirs goes.
  static func match(_ account: String?) {
    guard let had = UserDefaults.standard.string(forKey: whose), had != account else { return }
    after { if Keychain().pass?.account != UserDefaults.standard.string(forKey: whose) { await clear() } }
  }

  private static func clear() async {
    do {
      try await index.deleteAllSearchableItems()
      UserDefaults.standard.removeObject(forKey: whose)
      UserDefaults.standard.removeObject(forKey: sum)
    } catch {
      // (still known to be here, so it’s tried again as the app’s next opened)
    }
  }

  private static func after(_ go: @escaping @MainActor () async -> Void) {
    let before = last
    last = Task { @MainActor in
      await before?.value
      await go()
    }
  }

  private static func item(_ find: FindGiven) -> CSSearchableItem {
    let about = CSSearchableItemAttributeSet(contentType: type(find.kind))
    about.title = find.title
    about.displayName = find.title
    about.contentDescription = find.says ?? word(find.kind)
    let item = CSSearchableItem(uniqueIdentifier: find.path, domainIdentifier: find.kind.rawValue, attributeSet: about)
    // (a month is iOS’s own; a note that’s years old is still theirs)
    item.expirationDate = .distantFuture
    return item
  }

  private static func type(_ kind: FindGiven.Kind) -> UTType {
    switch kind {
    case .note, .list: return .text
    case .person: return .contact
    case .plan, .trip: return .calendarEvent
    case .route: return .content
    }
  }

  private static func word(_ kind: FindGiven.Kind) -> String {
    switch kind {
    case .note: return "Note"
    case .list: return "List"
    case .plan: return "Plan"
    case .trip: return "Trip"
    case .route: return "Route"
    case .person: return "Person"
    }
  }

  private static func print(of finds: [FindGiven]) -> String {
    let data = (try? JSONEncoder.inflite.encode(finds)) ?? Data()
    return SHA256.hash(data: data).map { String(format: "%02x", $0) }.joined()
  }
}
