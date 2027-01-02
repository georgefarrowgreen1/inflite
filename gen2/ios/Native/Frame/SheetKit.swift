import SwiftUI

/// The shapes of a sheet, each laid out for what it asks: a question, choose one, a form, when, who, find and tick, and something on its way. What can be done with a thing is a menu, which OverSheet has. The web says which (app/src/native/shape.ts).
///
/// All of them are as tall as what’s in them and shut when they’re pulled down. What’s typed is told as it’s typed, so none of it’s lost.
struct SheetKit: View {
  let paper: Paper
  let shape: SheetShape
  /// How tall its foot is, for what’s said over it.
  @Binding var foot: CGFloat
  @State private var tall: CGFloat = 0
  @State private var head: CGFloat = 0
  @Environment(\.dynamicTypeSize) private var type

  private var most: CGFloat { (Screen.window?.bounds.height ?? 800) * 0.88 }
  private var all: CGFloat { tall + head + foot }
  /// (for a question, both buttons are its own, one under the other where they need to be)
  private var split: (rest: [Part], acts: [Act]) {
    let its = FootActs(paper.parts, sheet: true)
    return (its.rest, its.acts)
  }

  var body: some View {
    let split = split
    VStack(spacing: 0) {
      VStack(spacing: 0) {
        SheetHead(title: paper.title, hasClose: hasClose(split.acts), bill: paper.purseBill)
        if let look = search(split.rest) { PartView(look).padding(.horizontal, Room.side).padding(.bottom, 10) }
      }
      .onGeometryChange(for: CGFloat.self) { $0.size.height } action: { head = $0 }
      ScrollView {
        SheetInside(parts: split.rest.filter { $0.id != search(split.rest)?.id }, shape: shape)
          .padding(.horizontal, Room.side)
          .padding(.top, 4)
          .padding(.bottom, 16)
          .onGeometryChange(for: CGFloat.self) { $0.size.height } action: { tall = $0 }
      }
      .scrollBounceBehavior(.basedOnSize)
      .scrollDismissesKeyboard(.interactively)
      if !split.acts.isEmpty { FootBar(acts: split.acts, ground: Room.sheet).onGeometryChange(for: CGFloat.self) { $0.size.height } action: { foot = $0 } }
    }
    .foregroundStyle(Ink.main)
    .environment(\.paperLook, .plain)
    .environment(\.focusOn, paper.focus)
    .environment(\.isOver, true)
    .presentationDetents(detents)
    .presentationDragIndicator(hasClose(split.acts) ? .visible : .hidden)
    .presentationCornerRadius(44)
    .presentationBackground(Room.sheet)
  }

  /// A question’s own answers shut it, where there are two or more. One with a single answer has to be left some other way.
  private func hasClose(_ acts: [Act]) -> Bool { shape != .ask || acts.count < 2 }
  /// Whether something’s looked for in it: always where it’s to find and tick, and where it’s who, if there’s a search.
  private var finds: Bool { shape == .find || shape == .who && search(paper.parts) != nil }
  /// (finding something keeps its height as what’s found comes and goes, so that the keyboard doesn’t have it jump)
  private var detents: Set<PresentationDetent> {
    if type.isAccessibilitySize || finds { return [.large] }
    return tall == 0 ? [.medium] : all > most ? [.large] : [.height(all)]
  }
  /// Where something’s looked for stays over what’s found.
  private func search(_ parts: [Part]) -> Part? {
    guard shape == .find || shape == .who else { return nil }
    return parts.first { if case .input(let p) = $0.what { p.kind == "search" } else { false } }
  }
}

private struct SheetHead: View {
  let title: String
  let hasClose: Bool
  /// One bill, or what’s like one: a face beside its name, and its day under it.
  var bill: PurseBillPart?
  @Environment(Native.self) private var native
  @Environment(\.dynamicTypeSize) private var type
  @ScaledMetric(relativeTo: .title) private var size: CGFloat = 26

  var body: some View {
    HStack(alignment: .top, spacing: 12) {
      if let bill, !type.isAccessibilitySize { FaceView(bill.face, size: 54).accessibilityHidden(true) }
      VStack(alignment: .leading, spacing: 2) {
        Text(title)
          .font(.system(size: bill == nil ? size : size * 0.9, weight: .bold))
          .tracking(-0.6)
          .multilineTextAlignment(.leading)
          .fixedSize(horizontal: false, vertical: true)
          .accessibilityAddTraits(.isHeader)
        if let bill { Text(bill.text).font(.subheadline.weight(bill.late == true ? .semibold : .regular)).foregroundStyle(bill.late == true ? AnyShapeStyle(Look.bad) : AnyShapeStyle(Ink.soft)).fixedSize(horizontal: false, vertical: true) }
      }
      .frame(maxWidth: .infinity, minHeight: bill == nil ? 46 : 54, alignment: .leading)
      // (read before anything else on it)
      .accessibilitySortPriority(2)
      if hasClose {
        Button { native.shut() } label: { CornerLabel(glyph: "close") }
          .dynamicTypeSize(...DynamicTypeSize.xxLarge)
          .buttonStyle(Pressing())
          .accessibilityLabel("Close")
          .accessibilityShowsLargeContentViewer { Label("Close", systemImage: Glyph.symbol("close")) }
      }
    }
    .padding(.leading, Room.side + FitsRoom.side)
    .padding(.trailing, Room.side + 4)
    .padding(.top, 22)
    .padding(.bottom, hasClose ? 8 : 0)
  }
}

private struct SheetInside: View {
  let parts: [Part]
  let shape: SheetShape

  var body: some View {
    VStack(alignment: .leading, spacing: 14) {
      switch shape {
      case .ask: words
      case .choose, .who, .find: rows
      case .done: ForEach(parts) { part in if case .going(let p) = part.what { SheetGoing(part: p) } else { quiet(part) } }
      case .when: when
      case .form, .acts: PartStack(parts: parts)
      }
    }
    .environment(\.rowIsTall, shape == .who)
  }

  private var words: some View { ForEach(parts) { quiet($0) } }
  /// Rows lie on the sheet itself, with a line between.
  private var rows: some View {
    ForEach(parts) { part in if case .list(let p) = part.what { SheetRows(part: p) } else { quiet(part) } }
  }
  /// The usual times first, each with its day at its end, and then any other.
  @ViewBuilder private var when: some View {
    let lists = parts.filter { if case .list = $0.what { true } else { false } }, others = parts.filter { if case .list = $0.what { false } else { true } }
    ForEach(lists) { part in if case .list(let p) = part.what { SheetRows(part: p) } }
    PartStack(parts: others)
  }
  @ViewBuilder private func quiet(_ part: Part) -> some View {
    if case .say(let p) = part.what, p.runs == nil, p.tone == nil { Text(p.text).font(.body).foregroundStyle(Ink.soft).fixedSize(horizontal: false, vertical: true).frame(maxWidth: .infinity, alignment: .leading).padding(.horizontal, FitsRoom.side) } else { PartView(part) }
  }
}

private struct SheetRows: View {
  let part: ListPart
  @Environment(\.rowIsTall) private var isTall

  var body: some View {
    VStack(alignment: .leading, spacing: 4) {
      if let title = part.title { PartTitle(title: title).padding(.horizontal, FitsRoom.side - 4) }
      VStack(spacing: 0) { ListRows(part: part) }.padding(.horizontal, FitsRoom.side - Room.card).environment(\.onCard, false)
    }
  }
}

/// How far it’s got, truly, and then a tick. It can be pulled away, and carries on.
private struct SheetGoing: View {
  let part: GoingPart
  @Environment(\.accessibilityReduceMotion) private var still
  private var isDone: Bool { (part.part ?? 0) >= 1 }

  var body: some View {
    VStack(alignment: .leading, spacing: 14) {
      HStack(spacing: 12) {
        if isDone { Image(systemName: "checkmark.circle.fill").font(.title.weight(.semibold)).foregroundStyle(Glow.gold).transition(still ? .opacity : .scale.combined(with: .opacity)) }
        Text(part.label).font(.title3.weight(.semibold)).foregroundStyle(Ink.main).fixedSize(horizontal: false, vertical: true)
      }
      if let much = part.part { ProgressView(value: RoomsSums.within(much)).tint(Glow.gold).scaleEffect(x: 1, y: 2, anchor: .center) } else { ProgressView().controlSize(.large) }
      if let said = part.said { Text(said).font(.body).monospacedDigit().foregroundStyle(Ink.soft) }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
    .padding(.horizontal, FitsRoom.side)
    .animation(still ? nil : Animation.small, value: isDone)
    .sensoryFeedback(.success, trigger: isDone) { _, now in now }
    .accessibilityElement(children: .combine)
  }
}

extension EnvironmentValues {
  /// Rows about a person have more room: a face, a name and what they can do.
  @Entry var rowIsTall: Bool = false
}
