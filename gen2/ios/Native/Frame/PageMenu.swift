import Accessibility
import SwiftUI

/// The three places and Ask, floating at the foot. While they read down a page it draws in to one round button, and what’s next today goes
/// between it and Ask; it comes back as they scroll up, or when it’s pressed.
struct PageMenu: View {
  let path: String
  @EnvironmentObject private var native: Native
  @EnvironmentObject private var stage: Stage
  @Environment(\.accessibilityReduceMotion) private var still
  @Environment(\.accessibilityVoiceOverEnabled) private var spoken
  @Environment(\.accessibilitySwitchControlEnabled) private var switched
  @Environment(\.dynamicTypeSize) private var type
  @Environment(\.colorScheme) private var scheme
  @Namespace private var space

  private struct Place {
    let href: String
    let name: String
    let glyph: String
  }
  private static let places = [
    Place(href: "/", name: "Today", glyph: "day"), Place(href: "/people", name: "People", glyph: "people"),
    Place(href: "/library", name: "Library", glyph: "library"),
  ]

  /// Which of the three a page belongs to. Ask is none of them.
  static func place(_ path: String) -> String {
    if path.hasPrefix("/people") { return "/people" }
    if path == "/" || path.hasPrefix("/week") || path.hasPrefix("/settings") || path.hasPrefix("/day") || path.hasPrefix("/month") || path == "/new" { return "/" }
    return path == "/ask" ? "" : "/library"
  }
  /// The two that are lists have what’s next over the menu.
  static func strips(_ path: String) -> Bool { path == "/people" || path == "/library" }
  /// The next thing today, as Today’s own page says it.
  static func next(_ native: Native) -> PaperRow? {
    for part in native.papers["/"]?.parts ?? [] where part.id == "next" { if case .list(let list) = part.what { return list.rows.first } }
    return nil
  }

  private var isIn: String { Self.place(path) }
  private var isSmall: Bool { stage.tucked && !spoken && !switched && !type.isAccessibilitySize }
  private var next: PaperRow? { type.isAccessibilitySize || !Self.strips(path) ? nil : Self.next(native) }

  private func go(_ href: String) {
    if isSmall {
      withAnimation(still ? nil : Animation.menu) { stage.tucked = false }
    } else if path == href { stage.toTop += 1 } else { native.open(href) }
  }

  var body: some View {
    GlassTogether(spacing: 8) {
      VStack(spacing: 10) {
        if !isSmall, let next { strip(next) }
        HStack(spacing: 10) {
          tabs
          if isSmall { if let next { strip(next) } else { Spacer(minLength: 0) } }
          orb
        }
      }
    }
    .animation(still ? .easeInOut(duration: 0.15) : Animation.menu, value: isSmall)
    .animation(still ? .easeInOut(duration: 0.15) : Animation.menu, value: isIn)
    // (as in Apple’s own bars, it stays the size it is and shows itself large when it’s held)
    .dynamicTypeSize(...DynamicTypeSize.xLarge)
    .frame(maxWidth: 460)
    .padding(.horizontal, 20)
    .sensoryFeedback(.selection, trigger: isIn)
    .accessibilityElement(children: .contain)
    .accessibilityLabel("InFlite")
  }

  private var tabs: some View {
    HStack(spacing: 0) {
      ForEach(Self.places, id: \.href) { place in
        let isOn = isIn == place.href
        if !isSmall || isOn || isIn.isEmpty && place.href == "/" {
          Button { go(place.href) } label: { label(place, isOn: isOn) }
            .buttonStyle(Pressing())
            .accessibilityLabel(place.name)
            .accessibilityAddTraits(isOn ? .isSelected : [])
            .accessibilityShowsLargeContentViewer {
              Image(systemName: Glyph.symbol(place.glyph))
              Text(place.name)
            }
            .transition(.opacity)
        }
      }
    }
    .padding(4)
    .frame(width: isSmall ? Room.menu : nil, height: Room.menu)
    .frame(maxWidth: isSmall ? nil : .infinity)
    .glass(Room.menu / 2, live: true)
  }

  private func label(_ place: Place, isOn: Bool) -> some View {
    VStack(spacing: 2) {
      Image(systemName: Glyph.symbol(place.glyph) + (isOn ? ".fill" : "")).font(.system(size: 20, weight: .semibold)).frame(height: 24)
      if !isSmall { Text(place.name).font(.caption2.weight(.semibold)).lineLimit(1) }
    }
    .foregroundStyle(Ink.main)
    .frame(maxWidth: .infinity, maxHeight: .infinity)
    .background {
      if isOn { Capsule().fill(scheme == .dark ? Color.white.opacity(0.2) : Color.black.opacity(0.1)).matchedGeometryEffect(id: "on", in: space) }
    }
    .contentShape(Rectangle())
  }

  private var orb: some View {
    Button { native.open("/ask") } label: {
      AskOrb(size: 38, awake: path == "/ask")
        .frame(width: Room.menu, height: Room.menu)
        .glass(Room.menu / 2, live: true)
    }
    .buttonStyle(Pressing(small: 0.92))
    .accessibilityLabel("Ask")
    .accessibilityAddTraits(path == "/ask" ? .isSelected : [])
    .accessibilityShowsLargeContentViewer {
      Image(systemName: "sun.max.fill")
      Text("Ask")
    }
  }

  private func strip(_ row: PaperRow) -> some View {
    Button { native.open(row.href ?? "/") } label: {
      HStack(spacing: 10) {
        if let face = row.face { FaceView(face, size: 26) } else if let glyph = row.glyph { Glyph(glyph, size: 19) }
        Text(row.title).font(.subheadline.weight(.semibold)).lineLimit(1).frame(maxWidth: .infinity, alignment: .leading)
        if let end = row.end { Text(end).font(.subheadline).monospacedDigit().foregroundStyle(Ink.soft).lineLimit(1).fixedSize() }
      }
      .foregroundStyle(Ink.main)
      .padding(.horizontal, 16)
      .frame(height: Room.strip)
      .glass(Room.strip / 2, live: true)
    }
    .buttonStyle(Pressing())
    .matchedGeometryEffect(id: "next", in: space)
    .accessibilityLabel("Next, " + [row.title, row.end].compactMap { $0 }.joined(separator: ", "))
  }
}

/// The way back from a page.
struct BackWay {
  let label: String
  let go: () -> Void
}

/// Back, and what’s in the corner.
struct PageTop: View {
  let paper: Paper?
  let back: BackWay?
  @EnvironmentObject private var native: Native

  /// Two at most by themselves; the rest are behind “More”.
  private var acts: [Act] { paper?.acts ?? [] }
  private var out: [Act] { acts.count <= 2 ? acts : Array(acts.prefix(1)) }
  private var away: [Act] { acts.count <= 2 ? [] : Array(acts.dropFirst(1)) }

  static func has(_ paper: Paper?, back: Bool) -> Bool { back || paper?.acts?.isEmpty == false }
  /// With no way back, and only round ones in the corner, the title goes beside them and not under them: how much room they need.
  /// Over the lake the title’s always under them, where there’s room for it to be long.
  static func beside(_ paper: Paper?, back: Bool) -> CGFloat? {
    guard !back, paper?.look != .full, let acts = paper?.acts, !acts.isEmpty, acts.count > 2 || acts.allSatisfy({ $0.glyph != nil }) else { return nil }
    guard acts.count <= 2 || acts[0].glyph != nil else { return nil }
    return CGFloat(min(2, acts.count)) * (Look.tap + 8)
  }

  var body: some View {
    HStack(spacing: 10) {
      if let back {
        Button(action: back.go) { CornerLabel(glyph: "back") }
          .buttonStyle(Pressing())
          .accessibilityLabel(back.label)
          .accessibilitySortPriority(2)
      }
      Spacer(minLength: 0)
      ForEach(out) { act in CornerButton(act: act) }
      if !away.isEmpty { MoreActs(acts: away) }
    }
    .padding(.horizontal, 16)
    .frame(height: Self.tall)
    .dynamicTypeSize(...DynamicTypeSize.xxLarge)
  }

  static let tall: CGFloat = 52
}

private struct MoreActs: View {
  let acts: [Act]
  @State private var asks = false
  @State private var asking: Act?
  @EnvironmentObject private var native: Native

  var body: some View {
    Menu {
      ForEach(acts) { act in
        Button(role: act.kind == .danger ? ButtonRole.destructive : nil) {
          if act.sure != nil {
            asking = act
            asks = true
          } else {
            native.press(act)
          }
        } label: {
          if let glyph = act.glyph { Label(act.label, systemImage: Glyph.symbol(glyph)) } else { Text(act.label) }
        }
        .disabled(act.off == true)
      }
    } label: {
      CornerLabel(glyph: "more")
    }
    .accessibilityLabel("More")
    .modifier(Asking(act: asking ?? acts[0], asks: $asks))
  }
}

/// Something said in passing: over the menu, with a way to undo it, and gone by itself.
struct SaidView: View {
  let said: Native.Said
  @EnvironmentObject private var native: Native
  @Environment(\.accessibilityVoiceOverEnabled) private var spoken
  @Environment(\.accessibilitySwitchControlEnabled) private var switched

  var body: some View {
    HStack(spacing: 12) {
      Text(said.text)
        .font(.subheadline.weight(.medium))
        .foregroundStyle(Ink.main)
        .multilineTextAlignment(.leading)
        .fixedSize(horizontal: false, vertical: true)
        .padding(.vertical, 12)
      if let act = said.act {
        Button {
          native.said = nil
          native.press(act)
        } label: {
          Text(act.label)
            .font(.subheadline.weight(.bold))
            .foregroundStyle(Ink.main)
            .padding(.horizontal, 10)
            .frame(minWidth: Look.tap, minHeight: Look.tap)
            .contentShape(Rectangle())
        }
        .buttonStyle(Pressing())
      }
    }
    .padding(.leading, 18)
    .padding(.trailing, said.act == nil ? 18 : 6)
    .glass(24)
    .frame(maxWidth: 460)
    .padding(.horizontal, 20)
    .task(id: said) {
      AccessibilityNotification.Announcement(said.text).post()
      // (longer for someone who has to find the way to undo it by ear)
      try? await Task.sleep(nanoseconds: spoken || switched ? 20_000_000_000 : 5_000_000_000)
      if !Task.isCancelled, native.said == said { native.said = nil }
    }
  }
}
