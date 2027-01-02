import SwiftUI

extension EnvironmentValues {
  /// It’s a row of a card with others, so it says its name at its start and has no box of its own.
  @Entry var inRows: Bool = false
}

extension PickPart {
  /// So few, and so short, that they’re better side by side than in a menu.
  var isFew: Bool {
    (2...3).contains(items.count) && items.contains { $0.id == on } && items.allSatisfy { $0.label.count <= 13 } && items.reduce(0) { $0 + $1.label.count } <= 27
  }
}

/// Parts as they’re laid out: by themselves, or several on one card, as a form is.
struct LaidParts: Identifiable {
  let parts: [Part]
  let isCard: Bool
  var id: String { parts.first?.id ?? "" }

  /// What’s chosen or set with one press sits in a row with its name, together with the lists beside it. A letter is one piece, from who it’s to down to its end.
  static func of(_ parts: [Part]) -> [LaidParts] {
    var out: [LaidParts] = [], run: [Part] = []
    let letter = parts.contains { if case .write = $0.what { return true } else { return false } } || parts.contains { if case .people = $0.what { return true } else { return false } }
    func done() {
      if run.contains(where: { isField($0, letter) }) { out.append(LaidParts(parts: run, isCard: true)) } else { out += run.map { LaidParts(parts: [$0], isCard: false) } }
      run = []
    }
    for part in parts {
      if isField(part, letter) || isRows(part) { run.append(part) } else {
        done()
        out.append(LaidParts(parts: [part], isCard: false))
      }
    }
    done()
    return out
  }

  private static func isRows(_ part: Part) -> Bool {
    guard case .list(let list) = part.what else { return false }
    return list.title == nil && list.fold == nil
  }
  private static func isField(_ part: Part, _ letter: Bool) -> Bool {
    switch part.what {
    case .pick(let p): return !p.isFew
    case .input(let p): return ["date", "time", "datetime-local", "color"].contains(p.kind) || letter && p.kind != "long" && p.said == nil
    case .people, .write: return letter
    default: return false
    }
  }
}

/// Parts one after another, with a form’s fields together on a card.
struct PartsLaid: View {
  let parts: [Part]

  var body: some View {
    ForEach(LaidParts.of(parts)) { laid in
      if laid.isCard { FormCard(parts: laid.parts) } else if let part = laid.parts.first { PartView(part) }
    }
  }
}

private struct FormCard: View {
  let parts: [Part]
  @Environment(\.onCard) private var onCard

  var body: some View {
    let all = VStack(spacing: 0) {
      ForEach(Array(parts.enumerated()), id: \.element.id) { n, part in
        if n > 0 { RowLine(lead: 0) }
        if case .list(let list) = part.what { ListRows(part: list) } else { PartView(part).environment(\.inRows, true) }
      }
    }
    if onCard { all.padding(.horizontal, -Room.card) } else { all.clipShape(RoundedRectangle(cornerRadius: 26, style: .continuous)).card() }
  }
}

// MARK: - A field and its name

/// A field with its name over it or before it, and what’s wrong or worth knowing under it.
struct Labelled<Inside: View>: View {
  let label: String
  var hint: String?
  var error: String?
  var off: Bool?
  /// In a row, it takes all the room after its name. (Otherwise it’s at the end.)
  var fills = false
  @ViewBuilder let inside: () -> Inside
  @Environment(\.inRows) private var inRows
  @Environment(\.dynamicTypeSize) private var type
  @Environment(\.accessibilityReduceMotion) private var still

  var body: some View {
    Group { if inRows { row } else { box } }
      .animation(still ? nil : Animation.small, value: error)
  }

  private var box: some View {
    VStack(alignment: .leading, spacing: 7) {
      if !label.isEmpty { Text(label).font(.subheadline.weight(.semibold)).foregroundStyle(Ink.soft).padding(.horizontal, 4).accessibilityHidden(true) }
      its
      under.padding(.horizontal, 4)
    }
    .frame(maxWidth: .infinity, alignment: .leading)
    .fixedSize(horizontal: false, vertical: true)
  }

  private var row: some View {
    VStack(alignment: .leading, spacing: 4) {
      if type.isAccessibilitySize {
        name
        its.frame(maxWidth: .infinity, alignment: .leading)
      } else {
        HStack(alignment: .center, spacing: 12) {
          if fills { name.fixedSize() } else { name.frame(maxWidth: .infinity, alignment: .leading) }
          its.frame(maxWidth: fills ? .infinity : nil, alignment: fills ? .leading : .trailing)
        }
      }
      under
    }
    .padding(.horizontal, Room.card)
    .padding(.vertical, 8)
    .frame(maxWidth: .infinity, minHeight: fills ? 54 : RowView.tall, alignment: .leading)
  }

  private var name: some View {
    Text(label)
      .font(fills ? Font.body : Font.body.weight(.semibold))
      .tracking(-0.2)
      .foregroundStyle(fills ? AnyShapeStyle(Ink.soft) : AnyShapeStyle(Ink.main))
      .multilineTextAlignment(.leading)
      .accessibilityHidden(true)
  }
  private var its: some View { inside().opacity(off == true ? 0.5 : 1).disabled(off == true) }

  @ViewBuilder private var under: some View {
    if let error {
      Label { Text(error) } icon: { Image(systemName: "exclamationmark.circle.fill") }
        .font(.footnote.weight(.medium))
        .foregroundStyle(Look.bad)
        .transition(.opacity)
    } else if let hint {
      Text(hint).font(.footnote).foregroundStyle(Ink.soft)
    }
  }
}

/// A box to type or choose in: filled, with a ring round it while it’s being typed in. In a row of a card there’s none.
struct Boxed: ViewModifier {
  var isBad = false
  var isIn = false
  @Environment(\.onCard) private var onCard
  @Environment(\.inRows) private var inRows
  @Environment(\.accessibilityReduceMotion) private var still

  @ViewBuilder func body(content: Content) -> some View {
    if inRows { content.frame(minHeight: Look.tap) } else { filled(content) }
  }

  private func filled(_ content: Content) -> some View {
    let shape = RoundedRectangle(cornerRadius: 18, style: .continuous), row = content.padding(.horizontal, Room.card).frame(maxWidth: .infinity, minHeight: 54, alignment: .leading)
    return Group { if onCard { row.background(Ink.fill, in: shape) } else { row.card(18) } }
      .overlay { shape.strokeBorder(isBad ? AnyShapeStyle(Look.bad) : AnyShapeStyle(Glow.words), lineWidth: 1.5).opacity(isBad || isIn ? 1 : 0) }
      .animation(still ? nil : .easeOut(duration: 0.18), value: isIn)
      .contentShape(shape)
  }
}

// MARK: - The main button, at the foot

/// What’s done with it all, kept within reach: a page’s one main button and what goes with it, over a soft edge above the menu or the keyboard.
struct FootActs {
  var rest: [Part]
  var acts: [Act]

  /// `sheet`: whatever’s last to press is at its foot, whether one stands out or not.
  init(_ parts: [Part], sheet: Bool = false) {
    rest = parts
    acts = []
    var mains = 0, at: Int?
    for (n, part) in parts.enumerated() {
      guard case .acts(let p) = part.what else { continue }
      let its = p.acts.filter { $0.kind == .go }.count
      mains += its
      if its > 0 || sheet { at = n }
    }
    guard let at, parts.count > 1, mains == 1 || sheet && mains == 0, case .acts(let last) = parts[at].what, last.acts.count <= 4 else { return }
    // (one that’s about what’s under a heading of its own stays there; and what’s chosen in a menu isn’t what’s done with it all)
    let isEnd = parts[(at + 1)...].allSatisfy { if case .say(let p) = $0.what { return p.runs == nil } else { return false } }
    guard isEnd || mains == 1 && !parts[..<at].contains(where: { if case .head = $0.what { return true } else { return false } }) else { return }
    let main = last.acts.filter { $0.kind == .go }, other = last.acts.filter { $0.kind != .go }
    if main.isEmpty || other.count < 2 || other.count == 2 && other.allSatisfy({ $0.glyph != nil && $0.sure == nil }) {
      acts = other + main
      rest.remove(at: at)
    } else {
      acts = main
      rest[at] = Part(id: parts[at].id, .acts(ActsPart(acts: other)))
    }
  }
}

struct FootBar: View {
  let acts: [Act]
  var ground: Color = Room.ground
  @Environment(\.paperLook) private var look

  /// With one that stands out, the others are only their glyphs beside it.
  private var round: [Act] { acts.contains { $0.kind == .go } ? acts.filter { $0.kind != .go && $0.glyph != nil } : [] }

  var body: some View {
    let round = round, wide = acts.filter { act in !round.contains { $0.id == act.id } }
    HStack(spacing: 9) {
      ForEach(round) { act in RoundAct(act: act) }
      ActsRow(acts: wide)
    }
    .padding(.horizontal, Room.side)
    .padding(.top, 14)
    .padding(.bottom, 10)
    .frame(maxWidth: Room.widest)
    .frame(maxWidth: .infinity)
    .background {
      if look != .full {
        LinearGradient(stops: [.init(color: ground.opacity(0), location: 0), .init(color: ground.opacity(0.94), location: 0.36), .init(color: ground, location: 1)], startPoint: .top, endPoint: .bottom)
          .padding(.top, -14)
          .ignoresSafeArea(edges: .bottom)
          .allowsHitTesting(false)
      }
    }
  }
}

private struct RoundAct: View {
  let act: Act
  @State private var asks = false
  /// The one of its menu that’s asked about first.
  @State private var asked: Act?
  @Environment(Native.self) private var native

  var body: some View {
    Group {
      if let acts = act.acts, !acts.isEmpty { menu(acts) } else {
        Button { if act.sure != nil { asks = true } else { native.press(act) } } label: { face }.buttonStyle(Pressing())
      }
    }
    .disabled(act.off == true)
    .opacity(act.off == true ? 0.5 : 1)
    .accessibilityLabel(act.label)
    .modifier(Asking(act: asked ?? act, asks: $asks))
  }
  private var face: some View {
    Glyph(act.glyph ?? "more", size: 21).dynamicTypeSize(...DynamicTypeSize.xxLarge).foregroundStyle(act.kind == .danger ? AnyShapeStyle(Look.bad) : AnyShapeStyle(Ink.main)).frame(width: 54, height: 54).background(Room.paper, in: Circle()).contentShape(Circle())
  }
  /// What else can be done with it, in Apple’s own menu.
  private func menu(_ acts: [Act]) -> some View {
    Menu {
      ForEach(acts) { one in
        Button(role: one.kind == .danger ? ButtonRole.destructive : nil) {
          if one.sure == nil { native.press(one) } else {
            asked = one
            asks = true
          }
        } label: { MenuWords(act: one) }
          .disabled(one.off == true)
      }
    } label: { face }
      .menuOrder(.fixed)
  }
}
