import SwiftUI

/// “I’ve got 1 h 15”: slid along, and what’s on the shelf is what fits in that, at once. The paper has all of them, so nobody’s asked.
struct WorkoutShelf: View {
  private let part: ShelfBit
  private let id: String
  @State private var stop: Int
  @State private var kind: String?
  @State private var words = ""
  /// They’ve slid it themselves, so another paper doesn’t put it back.
  @State private var isTheirs = false
  @FocusState private var types: Bool
  @Environment(\.dynamicTypeSize) private var type
  @Environment(\.accessibilityReduceMotion) private var still

  init(part: ShelfBit, id: String) {
    self.part = part
    self.id = id
    _stop = State(initialValue: Self.first(part))
  }

  private static func first(_ part: ShelfBit) -> Int { part.stops.firstIndex { $0.minutes == part.have } ?? max(0, part.stops.count - 1) }
  private var finds: Bool { part.finding == true }
  private var minutes: Int { part.stops.indices.contains(stop) ? part.stops[stop].minutes : 0 }

  var body: some View {
    let shown = ShelfSums(part.items, minutes: finds ? 0 : minutes, kind: kind, words: finds ? words : "")
    VStack(alignment: .leading, spacing: Room.between + 4) {
      if finds { field } else { have }
      if part.kinds.count > 1 { chips }
      if let best = shown.best { WorkoutBest(one: best, says: best.best?.says ?? "The nearest to \(part.stops.indices.contains(stop) ? part.stops[stop].says : "that")") }
      ForEach(shown.groups) { group in
        PartTitle(title: group.name)
        LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 12), count: type.isAccessibilitySize ? 1 : 2), spacing: 12) {
          ForEach(group.items) { one in WorkoutTile(one: one).transition(.opacity) }
        }
      }
      if shown.isEmpty { nothing }
    }
    .animation(still ? nil : Animation.small, value: shown)
    .sensoryFeedback(.selection, trigger: stop) { _, _ in isTheirs }
    .onChange(of: part) { _, now in take(now) }
    .onChange(of: finds) { _, now in if !now { words = "" } }
    .onChange(of: shown.count) { _, now in if finds, !words.isEmpty { AccessibilityNotification.Announcement(now == 1 ? "1 workout" : "\(now) workouts").post() } }
  }

  /// (what’s new is said with the same stops, or with others)
  private func take(_ now: ShelfBit) {
    if !isTheirs || !now.stops.indices.contains(stop) { stop = Self.first(now) }
    if let its = kind, !now.kinds.contains(its) { kind = nil }
  }

  // MARK: - How long they have

  private var have: some View {
    VStack(alignment: .leading, spacing: 12) {
      VStack(alignment: .leading, spacing: 0) {
        Text(part.title).font(.body).foregroundStyle(Ink.soft)
        Text(part.stops.indices.contains(stop) ? part.stops[stop].says : "")
          .font(.system(size: 66, weight: .bold))
          .tracking(-2)
          .monospacedDigit()
          .lineLimit(1)
          .minimumScaleFactor(0.5)
          .foregroundStyle(Ink.main)
          .contentTransition(still ? .identity : .numericText())
      }
      .padding(.horizontal, 4)
      WorkoutSlider(count: part.stops.count, at: stop) { now in
        isTheirs = true
        if stop != now { stop = now }
      }
      .accessibilityLabel(part.title)
      .accessibilityValue(part.stops.indices.contains(stop) ? part.stops[stop].says : "")
    }
  }

  private var field: some View {
    HStack(spacing: 10) {
      Glyph("search", size: 19).foregroundStyle(Ink.soft)
      TextField("Its name, or what it’s for", text: $words, prompt: Text("Its name, or what it’s for").foregroundStyle(Ink.soft))
        .font(.body)
        .submitLabel(.search)
        .autocorrectionDisabled()
        .focused($types)
      if !words.isEmpty {
        Button { words = "" } label: { Glyph("close", size: 16).foregroundStyle(Ink.soft).frame(width: Look.tap, height: Look.tap).contentShape(Rectangle()) }
          .accessibilityLabel("Clear")
      }
    }
    .padding(.leading, 16)
    .padding(.trailing, words.isEmpty ? 16 : 2)
    .frame(minHeight: 50)
    .background(Ink.fill, in: RoundedRectangle(cornerRadius: 25, style: .continuous))
    .onAppear { types = true }
  }

  private var chips: some View {
    ScrollView(.horizontal) {
      HStack(spacing: 8) {
        chip(part.any, nil)
        ForEach(part.kinds, id: \.self) { name in chip(name, name) }
      }
      .padding(.horizontal, Room.side)
    }
    .scrollIndicators(.hidden)
    .padding(.horizontal, -Room.side)
    .sensoryFeedback(.selection, trigger: kind)
  }
  private func chip(_ label: String, _ its: String?) -> some View {
    Button { kind = kind == its ? nil : its } label: { Chip(label: label, isOn: kind == its, isWhole: true) }
      .buttonStyle(Pressing())
      .accessibilityAddTraits(kind == its ? .isSelected : [])
  }

  private var nothing: some View {
    VStack(spacing: 14) {
      Text(part.none).font(.body).foregroundStyle(Ink.soft).multilineTextAlignment(.center).fixedSize(horizontal: false, vertical: true)
      Button {
        words = ""
        kind = nil
        isTheirs = true
        stop = max(0, part.stops.count - 1)
      } label: { Chip(label: part.clear, isOn: false, isWhole: true) }
        .buttonStyle(Pressing())
    }
    .frame(maxWidth: .infinity)
    .padding(.vertical, 28)
  }
}

/// A wide track with a white knob on it. The knob’s where the finger is, and finds its place when it’s let go.
private struct WorkoutSlider: View {
  let count: Int
  let at: Int
  let moved: (Int) -> Void
  @State private var held: CGFloat?
  @State private var wide: CGFloat = 358
  @Environment(\.accessibilityReduceMotion) private var still

  private static let tall: CGFloat = 36
  private static let knob: CGFloat = 32

  var body: some View {
    let run = max(1, wide - Self.tall), rest = run * CGFloat(ShelfSums.part(of: at, in: count)), x = min(run, max(0, held ?? rest))
    ZStack(alignment: .leading) {
      Capsule().fill(Ink.fill)
      Capsule()
        .fill(LinearGradient(colors: [Glow.hex(0xffe3c4), Glow.hex(0xffab52)], startPoint: .leading, endPoint: .trailing))
        .frame(width: x + Self.tall)
      Circle()
        .fill(Color.white)
        .shadow(color: Color.black.opacity(0.2), radius: 5, y: 2)
        .frame(width: Self.knob, height: Self.knob)
        .scaleEffect(held == nil || still ? 1 : 1.12)
        .offset(x: x + 2)
    }
    .frame(height: Self.tall)
    .frame(minHeight: Look.tap)
    .contentShape(Rectangle())
    .onGeometryChange(for: CGFloat.self) { $0.size.width } action: { wide = max(1, $0) }
    .modifier(Slid { x in
      if let x { put(x) } else { withAnimation(still ? nil : Animation.small) { held = nil } }
    })
    .onTapGesture { place in withAnimation(still ? nil : Animation.small) { moved(stop(place.x)) } }
    .accessibilityElement(children: .ignore)
    .accessibilityAdjustableAction { way in
      switch way {
      case .increment: moved(min(count - 1, at + 1))
      case .decrement: moved(max(0, at - 1))
      @unknown default: break
      }
    }
  }

  private func stop(_ x: CGFloat) -> Int { ShelfSums.stop(at: Double((x - Self.tall / 2) / max(1, wide - Self.tall)), of: count) }
  private func put(_ x: CGFloat) {
    held = x - Self.tall / 2
    let now = stop(x)
    if now != at { moved(now) }
  }
}

/// The one for now, on its own colour.
private struct WorkoutBest: View {
  let one: ShelfBit.One
  let says: String
  @Environment(Native.self) private var native

  private var ink: Color { Glow.hex(0x3a1d00) }

  var body: some View {
    Button { native.open(one.href) } label: {
      VStack(alignment: .leading, spacing: 14) {
        VStack(alignment: .leading, spacing: 3) {
          Text(says).font(.subheadline.weight(.semibold))
          Text(one.title).font(.title2.weight(.bold)).tracking(-0.4)
          Text(one.detail).font(.subheadline).monospacedDigit()
        }
        .foregroundStyle(ink)
        .multilineTextAlignment(.leading)
        .fixedSize(horizontal: false, vertical: true)
        if !one.bits.isEmpty { PlanShape(pieces: one.bits, gap: 3, round: 8, ink: Glow.hex(0x7a3b00)).frame(height: 82) }
      }
      .padding(18)
      .frame(maxWidth: .infinity, alignment: .leading)
      .background(LinearGradient(colors: [Glow.hex(0xffd9ad), Glow.hex(0xffb765)], startPoint: .topLeading, endPoint: .bottomTrailing), in: RoundedRectangle(cornerRadius: 26, style: .continuous))
      .contentShape(RoundedRectangle(cornerRadius: 26, style: .continuous))
    }
    .buttonStyle(Pressing(small: 0.98))
    .grows(one.href, corner: 26)
    .accessibilityElement(children: .combine)
    .accessibilityAddTraits(.isButton)
  }
}

/// One of them: its name, how long it is, and its shape, on a little of its own colour.
private struct WorkoutTile: View {
  let one: ShelfBit.One
  @Environment(Native.self) private var native

  var body: some View {
    let shape = RoundedRectangle(cornerRadius: 22, style: .continuous)
    Button { native.open(one.href) } label: {
      VStack(alignment: .leading, spacing: 4) {
        Text(one.title).font(.callout.weight(.semibold)).foregroundStyle(Ink.main).lineLimit(2)
        Text(one.bits.isEmpty ? one.detail : one.says).font(.subheadline).monospacedDigit().foregroundStyle(Ink.soft).lineLimit(2)
        Spacer(minLength: 6)
        if one.bits.isEmpty { Glyph("fitness", size: 26).foregroundStyle(Ink.soft) } else { PlanShape(pieces: one.bits, gap: 1.5, round: 3).frame(height: 56) }
      }
      .multilineTextAlignment(.leading)
      .padding(15)
      .frame(maxWidth: .infinity, minHeight: 148, alignment: .topLeading)
      .background {
        shape.fill(Room.paper)
        shape.fill(PlanShape.color(one.zone).opacity(one.zone > 0 ? 0.18 : 0))
      }
      .contentShape(shape)
    }
    .buttonStyle(Pressing())
    .grows(one.href, corner: 22)
    .accessibilityElement(children: .ignore)
    .accessibilityLabel("\(one.title), \(one.detail)")
    .accessibilityAddTraits(.isButton)
  }
}
