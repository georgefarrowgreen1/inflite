import SwiftUI

/// What’s open over a page: a short question is the iPhone’s own alert, and everything else is a sheet.
struct AskedOver: ViewModifier {
  let native: Native
  let isOn: Bool
  @State private var asked = AskedSums()
  /// When the last of them went.
  @State private var left: Date?

  private var over: Paper? { isOn ? native.over : nil }

  func body(content: Content) -> some View {
    content
      .sheet(isPresented: Binding(get: { over != nil && asked.way == .sheet }, set: { if !$0, isOn { native.shut() } })) {
        if let over = native.over { OverSheet(paper: over).environment(native).environment(Stage.shared) }
      }
      // (a button is all that shuts it, and says so itself: told here as well, the web would shut what was just answered)
      .alert(over?.title ?? "", isPresented: Binding(get: { over != nil && asked.way == .alert }, set: { _ in })) { buttons } message: { Text(over.map(AskedSums.words) ?? "") }
      .onChange(of: native.over, initial: true) { _, now in comes(now) }
      .task(id: asked.way == .waits) {
        guard asked.way == .waits else { return }
        try? await Task.sleep(nanoseconds: UInt64(AskedSums.patience * 1_000_000_000))
        if !Task.isCancelled { asked.waited() }
      }
  }

  @ViewBuilder private var buttons: some View {
    let acts = over.map(AskedSums.acts) ?? [], leaves = AskedSums.leaves(acts)
    ForEach(acts) { act in
      Button(act.label, role: role(act, leaves: acts.count > 1 ? leaves : nil)) {
        asked.answered()
        native.press(act)
      }
    }
    if leaves == nil {
      Button("Cancel", role: .cancel) {
        asked.answered()
        native.shut()
      }
    }
  }

  private func role(_ act: Act, leaves: String?) -> ButtonRole? {
    if act.kind == .danger { return .destructive }
    return act.id == leaves ? .cancel : nil
  }

  private func comes(_ now: Paper?) {
    if now == nil, asked.way != .none { left = Date() }
    let isGoing = asked.way == .waits || asked.way == .none && left.map { Date().timeIntervalSince($0) < AskedSums.goes } == true
    guard isGoing, now != nil else { return asked.comes(now) }
    Task { @MainActor in
      // (the last one’s still going, and the phone lets nothing else come until it has)
      try? await Task.sleep(nanoseconds: UInt64(AskedSums.goes * 1_000_000_000))
      asked.comes(native.over)
    }
  }
}
