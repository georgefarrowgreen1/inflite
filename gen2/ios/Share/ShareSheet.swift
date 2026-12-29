// The sheet: Library or a task, what it’s called, and when it’s due. What’s shared is kept on the phone first and sent
// after, so closing the sheet early loses nothing.
import SwiftUI
import UIKit

@MainActor final class ShareModel: ObservableObject {
  enum Stage: Equatable {
    case reading, asking, sending
    /// It’s finished. Something sent closes by itself; anything else waits to be read.
    case said(String, more: String?, sent: Bool)
  }
  enum Due: String, CaseIterable, Identifiable {
    case someday = "No day", today = "Today", tomorrow = "Tomorrow"
    var id: String { rawValue }
  }

  @Published private(set) var stage = Stage.reading
  @Published private(set) var draft: ShareDraft?
  @Published var place = SharedThing.Place.library
  @Published var title = ""
  @Published var due = Due.someday

  private let vault: Vault = Keychain()
  private let shelf = Shelf()
  private let close: () -> Void
  private var gone = false

  init(close: @escaping () -> Void) { self.close = close }

  /// Several things put in Library keep their own names, and InFlite names what goes to Fitness by when it was.
  var isNamed: Bool { place == .task || place == .library && ((draft?.files.count ?? 0) < 2 || draft?.text != nil || draft?.link != nil) }
  /// Only what they’ve done can go to Fitness.
  var places: [(SharedThing.Place, String)] { (draft?.training == .activity ? [(.fitness, "Fitness")] : []) + [(.library, "Library"), (.task, "Task")] }

  func read(_ items: [NSExtensionItem]) async {
    // (nothing’s copied for someone who isn’t signed in)
    guard vault.pass != nil else {
      stage = .said("Sign in to InFlite first.", more: "If you’re signed in already, open InFlite and look in its settings, under This iPhone.", sent: false)
      return
    }
    let found = await ShareRead.read(items, shelf: shelf)
    guard !gone else { discard(found); return }
    guard let found, !found.isEmpty else {
      discard(found)
      stage = .said("InFlite can’t take this.", more: "It takes words, links, pictures and files.", sent: false)
      return
    }
    draft = found
    title = found.title
    if found.training == .activity { place = .fitness }
    stage = .asking
  }

  func save() async {
    guard stage == .asking, let draft, let account = vault.pass?.account else { return }
    stage = .sending
    let typed = title.trimmingCharacters(in: .whitespacesAndNewlines), name = Sharing.clipped(typed.isEmpty ? draft.title : typed, 500)
    guard let thing = made(draft, name: name, account: account) else {
      stage = .said("That’s too long to share.", more: "Save it as a file, then share the file.", sent: false)
      return
    }
    guard Sharing.keep(thing, from: draft.folder, shelf: shelf) else {
      stage = .said("That couldn’t be saved.", more: "This iPhone may be full.", sent: false)
      return
    }
    // (it’s no longer a draft, so closing the sheet leaves it alone)
    self.draft = nil
    stage = ending(for: thing, await Sharing.goesAtOnce(thing) ? Sharing.sendSoon(thing.id, within: 25) : thing.toSend ? .waiting : .sent)
    if case .said(_, more: _, sent: true) = stage {
      try? await Task.sleep(nanoseconds: 1_500_000_000)
      leave()
    }
  }

  func leave() {
    guard !gone else { return }
    left()
    close()
  }

  /// The sheet has gone, whoever closed it.
  func left() {
    gone = true
    discard(draft)
    draft = nil
  }

  private func discard(_ draft: ShareDraft?) {
    if let draft { try? FileManager.default.removeItem(at: draft.folder) }
  }

  private func made(_ draft: ShareDraft, name: String, account: String) -> SharedThing? {
    var files = draft.files, text = draft.text
    if place == .library, files.count == 1, isNamed {
      let one = files[0]
      files[0] = SharedFile(name: Sharing.fileName(name, was: one.name), mime: one.mime, size: one.size, stored: one.stored)
    }
    if let words = text {
      // A task’s notes are shorter than a note, so long words go with it as a file.
      if place == .task, words.utf16.count + (draft.link?.utf16.count ?? 0) + 1 > Sharing.longestNotes {
        let bytes = Data(words.utf8)
        do { try bytes.write(to: draft.folder.appendingPathComponent("words"), options: .completeFileProtectionUntilFirstUserAuthentication) } catch { return nil }
        files.append(SharedFile(name: Sharing.fileName(name, was: "words.txt"), mime: "text/plain", size: bytes.count, stored: "words"))
        text = nil
      } else if place == .library, words.utf8.count > Sharing.longestText {
        return nil
      }
    }
    let now = Date(), day: String?
    switch due {
    case .someday: day = nil
    case .today: day = Sharing.day(now)
    case .tomorrow: day = Calendar.current.date(byAdding: .day, value: 1, to: now).map { Sharing.day($0) }
    }
    return SharedThing(id: UUID(), account: account, at: now, place: place, title: name, text: text, link: draft.link, due: place == .task ? day : nil, files: files)
  }

  private func ending(for thing: SharedThing, _ outcome: SharedOutcome) -> Stage {
    switch outcome {
    case .refused(let why): return .said("That couldn’t be added.", more: why, sent: false)
    case .signedOut: return .said("Sign in to InFlite first.", more: "This iPhone has been signed out, so nothing was kept.", sent: false)
    case .sent where thing.place == .fitness: return .said("Saved on this iPhone.", more: "It’ll be in Fitness when you next open InFlite.", sent: false)
    case .waiting where thing.toSeal: return .said("Saved on this iPhone.", more: "It’ll be in Library when you next open InFlite.", sent: false)
    case .waiting: return .said("Saved on this iPhone.", more: "It’ll be sent when you next open InFlite.", sent: false)
    case .sent where thing.toSeal: return .said("Saved on this iPhone.", more: "It’ll be in Library when you next open InFlite.", sent: false)
    case .sent: return .said(thing.place == .task ? "Task added" : "In your Library", more: nil, sent: true)
    }
  }
}

struct ShareSheet: View {
  @ObservedObject var model: ShareModel
  @State private var sky = HourSky.at(Date())

  var body: some View {
    ScrollView {
      VStack(alignment: .leading, spacing: Look.space5) {
        Text("Share to InFlite")
          .font(Look.text(6).bold())
          .accessibilityAddTraits(.isHeader)
        switch model.stage {
        case .reading: ProgressView("Getting it ready").tint(OnSky.words).frame(maxWidth: .infinity, minHeight: Look.tap)
        case .asking: asking
        case .sending: ProgressView("Saving").tint(OnSky.words).frame(maxWidth: .infinity, minHeight: Look.tap)
        case .said(let what, more: let more, sent: _): said(what, more)
        }
      }
      .padding(Look.space5)
      .frame(maxWidth: .infinity, alignment: .leading)
    }
    .scrollBounceBehavior(.basedOnSize)
    .font(Look.text(4))
    .foregroundStyle(OnSky.words)
    .tint(OnSky.accent)
    .background { SkyPicture(sky: sky, shore: 0.84).ignoresSafeArea() }
    // (the keyboard and the cursor too: the sky’s always deep)
    .environment(\.colorScheme, .dark)
  }

  @ViewBuilder private var asking: some View {
    ShareChoice(label: "Where to put it", all: model.places, value: $model.place)
    if model.isNamed {
      VStack(alignment: .leading, spacing: Look.space2) {
        Text("Title").font(Look.text(2)).foregroundStyle(OnSky.quiet).accessibilityHidden(true)
        TextField("Title", text: $model.title)
          .padding(.horizontal, Look.space4)
          .frame(minHeight: Look.tap)
          .skyGlass(Look.corner)
      }
    }
    if model.place == .task {
      VStack(alignment: .leading, spacing: Look.space2) {
        Text("Due").font(Look.text(2)).foregroundStyle(OnSky.quiet).accessibilityHidden(true)
        ShareChoice(label: "Due", all: ShareModel.Due.allCases.map { ($0, $0.rawValue) }, value: $model.due)
      }
    }
    if let holds { Text(holds).font(Look.text(2)).foregroundStyle(OnSky.quiet) }
    Button { Task { await model.save() } } label: { ShareLabel(words: model.place == .task ? "Add task" : model.place == .fitness ? "Add to Fitness" : "Save to Library", look: .main) }
      .buttonStyle(.plain)
    Button { model.leave() } label: { ShareLabel(words: "Cancel", look: .glass) }
      .buttonStyle(.plain)
  }

  /// What’s going, when the title doesn’t say.
  private var holds: String? {
    guard let draft = model.draft else { return nil }
    var said: [String] = []
    if draft.files.count > 1 { said.append("\(draft.files.count) files.") }
    if draft.training == .route, model.place == .library { said.append(draft.files.count == 1 ? "It’s a route. You can keep it as one from Library." : "They’re routes. You can keep them as that from Library.") }
    if draft.missed > 0 { said.append(draft.missed == 1 ? "1 thing couldn’t be included." : "\(draft.missed) things couldn’t be included.") }
    return said.isEmpty ? nil : said.joined(separator: " ")
  }

  @ViewBuilder private func said(_ what: String, _ more: String?) -> some View {
    VStack(alignment: .leading, spacing: Look.space2) {
      Text(what)
      if let more { Text(more).foregroundStyle(OnSky.quiet) }
    }
    .accessibilityElement(children: .combine)
    .onAppear { UIAccessibility.post(notification: .announcement, argument: [what, more].compactMap { $0 }.joined(separator: " ")) }
    Button { model.leave() } label: { ShareLabel(words: "Done", look: .main) }
      .buttonStyle(.plain)
  }
}

/// A button’s words, across the sheet.
private struct ShareLabel: View {
  /// The one that finishes it, one that’s chosen, and any other.
  enum Kind { case main, chosen, glass }
  let words: String
  let look: Kind

  var body: some View {
    let label = Text(words)
      .font(Look.text(4).bold())
      .foregroundStyle(look == .main ? OnSky.onAccent : look == .chosen ? Color(red: 0.08, green: 0.10, blue: 0.22) : OnSky.words)
      .multilineTextAlignment(.center)
      .padding(.horizontal, Look.space3)
      .padding(.vertical, Look.space2)
      .frame(maxWidth: .infinity, minHeight: look == .main ? 50 : Look.tap)
    if look == .glass {
      label.skyGlass(Look.tap / 2, live: true)
    } else {
      label.background(look == .main ? OnSky.accent : Color.white, in: RoundedRectangle(cornerRadius: 25, style: .continuous)).contentShape(Rectangle())
    }
  }
}

/// A few choices, one of them chosen. One under another with the largest text.
private struct ShareChoice<Value: Hashable>: View {
  let label: String
  let all: [(Value, String)]
  @Binding var value: Value
  @Environment(\.dynamicTypeSize) private var type

  var body: some View {
    let row = type.isAccessibilitySize ? AnyLayout(VStackLayout(spacing: Look.space2)) : AnyLayout(HStackLayout(spacing: Look.space2))
    row {
      ForEach(all, id: \.0) { one, name in
        Button { value = one } label: { ShareLabel(words: name, look: value == one ? .chosen : .glass) }
          .buttonStyle(.plain)
          .accessibilityAddTraits(value == one ? .isSelected : [])
      }
    }
    .accessibilityElement(children: .contain)
    .accessibilityLabel(label)
  }
}
