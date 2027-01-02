import SwiftUI

/// A long list: its name large, what it can be narrowed to on one piece of glass, and its rows in groups. Only what’s on the screen is made, so thousands of them scroll as a few do.
struct ListPage: View {
  private let paper: Paper
  /// The one row that’s been pulled aside.
  @State private var open: String?
  /// The last row that more was asked for at, so that it’s asked once.
  @State private var asked: String?
  @State private var seen = RowsSeen()
  @Environment(Native.self) private var native
  @Environment(Stage.self) private var stage
  @Environment(\.dynamicTypeSize) private var type
  @Environment(\.accessibilityReduceMotion) private var still

  init(_ paper: Paper) { self.paper = paper }

  var body: some View {
    if let long = paper.long {
      let its = long.its, others = paper.parts.filter { $0.id != long.id }, near = its.next == nil ? nil : its.near
      ScrollViewReader { reader in
        PageScroll(paper, says: its.says == nil ? paper.says : "") {
          LazyVStack(alignment: .leading, spacing: 0) {
            LongTop(part: its)
            if !others.isEmpty { FitsUnder(others).padding(.bottom, 12) }
            LongRows(part: its, id: long.id, open: $open, seen: seen) { more(its, near) }
            if paper.hasMore { NewerLine().padding(.top, 14) }
            if its.next != nil || paper.waiting == true { ProgressView().frame(maxWidth: .infinity, minHeight: 60).accessibilityLabel("Opening more") }
          }
          .padding(.trailing, hasEdge(its) ? 14 : 0)
        }
        .overlay(alignment: .trailing) {
          if hasEdge(its), let edge = its.edge { LongEdge(edge: edge) { group in withAnimation(still ? nil : .easeOut(duration: 0.2)) { reader.scrollTo("group:\(group)", anchor: .top) } } }
        }
      }
      .safeAreaInset(edge: .bottom, spacing: 0) { if let chosen = its.chosen { LongChosen(chosen: chosen).transition(still ? .opacity : .move(edge: .bottom).combined(with: .opacity)) } }
      .animation(still ? nil : Animation.small, value: its.chosen == nil)
      .environment(\.arrows, true)
      // (the row that’s ten from the end may be one that’s on the screen already, or gone by, where only a few came or some have been taken out)
      .onChange(of: near) { _, near in more(its, near) }
      .onChange(of: tools, initial: true) { _, now in
        if let now { stage.tools = now } else if stage.tools?.at == paper.at { stage.tools = nil }
      }
      .onDisappear { if stage.tools?.at == paper.at { stage.tools = nil } }
    }
  }
  /// Search and +, over the menu while this page shows.
  private var tools: StageTools? { native.path == paper.at ? paper.tools.map { StageTools(at: paper.at, search: $0.search, add: $0.add) } : nil }

  private func hasEdge(_ its: LongPart) -> Bool { (its.edge?.count ?? 0) > 2 && !type.isAccessibilitySize }
  private func more(_ its: LongPart, _ near: String?) {
    guard let next = its.next, let near, asked != near, its.isNear(seen.ids) else { return }
    asked = near
    native.press(next)
  }
}

/// The rows that are on the screen, or about to be, kept without drawing the page again as they come and go.
@MainActor final class RowsSeen {
  var ids: Set<String> = []
}

/// How many there are and who with, what it’s narrowed to, and somewhere to look.
private struct LongTop: View {
  let part: LongPart
  @Environment(Native.self) private var native

  var body: some View {
    VStack(alignment: .leading, spacing: 14) {
      if let says = part.says {
        HStack(spacing: 8) {
          Text(says).font(.body).foregroundStyle(Ink.soft).fixedSize(horizontal: false, vertical: true)
          if let faces = part.faces, !faces.isEmpty { HStack(spacing: -6) { ForEach(faces.prefix(4), id: \.id) { FaceView($0, size: 25) } }.accessibilityHidden(true) }
        }
        .padding(.horizontal, 4)
        .padding(.top, -12)
      }
      if let find = part.find { ReadPartView(part: Part(id: find.id, .input(InputPart(label: find.label, kind: "search", value: find.value, holds: find.label)))) }
      if let chips = part.chips, chips.items.count > 1 { LongChips(chips: chips) { native.press(chips.id, value: $0) } }
    }
    .padding(.bottom, 14)
  }
}

private struct LongChips: View {
  let chips: LongPart.Chips
  let choose: (String) -> Void
  @Environment(\.colorScheme) private var scheme
  @Environment(\.accessibilityReduceMotion) private var still
  @Namespace private var space

  var body: some View {
    ViewThatFits(in: .horizontal) {
      HStack(spacing: 0) { ForEach(chips.items) { one($0) } }.padding(4).glass(25).animation(still ? nil : Animation.small, value: chips.on)
      // (more of them, or longer words, than one line has room for)
      KindChips(label: "Show", items: chips.items.map { ChoosePart.Item(id: $0.id, label: [$0.label, $0.n].compactMap { $0 }.joined(separator: " ")) }, on: chips.on, choose: choose)
    }
    .sensoryFeedback(.selection, trigger: chips.on)
  }
  private func one(_ item: LongPart.Chips.Item) -> some View {
    let isOn = item.id == chips.on
    return Button { if !isOn { choose(item.id) } } label: {
      HStack(spacing: 6) {
        Text(item.label).fontWeight(isOn ? .bold : .medium).foregroundStyle(Ink.main)
        if let n = item.n { Text(n).monospacedDigit().foregroundStyle(Ink.soft) }
      }
      .font(.callout)
      .lineLimit(1)
      .fixedSize()
      .padding(.horizontal, 12)
      .frame(maxWidth: .infinity, minHeight: 42)
      .background { if isOn { Capsule().fill(scheme == .dark ? Color.white.opacity(0.19) : Color.white).matchedGeometryEffect(id: "on", in: space) } }
      .contentShape(Rectangle())
    }
    .buttonStyle(.plain)
    .accessibilityLabel([item.label, item.n].compactMap { $0 }.joined(separator: ", "))
    .accessibilityAddTraits(isOn ? .isSelected : [])
  }
}

extension LongPart.One {
  var lead: CGFloat { mini == nil ? row.lead : 44 }
}

/// The groups and their rows, for whatever they’re stacked in.
struct LongRows: View {
  let part: LongPart
  let id: String
  var open: Binding<String?> = .constant(nil)
  var seen: RowsSeen?
  /// Told as each comes onto the screen.
  var more: () -> Void = {}

  private var lead: CGFloat { part.groups.flatMap { $0.rows.prefix(40) }.map(\.lead).max() ?? 0 }

  var body: some View {
    if part.groups.allSatisfy(\.rows.isEmpty), let none = part.none { DeepSayView(part: none).padding(.top, 20) }
    let lead = lead
    ForEach(part.groups) { group in
      if let head = group.head { Text(head).font(.subheadline.weight(.semibold)).foregroundStyle(Ink.soft).padding(.horizontal, 8).padding(.top, 20).padding(.bottom, 4).accessibilityAddTraits(.isHeader).id("group:\(group.id)") }
      ForEach(group.rows) { one in
        LongRow(one: one, lead: lead, isFirst: one.id == group.rows.first?.id, open: open)
          .onAppear {
            guard let seen else { return }
            seen.ids.insert(one.id)
            more()
          }
          .onDisappear { seen?.ids.remove(one.id) }
      }
    }
  }
}

/// A row that a pull to the left moves aside, for the one or two things that can be done with it. They stay until one’s pressed or another row is pulled.
private struct LongRow: View {
  let one: LongPart.One
  let lead: CGFloat
  let isFirst: Bool
  @Binding var open: String?
  @State private var pulled: CGFloat = 0
  @State private var wide: CGFloat = 0
  @State private var asks = false
  @State private var asked: Act?
  @Environment(Native.self) private var native
  @Environment(\.accessibilityReduceMotion) private var still

  private var isOpen: Bool { open == one.id }
  private var away: CGFloat { min(0, max(-wide - 40, (isOpen ? -wide : 0) + pulled)) }

  var body: some View {
    VStack(spacing: 0) {
      if !isFirst { RowLine(lead: one.lead == 0 ? 0 : lead) }
      RowView(one.row)
        .environment(\.rowLead, lead)
        .environment(\.rowMini, one.mini)
        .allowsHitTesting(!isOpen)
        .offset(x: away)
        .overlay { if isOpen { Color.clear.contentShape(Rectangle()).offset(x: away).onTapGesture { goes(nil) }.accessibilityHidden(true) } }
        .background(alignment: .trailing) { if away < 0 { behind } }
        .clipped()
        .gesture(SidePull(right: isOpen, left: !one.swipe.isEmpty && !isOpen, moved: { pulled = $0 }, ended: { letGo($0) }))
    }
    .background { if !one.swipe.isEmpty { buttons.hidden().accessibilityHidden(true).fixedSize().onGeometryChange(for: CGFloat.self) { $0.size.width } action: { wide = $0 } } }
    .padding(.horizontal, -8)
    .modifier(Asking(act: asked ?? Act(id: one.id, label: ""), asks: $asks))
    .sensoryFeedback(.impact(weight: .light), trigger: isOpen) { _, now in now }
    .accessibilityActions { ForEach(one.swipe) { act in Button(act.label) { does(act) } } }
  }

  private var behind: some View { buttons.fixedSize().opacity(Double(min(1, -away / max(1, wide)))).scaleEffect(still ? 1 : min(1, 0.7 + 0.3 * -away / max(1, wide)), anchor: .trailing) }
  private var buttons: some View {
    HStack(spacing: 8) {
      ForEach(one.swipe) { act in
        Button { does(act) } label: {
          HStack(spacing: 7) {
            if let glyph = act.glyph { Glyph(glyph, size: 18) }
            Text(act.label).font(.callout.weight(.semibold)).lineLimit(1)
          }
          .foregroundStyle(act.kind == .danger ? AnyShapeStyle(Look.bad) : AnyShapeStyle(Ink.main))
          .padding(.horizontal, 15)
          .frame(minHeight: 44)
          .glass(22)
        }
        .buttonStyle(Pressing())
      }
    }
    .dynamicTypeSize(...DynamicTypeSize.xxLarge)
    .padding(.leading, 10)
    .padding(.trailing, 12)
  }

  private func letGo(_ x: CGFloat) {
    let to = (isOpen ? -wide : 0) + x
    goes(to < -wide * 0.5 ? one.id : nil)
  }
  private func goes(_ to: String?) {
    withAnimation(still ? nil : Animation.small) {
      pulled = 0
      if to != nil || isOpen { open = to }
    }
  }
  private func does(_ act: Act) {
    goes(nil)
    if act.sure == nil { native.press(act) } else {
      asked = act
      asks = true
    }
  }
}

/// What’s done with the ones that are chosen.
private struct LongChosen: View {
  let chosen: LongPart.Chosen

  var body: some View {
    VStack(spacing: 8) {
      HStack(spacing: 8) {
        Text(chosen.says).font(.subheadline.weight(.semibold)).monospacedDigit().foregroundStyle(Ink.main).contentTransition(.numericText()).frame(maxWidth: .infinity, alignment: .leading)
        ForEach(chosen.acts.filter { $0.acts?.isEmpty == false }) { act in LongMenu(act: act) }
      }
      .padding(.leading, 6)
      .frame(minHeight: 30)
      ActsRow(acts: chosen.acts.filter { $0.acts == nil })
    }
    .padding(14)
    .glass(28)
    .padding(.horizontal, Room.side)
    .padding(.vertical, 8)
    .frame(maxWidth: Room.widest)
    .frame(maxWidth: .infinity)
  }
}

/// The rest of what can be done with them.
private struct LongMenu: View {
  let act: Act
  @Environment(Native.self) private var native

  var body: some View {
    Menu {
      ForEach(act.acts ?? []) { one in Button(role: one.kind == .danger ? .destructive : nil) { native.press(one) } label: { MenuWords(act: one) }.disabled(one.off == true) }
    } label: {
      Text(act.label).font(.subheadline.weight(.semibold)).foregroundStyle(Ink.main).padding(.horizontal, 14).frame(minHeight: Look.tap).background { Capsule().fill(Ink.fill).padding(.vertical, 5) }.contentShape(Rectangle())
    }
    .menuOrder(.fixed)
  }
}

/// Months down the edge: a finger along them goes straight to each.
private struct LongEdge: View {
  let edge: [LongPart.Edge]
  let goes: (String) -> Void
  @State private var at: Int?
  /// (a finger that’s taken away is never said to have ended, and the month would stay lit)
  @GestureState private var isDown = false
  @State private var tall: CGFloat = 0

  var body: some View {
    VStack(spacing: 0) {
      ForEach(edge.indices, id: \.self) { n in
        Text(edge[n].label).font(.system(size: 11, weight: n == at ? .bold : .semibold)).foregroundStyle(n == at ? AnyShapeStyle(Ink.main) : AnyShapeStyle(Ink.soft)).lineLimit(1).fixedSize().frame(minHeight: 14, maxHeight: 30)
      }
    }
    .frame(width: 44, alignment: .trailing)
    .padding(.trailing, 5)
    .onGeometryChange(for: CGFloat.self) { $0.size.height } action: { tall = $0 }
    .contentShape(Rectangle())
    .gesture(
      DragGesture(minimumDistance: 0)
        .updating($isDown) { _, down, _ in down = true }
        .onChanged { move in
          let n = min(edge.count - 1, max(0, Int(move.location.y / max(1, tall) * CGFloat(edge.count))))
          guard n != at else { return }
          at = n
          goes(edge[n].group)
        })
    .onChange(of: isDown) { _, now in if !now { at = nil } }
    .sensoryFeedback(.selection, trigger: at) { _, now in now != nil }
    .accessibilityElement(children: .ignore)
    .accessibilityLabel("Go to a month")
    .accessibilityValue(at.map { edge[$0].label } ?? "")
    .accessibilityAdjustableAction { way in
      let now = at ?? 0, to = min(edge.count - 1, max(0, way == .increment ? now + 1 : now - 1))
      at = to
      goes(edge[to].group)
    }
  }
}
