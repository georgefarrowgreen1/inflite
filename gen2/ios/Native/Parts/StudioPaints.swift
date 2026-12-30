import SwiftUI

/// What’s been chosen here, until the page has it too. If it never does, it’s what the page says again.
@MainActor struct StudioHeld: DynamicProperty {
  @State private var mine: String?
  var on: String? { mine }
  func take(_ id: String) { mine = id }
  func drop() { mine = nil }
}

/// A colour to choose, as itself, with its name over them. They’re drawn on the bike as soon as one’s pressed.
struct StudioPaints: View {
  let part: PaintsBit
  let id: String
  private var held = StudioHeld()
  @Environment(Native.self) private var native
  @Environment(\.accessibilityReduceMotion) private var still

  init(part: PaintsBit, id: String) {
    self.part = part
    self.id = id
  }

  private var on: String { held.on ?? part.on }

  var body: some View {
    VStack(alignment: .leading, spacing: 8) {
      HStack(spacing: 8) {
        Text(part.label).font(.headline).foregroundStyle(Ink.main)
        Text(part.items.first { $0.id == on }?.label ?? "").font(.body).foregroundStyle(Ink.soft).contentTransition(.opacity)
      }
      .accessibilityHidden(true)
      LazyVGrid(columns: [GridItem(.adaptive(minimum: 46, maximum: 60), spacing: 8)], alignment: .leading, spacing: 8) {
        ForEach(part.items) { item in dot(item) }
      }
    }
    .padding(.horizontal, 4)
    .padding(.vertical, 6)
    .sensoryFeedback(.selection, trigger: held.on) { _, now in now != nil }
    .onChange(of: part) { _, _ in held.drop() }
    .task(id: held.on) {
      guard held.on != nil else { return }
      try? await Task.sleep(nanoseconds: 2_000_000_000)
      if !Task.isCancelled { held.drop() }
    }
    .accessibilityElement(children: .contain)
    .accessibilityLabel(part.label)
  }

  private func dot(_ item: PaintsBit.Item) -> some View {
    let isOn = item.id == on
    return Button {
      guard !isOn, item.id != "custom" else { return }
      withAnimation(still ? nil : Animation.small) { held.take(item.id) }
      native.press(id, value: item.id)
    } label: {
      Circle()
        .fill(Self.colour(item.ink))
        .overlay { Circle().strokeBorder(Color.white.opacity(0.28), lineWidth: 1) }
        .padding(isOn ? 5 : 2)
        .overlay { if isOn { Circle().strokeBorder(Glow.accent, lineWidth: 2.5) } }
        .frame(width: 44, height: 44)
        .contentShape(Circle())
    }
    .buttonStyle(Pressing())
    .accessibilityLabel("\(part.label), \(item.label)")
    .accessibilityAddTraits(isOn ? [.isButton, .isSelected] : .isButton)
  }

  static func colour(_ ink: String) -> Color { UInt32(ink.dropFirst().prefix(6), radix: 16).map { Glow.hex($0) } ?? Color.gray }
}

/// One of a few by its name, along a rail that’s swiped: a bike, or its wheels.
struct StudioChips: View {
  let part: PickPart
  let id: String
  private var held = StudioHeld()
  @Environment(Native.self) private var native
  @Environment(\.accessibilityReduceMotion) private var still

  init(part: PickPart, id: String) {
    self.part = part
    self.id = id
  }

  private var on: String { held.on ?? part.on }

  var body: some View {
    VStack(alignment: .leading, spacing: 8) {
      Text(part.label).font(.headline).foregroundStyle(Ink.main).padding(.horizontal, 4).accessibilityAddTraits(.isHeader)
      ScrollView(.horizontal) {
        HStack(spacing: 8) { ForEach(part.items) { item in chip(item) } }.padding(.horizontal, Room.side)
      }
      .scrollIndicators(.hidden)
      .padding(.horizontal, -Room.side)
    }
    .padding(.vertical, 6)
    .sensoryFeedback(.selection, trigger: held.on) { _, now in now != nil }
    .onChange(of: part) { _, _ in held.drop() }
    .task(id: held.on) {
      guard held.on != nil else { return }
      try? await Task.sleep(nanoseconds: 2_000_000_000)
      if !Task.isCancelled { held.drop() }
    }
  }

  private func chip(_ item: ChoosePart.Item) -> some View {
    let isOn = item.id == on
    return Button {
      guard !isOn else { return }
      withAnimation(still ? nil : Animation.small) { held.take(item.id) }
      native.press(id, value: item.id)
    } label: {
      Text(item.label)
        .font(.body.weight(.semibold))
        .foregroundStyle(isOn ? Glow.onAccent : Color.white)
        .padding(.horizontal, 18)
        .frame(minHeight: 46)
        .background(isOn ? Glow.accent : Color.white.opacity(0.12), in: Capsule())
        .contentShape(Capsule())
    }
    .buttonStyle(Pressing())
    .disabled(part.off == true)
    .accessibilityAddTraits(isOn ? [.isButton, .isSelected] : .isButton)
  }
}

/// Whole bikes that are put together already, side by side.
struct StudioBuilds: View {
  let title: String
  let rows: [PaperRow]
  @Environment(Native.self) private var native

  var body: some View {
    VStack(alignment: .leading, spacing: 8) {
      Text(title).font(.headline).foregroundStyle(Ink.main).padding(.horizontal, 4).accessibilityAddTraits(.isHeader)
      ScrollView(.horizontal) {
        HStack(alignment: .top, spacing: 10) { ForEach(rows) { row in build(row) } }.padding(.horizontal, Room.side)
      }
      .scrollIndicators(.hidden)
      .padding(.horizontal, -Room.side)
    }
    .padding(.vertical, 6)
  }

  private func build(_ row: PaperRow) -> some View {
    let isOn = row.chosen == true, shape = RoundedRectangle(cornerRadius: 22, style: .continuous)
    return Button { if let press = row.press { native.press(press) } } label: {
      VStack(alignment: .leading, spacing: 3) {
        Text(row.title).font(.body.weight(.semibold)).foregroundStyle(Color.white)
        if let detail = row.detail { Text(detail).font(.subheadline).foregroundStyle(Ink.soft) }
      }
      .multilineTextAlignment(.leading)
      .padding(14)
      .frame(minWidth: 132, maxWidth: 220, minHeight: 74, alignment: .topLeading)
      .background(Color.white.opacity(isOn ? 0.18 : 0.1), in: shape)
      .overlay { if isOn { shape.strokeBorder(Glow.accent, lineWidth: 2.5) } }
      .contentShape(shape)
    }
    .buttonStyle(Pressing())
    .accessibilityElement(children: .combine)
    .accessibilityAddTraits(isOn ? [.isButton, .isSelected] : .isButton)
  }
}
