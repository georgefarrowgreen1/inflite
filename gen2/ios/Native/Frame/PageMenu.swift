import SwiftUI

/// The four places and Ask, floating at the foot. A finger slides along them, and they’re gone to where it’s lifted. While they read down a page
/// it draws in to one round button; it comes back as they scroll up, or when it’s pressed.
struct PageMenu: View {
  let path: String
  @Environment(Native.self) private var native
  @Environment(Stage.self) private var stage
  @Environment(\.accessibilityReduceMotion) private var still
  @Environment(\.accessibilityVoiceOverEnabled) private var spoken
  @Environment(\.accessibilitySwitchControlEnabled) private var switched
  @Environment(\.dynamicTypeSize) private var type
  @Environment(\.colorScheme) private var scheme
  @State private var wide: CGFloat = 280
  /// Which the finger’s over, and where it is, while it slides along.
  @State private var over: Int?
  @State private var slid: CGFloat = 0
  /// (the phone can take a finger away, to go home: then nothing says that it ended)
  @GestureState private var slides = false

  private struct Place {
    let href: String
    let name: String
    let glyph: String
  }
  private static let places = [
    Place(href: "/", name: "Today", glyph: "sun.max"), Place(href: "/people", name: "People", glyph: "person.2"), Place(href: "/fitness", name: "Fitness", glyph: "mountain.2"),
    Place(href: "/library", name: "Library", glyph: "books.vertical"),
  ]
  private static let home = ["/week", "/day", "/month", "/weather", "/settings", "/new", "/item", "/coming"]
  private static let fit = ["/fitness", "/astra"]

  /// Which of the four a page belongs to. Ask is none of them.
  static func place(_ path: String) -> String {
    if path == "/" || home.contains(where: { path.hasPrefix($0) }) { return "/" }
    if path.hasPrefix("/people") { return "/people" }
    if fit.contains(where: { path.hasPrefix($0) }) { return "/fitness" }
    return path == "/ask" || path.hasPrefix("/ask/") ? "" : "/library"
  }

  private var isIn: String { Self.place(path) }
  private var at: Int? { Self.places.firstIndex { $0.href == isIn } }
  private var isSmall: Bool { stage.tucked && over == nil && !spoken && !switched && !type.isAccessibilitySize }

  private func go(_ href: String) {
    if isSmall {
      withAnimation(still ? nil : Animation.menu) { stage.tucked = false }
    } else if path == href { stage.toTop += 1 } else { native.open(href) }
  }

  var body: some View {
    GlassTogether(spacing: 8) {
      HStack(spacing: 10) {
        tabs
        if isSmall { Spacer(minLength: 0) }
        orb
      }
    }
    .animation(still ? .easeInOut(duration: 0.15) : Animation.menu, value: isSmall)
    // (as in Apple’s own bars, it stays the size it is and shows itself large when it’s held)
    .dynamicTypeSize(...DynamicTypeSize.xLarge)
    .frame(maxWidth: 460)
    .padding(.horizontal, 20)
    .sensoryFeedback(.selection, trigger: over ?? at)
    .accessibilityElement(children: .contain)
    .accessibilityLabel("InFlite")
  }

  private var each: CGFloat { max(1, (wide - 8) / CGFloat(Self.places.count)) }

  private var tabs: some View {
    HStack(spacing: 0) {
      ForEach(Array(Self.places.enumerated()), id: \.element.href) { n, place in
        let isOn = isIn == place.href
        if !isSmall || isOn || at == nil && n == 0 {
          Button { go(place.href) } label: { label(place, isOn: over.map { $0 == n } ?? isOn) }
            .buttonStyle(Pressing())
            .accessibilityLabel(place.name)
            .accessibilityAddTraits(isOn ? .isSelected : [])
            .accessibilityShowsLargeContentViewer {
              Image(systemName: place.glyph)
              Text(place.name)
            }
            .transition(.opacity)
        }
      }
    }
    .background(alignment: .leading) { finger }
    .padding(4)
    .frame(width: isSmall ? Room.menu : nil, height: Room.menu)
    .frame(maxWidth: isSmall ? nil : .infinity)
    .glass(Room.menu / 2, live: true)
    .onGeometryChange(for: CGFloat.self) { $0.size.width } action: { if !isSmall, $0 > 120 { wide = $0 } }
    .highPriorityGesture(slide, including: isSmall ? .subviews : .all)
    .onChange(of: slides) { _, now in if !now { over = nil } }
  }

  /// What’s under the one they’re at: it goes with the finger, and is a little bigger while it does.
  @ViewBuilder private var finger: some View {
    if at != nil || over != nil {
      Capsule()
        .fill(scheme == .dark ? Color.white.opacity(0.18) : Color.black.opacity(0.09))
        .frame(width: isSmall ? Room.menu - 8 : each)
        .scaleEffect(over == nil ? 1 : 1.08)
        .offset(x: isSmall ? 0 : over == nil ? CGFloat(at ?? 0) * each : slid)
        .animation(still ? .easeInOut(duration: 0.15) : over == nil ? Animation.menu : .interactiveSpring(response: 0.18, dampingFraction: 0.86), value: slid)
        .animation(still ? .easeInOut(duration: 0.15) : Animation.menu, value: at)
        .animation(still ? nil : Animation.menu, value: over == nil)
    }
  }

  private func nth(_ x: CGFloat) -> Int { min(Self.places.count - 1, max(0, Int((x - 4) / each))) }
  private var slide: some Gesture {
    DragGesture(minimumDistance: 10)
      .updating($slides) { _, now, _ in now = true }
      .onChanged { drag in
        let n = nth(drag.location.x)
        slid = min(CGFloat(Self.places.count - 1) * each, max(0, drag.location.x - 4 - each / 2))
        if over != n { over = n }
      }
      .onEnded { drag in
        let to = Self.places[nth(drag.location.x)].href
        over = nil
        if path != to { native.open(to) }
      }
  }

  private func label(_ place: Place, isOn: Bool) -> some View {
    VStack(spacing: 2) {
      Image(systemName: place.glyph).symbolVariant(isOn ? .fill : .none).font(.system(size: 20, weight: .semibold)).frame(height: 24)
        .symbolEffect(.bounce.up.byLayer, options: .speed(1.4), value: isOn && !still)
      if !isSmall { Text(place.name).font(.caption2.weight(.semibold)).lineLimit(1) }
    }
    .foregroundStyle(Ink.main)
    .frame(maxWidth: .infinity, maxHeight: .infinity)
    .contentShape(Rectangle())
  }

  private var orb: some View {
    Button { native.open("/ask") } label: {
      AskOrb(size: 38, awake: path == "/ask")
        .frame(width: Room.menu, height: Room.menu)
        .glass(Room.menu / 2, live: true)
    }
    .buttonStyle(Pressing(small: 0.92))
    .grows("/ask", corner: Room.menu / 2)
    .accessibilityLabel("Ask")
    .accessibilityAddTraits(path == "/ask" ? .isSelected : [])
    .accessibilityShowsLargeContentViewer {
      Image(systemName: "sun.max.fill")
      Text("Ask")
    }
  }
}

/// The way back from a page.
struct BackWay {
  let label: String
  /// Said beside the arrow.
  var words: String?
  let go: () -> Void
}

/// Back, and what’s in the corner.
struct PageTop: View {
  let paper: Paper?
  let back: BackWay?
  @Environment(Native.self) private var native

  /// Two at most by themselves; the rest are behind “More”.
  private var acts: [Act] { paper?.acts ?? [] }
  private var out: [Act] { acts.count <= 2 ? acts : Array(acts.prefix(1)) }
  private var away: [Act] { acts.count <= 2 ? [] : Array(acts.dropFirst(1)) }

  static func has(_ paper: Paper?, back: Bool) -> Bool { back || paper?.acts?.isEmpty == false }
  var body: some View {
    HStack(spacing: 10) {
      if let back {
        Button(action: back.go) { CornerLabel(glyph: "back", words: back.words) }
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
  @Environment(Native.self) private var native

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
          MenuWords(act: act)
        }
        .disabled(act.off == true)
        .accessibilityAddTraits(act.on == true ? .isSelected : [])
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
  @Environment(Native.self) private var native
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
      // (longer for someone who has to find the way to undo it by ear)
      try? await Task.sleep(nanoseconds: spoken || switched ? 20_000_000_000 : 5_000_000_000)
      if !Task.isCancelled, native.said == said { native.said = nil }
    }
  }
}
