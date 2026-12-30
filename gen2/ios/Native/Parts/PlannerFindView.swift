import SwiftUI

/// The field at the planner’s top, between the corner’s buttons, and what was found under it.
struct PlannerFindView: View {
  let find: PlannerBit.Find
  @Binding var isIn: Bool
  @State private var typed = ""
  @State private var echo = Echo()
  @FocusState private var focus: Bool
  @Environment(Native.self) private var native
  @Environment(\.accessibilityReduceMotion) private var still

  var body: some View {
    VStack(spacing: 8) {
      box.frame(height: PageTop.tall)
      if focus || find.says != nil { found.padding(.horizontal, -56).transition(.opacity) }
    }
    .animation(still ? nil : Animation.small, value: focus)
    .animation(still ? nil : Animation.small, value: find)
    .onAppear { typed = find.value }
    .onChange(of: find.value) { _, now in if let says = echo.came(now, over: typed) { typed = says } }
    .onChange(of: typed) { _, now in
      guard now != find.value || !echo.isStill else { return }
      echo.sent(now)
      native.press("find", value: now)
    }
    .onChange(of: find.wants) { _, now in if now != nil { focus = true } }
    .onChange(of: focus) { _, now in
      if isIn != now { isIn = now }
      if !now { native.press("find:out") }
    }
    .onChange(of: isIn) { _, now in if focus != now { focus = now } }
  }

  private var box: some View {
    HStack(spacing: 8) {
      Glyph("search", size: 18).foregroundStyle(Ink.soft)
      field
      if !typed.isEmpty {
        Button { typed = "" } label: { Image(systemName: "xmark.circle.fill").foregroundStyle(Ink.soft).frame(width: Look.tap, height: Look.tap).contentShape(Rectangle()) }
          .buttonStyle(.plain)
          .padding(.trailing, -14)
          .accessibilityLabel("Clear")
      }
    }
    .padding(.horizontal, 15)
    .frame(height: 46)
    .glass(23, live: true)
    .contentShape(Capsule())
    .onTapGesture { focus = true }
    .dynamicTypeSize(...DynamicTypeSize.xxLarge)
  }
  private var field: some View {
    TextField(find.hint, text: $typed, prompt: Text(find.hint).foregroundStyle(Ink.soft))
      .font(.body)
      .foregroundStyle(Ink.main)
      .tint(Glow.words)
      .lineLimit(1)
      .minimumScaleFactor(0.8)
      .autocorrectionDisabled()
      .submitLabel(.search)
      .focused($focus)
      .onSubmit { native.press("find:enter") }
  }

  private var found: some View {
    VStack(alignment: .leading, spacing: 0) {
      if focus, !find.items.isEmpty { rows }
      if let says = find.says { Text(says).font(.subheadline).foregroundStyle(Ink.main).fixedSize(horizontal: false, vertical: true).padding(.horizontal, Room.card).padding(.vertical, 13) }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
    .clipShape(RoundedRectangle(cornerRadius: 24, style: .continuous))
    .glass(24)
    .environment(\.onCard, true)
  }
  /// (they’re few, and scrolled only where the words are very large or the phone’s very small)
  private var rows: some View {
    ScrollView {
      VStack(spacing: 0) {
        ForEach(Array(find.items.enumerated()), id: \.element.id) { at, row in
          if at > 0 { RowLine(lead: row.lead) }
          RowView(row)
        }
      }
      .simultaneousGesture(TapGesture().onEnded { focus = false })
    }
    .scrollBounceBehavior(.basedOnSize)
    .frame(maxHeight: 330)
    .fixedSize(horizontal: false, vertical: true)
  }
}
