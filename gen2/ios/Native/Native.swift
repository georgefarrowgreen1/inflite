import SwiftUI
import UIKit

/// The app’s own pages: which one shows, what’s on each, and what’s pressed. The web page is always where they are, and says so:
/// this only draws it, and tells it what’s done. NATIVE.md has the rules.
@MainActor final class Native: ObservableObject {
  static let shared = Native()

  struct Said: Equatable {
    var text: String
    var act: Act?
  }

  /// Where the page is.
  @Published private(set) var path = "/"
  /// What’s on each page they’ve been to since it was opened.
  @Published private(set) var papers: [String: Paper] = [:]
  /// Told in passing, over whatever shows, with a way to undo it.
  @Published var said: Said?
  @Published private(set) var pictures: [String: UIImage] = [:]
  @Published private(set) var isOn: Bool
  /// The web page that shows is see-through, for the lake and its frost to be behind that too.
  @Published private(set) var isClear = false
  /// The way in, for as long as nobody’s signed in and the page is there. It’s over everything else, whatever the path.
  @Published private(set) var wayIn: Paper?
  /// What’s open over the page: a sheet, a question or a menu. While there’s one, it’s what’s pressed.
  @Published private(set) var over: Paper?
  /// The page has said where it is since it was loaded, so what’s there is known.
  @Published private(set) var hasSpoken = false
  /// The lake they came in by, for the steps after it.
  private(set) var lakeIn: Scene?
  /// Whose papers these are.
  private(set) var whose: String?
  private var without: Set<String> = []
  /// Where the web page is, and where it’s been asked to go and hasn’t yet: this goes there at once, and is told if it couldn’t.
  private var web = "/"
  private var heading: [String] = []
  private var headed = 0

  private static let kept = "native.off"

  private init() { isOn = !UserDefaults.standard.bool(forKey: Self.kept) }

  /// What the app draws now, or nil where the web page is what shows.
  var paper: Paper? { isOn && !without.contains(path) ? papers[path] : nil }
  /// Its own page is on its way: it’s somewhere the app draws, and the page hasn’t said what’s on it yet.
  var isComing: Bool { isOn && paper == nil && NativePaths.has(path) && !without.contains(path) && whose != nil }

  // MARK: - What the page says

  func at(_ path: String, clear: Bool? = nil) {
    if let clear, clear != isClear { isClear = clear }
    if !hasSpoken { hasSpoken = true }
    web = path
    if let its = heading.firstIndex(of: path) {
      // (on its way through, if they’ve pressed something else since)
      heading.removeSubrange(...its)
      if !heading.isEmpty { return }
    }
    heading = []
    guard path != self.path else { return }
    self.path = path
  }
  /// Shown at once, before the web page gets there. If it never does, this comes back to where it is.
  private func head(_ to: String) {
    heading.append(to)
    headed += 1
    let mine = headed
    if path != to { path = to }
    Task { @MainActor [weak self] in
      try? await Task.sleep(nanoseconds: 2_500_000_000)
      guard let self, self.headed == mine, !self.heading.isEmpty else { return }
      self.heading = []
      if self.path != self.web { self.path = self.web }
    }
  }
  func take(_ paper: Paper) {
    if paper.at == NativePaths.wayIn {
      if let scene = paper.scene { lakeIn = scene }
      if wayIn != paper { wayIn = paper }
      return
    }
    if paper.at == NativePaths.over {
      if over != paper { over = paper }
      return
    }
    without.remove(paper.at)
    if papers[paper.at] != paper { papers[paper.at] = paper }
  }
  func none(_ path: String) {
    if path == NativePaths.wayIn {
      if wayIn != nil { wayIn = nil }
      return
    }
    if path == NativePaths.over {
      if over != nil { over = nil }
      return
    }
    without.insert(path)
    papers[path] = nil
  }
  func take(picture: Data, _ key: String) { if let image = UIImage(data: picture) { pictures[key] = image } }
  func use(_ on: Bool) {
    UserDefaults.standard.set(!on, forKey: Self.kept)
    isOn = on
  }
  /// The web page was loaded again. What was drawn stays until it says otherwise.
  func pageGone() {
    without = []
    if isClear { isClear = false }
    if wayIn != nil { wayIn = nil }
    if over != nil { over = nil }
    hasSpoken = false
  }
  /// Someone else, or nobody: nothing of theirs stays.
  func forget(whose now: String? = nil) {
    papers = [:]
    pictures = [:]
    said = nil
    over = nil
    heading = []
    whose = now
  }

  // MARK: - What they do

  /// Anything pressed on a page. One that goes somewhere goes there; anything else is the web page’s to do.
  func press(_ act: Act, value: String? = nil) {
    // (what’s in a sheet is the web page’s to follow, as it shuts the sheet as well)
    if over == nil, let href = act.href { open(href) } else { press(act.id, value: value) }
  }
  /// Pressed on the way in, which isn’t at the path the page is.
  func enter(_ act: Act) {
    if let href = act.href { open(href) } else { Web.shared.tell(.press(at: NativePaths.wayIn, id: act.id, value: nil)) }
  }
  /// What’s been written and not said yet, which goes before anything else does.
  var unsent: (@MainActor () -> Void)?
  func press(_ id: String, value: String? = nil) {
    if let first = unsent {
      unsent = nil
      first()
    }
    Web.shared.tell(.press(at: over == nil ? path : NativePaths.over, id: id, value: value))
  }
  /// Pulled away. The web page shuts it too, or opens it again if it can’t be shut.
  func shut() {
    guard over != nil else { return }
    press("close")
    over = nil
  }
  func open(_ href: String) {
    guard href.hasPrefix("/"), !href.hasPrefix("//") else { return }
    // (its own page is shown at once, as it was if they’ve been there before; the web page follows)
    let to = String(href.prefix { $0 != "?" && $0 != "#" })
    if isOn, whose != nil || Gallery.paper != nil, NativePaths.has(to), !without.contains(to), to == href || papers[to] == nil, to != path { head(to) }
    Web.shared.tell(.go(href))
  }
  /// Something that leads somewhere, or is only pressed. In a sheet it’s always the page’s to follow, where it can be pressed.
  func go(_ href: String?, _ id: String?) {
    if let id, over != nil || href == nil { press(id) } else if let href { open(href) }
  }
  func back() { Web.shared.tell(.back) }
  /// Back to a page that’s known: it’s there at once.
  func back(to path: String) {
    head(path)
    back()
  }
}
