import UIKit

/// What was shared and InFlite wouldn’t take. The share sheet has long gone by the time a big file’s sent, so it’s said here: which it was, why,
/// and what to do about it. Once when it happens, and once each time the app’s opened afresh for as long as it’s kept.
@MainActor enum RefusedShares {
  private static var hasTried = false

  /// Sends whatever’s waiting. The first time since the app was opened that’s what was refused before as well, as there may be room for it now.
  static func send() async {
    let isFirst = !hasTried
    hasTried = true
    say(await Sharing.sendWaiting(again: isFirst))
  }

  /// One at a time.
  private static func say(_ all: [SharedThing]) {
    guard let thing = all.first else { return }
    let rest = Array(all.dropFirst())
    let ask = UIAlertController(title: "“\(Sharing.clipped(thing.title, 60))” wasn’t added", message: thing.refused, preferredStyle: .alert)
    ask.addAction(UIAlertAction(title: "Not now", style: .cancel) { _ in say(rest) })
    ask.addAction(UIAlertAction(title: "Remove", style: .destructive) { _ in
      Sharing.remove(thing.id, shelf: Shelf())
      say(rest)
      Task { await Bridge.sayIfChanged() }
    })
    ask.addAction(UIAlertAction(title: "Try again", style: .default) { _ in
      Sharing.change(thing.id, shelf: Shelf()) { $0.refused = nil }
      Task {
        say(await Sharing.sendWaiting() + rest)
        await Bridge.sayIfChanged()
      }
    })
    Screen.show(ask)
  }
}
