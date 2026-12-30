import SwiftUI

/// Their places, side by side, each with its own weather over the lake. Pressed, it’s all of the weather there; held, it can be taken off.
struct LakesPartView: View {
  private let part: LakesPart
  @Environment(Native.self) private var native
  @Environment(\.dynamicTypeSize) private var type

  init(_ part: LakesPart) { self.part = part }

  var body: some View {
    VStack(spacing: Room.between) {
      if let title = part.title { PartTitle(title: title) }
      if type.isAccessibilitySize {
        ForEach(part.items) { item in one(item, wide: nil) }
      } else {
        ScrollView(.horizontal) {
          HStack(spacing: Room.between) { ForEach(part.items) { item in one(item, wide: 152) } }
        }
        .scrollIndicators(.hidden)
        .contentMargins(.horizontal, Room.side, for: .scrollContent)
        .padding(.horizontal, -Room.side)
      }
    }
  }

  private func one(_ item: LakesPart.Item, wide: CGFloat?) -> some View {
    Button { native.open(item.href) } label: { LakeCard(item: item).frame(width: wide).frame(maxWidth: wide == nil ? .infinity : nil) }
      .buttonStyle(Pressing(small: 0.96))
      .contextMenu { if let left = item.left { Button(left.label, systemImage: "xmark", role: .destructive) { native.press(left) } } }
      .accessibilityElement(children: .ignore)
      .accessibilityLabel(item.name)
      .accessibilityValue([item.temp, item.word].compactMap { $0 }.joined(separator: ", "))
      .accessibilityAddTraits(.isButton)
      .accessibilityActions { if let left = item.left { Button(left.label) { native.press(left) } } }
  }
}

private struct LakeCard: View {
  let item: LakesPart.Item

  var body: some View {
    let shape = RoundedRectangle(cornerRadius: 24, style: .continuous)
    VStack(alignment: .leading, spacing: 0) {
      Text(item.name).font(.callout.weight(.semibold)).lineLimit(2)
      Spacer(minLength: 34)
      if let temp = item.temp { Text(temp).font(.system(.title, design: .default).weight(.semibold)).tracking(-0.8).monospacedDigit() }
      Text(item.word ?? "Not known yet").font(.footnote).lineLimit(2).opacity(0.95)
    }
    .foregroundStyle(.white)
    .multilineTextAlignment(.leading)
    .padding(13)
    .frame(maxWidth: .infinity, minHeight: 150, alignment: .topLeading)
    .background {
      ZStack {
        if let scene = item.scene { LittleLake(scene: scene) } else { SkyInk.card }
        LinearGradient(stops: [.init(color: SkyInk.night.opacity(0.42), location: 0), .init(color: SkyInk.night.opacity(0.06), location: 0.45), .init(color: SkyInk.night.opacity(0.62), location: 1)], startPoint: .top, endPoint: .bottom)
      }
    }
    .clipShape(shape)
    .overlay { shape.strokeBorder(Color.white.opacity(0.28), lineWidth: 0.7) }
    .contentShape(shape)
  }
}

/// The valley as it is somewhere else, once, as a picture: the live one draws it when it has a moment. Until then it’s the widgets’ own flat one.
private struct LittleLake: View {
  let scene: Scene
  @State private var image: UIImage?

  var body: some View {
    ZStack {
      SkyPicture(sky: HourSky.at(scene.now.at, up: scene.up ?? (isSummer ? 0 : 12), down: scene.down ?? (isSummer ? 24 : 12), weather: weather), shore: 0.62)
      if let image { Image(uiImage: image).resizable().scaledToFill().transition(.opacity) }
    }
    .frame(maxWidth: .infinity, maxHeight: .infinity)
    .clipped()
    .accessibilityHidden(true)
    .task(id: scene) {
      let made = await ValleyStage.shared.small(scene)
      if let made, !Task.isCancelled { withAnimation(.easeOut(duration: 0.35)) { image = made } }
    }
  }
  private var isSummer: Bool { scene.month > 3 && scene.month < 9.2 }
  private var weather: String? { scene.now.snow > 0 ? "snow" : scene.now.rain > 0 ? "rain" : scene.now.cloud > 0.75 ? "cloud" : nil }
}
