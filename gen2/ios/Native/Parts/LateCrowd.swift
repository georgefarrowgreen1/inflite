import SwiftUI

/// Who’s in a chat: up to three of them, large, one over another. They come in from the middle, once.
struct LateCrowd: View {
  let part: CrowdBit
  @State private var isIn = false
  @Environment(\.accessibilityReduceMotion) private var still

  /// How large each is, and how far to the side and down from the middle of the top.
  private struct Spot { let size: CGFloat, x: CGFloat, y: CGFloat, over: Double }
  private var spots: [Spot] {
    switch part.faces.count {
    case 0, 1: return [Spot(size: 118, x: 0, y: 0, over: 0)]
    case 2: return [Spot(size: 98, x: -36, y: 4, over: 0), Spot(size: 104, x: 36, y: 10, over: 1)]
    default: return [Spot(size: 86, x: -80, y: 30, over: 0), Spot(size: 104, x: 0, y: 0, over: 1), Spot(size: 78, x: 80, y: 40, over: 0)]
    }
  }

  var body: some View {
    let its = spots
    ZStack(alignment: .top) {
      ForEach(Array(part.faces.prefix(its.count).enumerated()), id: \.element.id) { n, face in
        FaceView(face, size: its[n].size)
          .overlay { Circle().stroke(Room.ground, lineWidth: 4) }
          .shadow(color: .black.opacity(0.12), radius: 10, y: 5)
          .scaleEffect(isIn || still ? 1 : 0.7)
          .offset(x: isIn || still ? its[n].x : its[n].x * 0.35, y: its[n].y)
          .zIndex(its[n].over)
      }
    }
    .frame(maxWidth: .infinity, minHeight: 124, alignment: .top)
    .onAppear { withAnimation(still ? nil : .spring(response: 0.6, dampingFraction: 0.66).delay(0.06)) { isIn = true } }
    .accessibilityHidden(true)
  }
}

/// What’s done most, up to four abreast: some of them straight away, and some with a few to choose from.
struct LateQuicks: View {
  let part: QuicksBit
  @Environment(\.dynamicTypeSize) private var type

  var body: some View {
    if type.isAccessibilitySize {
      LazyVGrid(columns: [GridItem(.flexible(), spacing: 9), GridItem(.flexible(), spacing: 9)], spacing: 9) { tiles }
    } else {
      HStack(spacing: 9) { tiles }.fixedSize(horizontal: false, vertical: true)
    }
  }
  private var tiles: some View { ForEach(part.items) { LateQuick(one: $0) } }
}

private struct LateQuick: View {
  let one: QuicksBit.One
  /// How many times one of its few has been chosen, to be felt.
  @State private var chosen = 0
  @Environment(Native.self) private var native

  private var isOn: Bool { one.on == true }

  var body: some View {
    Group {
      if let acts = one.acts { menu(acts) } else if let href = one.href { Button { native.open(href) } label: { label }.buttonStyle(Pressing()).grows(href, corner: 22) } else {
        Button { native.press(one.id) } label: { label }.buttonStyle(Pressing())
      }
    }
    .disabled(one.off == true)
    .opacity(one.off == true ? 0.5 : 1)
    .sensoryFeedback(.selection, trigger: chosen)
    .accessibilityLabel(one.label)
    .accessibilityValue(one.says ?? "")
    .accessibilityAddTraits(isOn ? .isSelected : [])
  }

  private func menu(_ acts: [Act]) -> some View {
    Menu {
      ForEach(acts) { act in
        Button {
          chosen += 1
          native.press(act)
        } label: {
          if act.on == true { Label(act.label, systemImage: "checkmark") } else if let glyph = act.glyph { Label(act.label, systemImage: Glyph.symbol(glyph)) } else { Text(act.label) }
        }
        .disabled(act.off == true)
      }
    } label: { label }
  }

  private var label: some View {
    VStack(spacing: 6) {
      Glyph(one.glyph, size: 23).foregroundStyle(isOn ? AnyShapeStyle(Glow.onAccent) : AnyShapeStyle(Glow.words))
      Text(one.label)
        .font(.footnote.weight(.semibold))
        .foregroundStyle(isOn ? AnyShapeStyle(Glow.onAccent) : AnyShapeStyle(Ink.main))
        .multilineTextAlignment(.center)
        .lineLimit(2)
        .minimumScaleFactor(0.8)
    }
    .padding(.horizontal, 6)
    .padding(.top, 13)
    .padding(.bottom, 11)
    .frame(maxWidth: .infinity, minHeight: 68, maxHeight: .infinity)
    .modifier(LateQuickBack(isOn: isOn))
    .contentShape(Rectangle())
  }
}

private struct LateQuickBack: ViewModifier {
  let isOn: Bool
  func body(content: Content) -> some View {
    if isOn { content.background(Glow.go, in: RoundedRectangle(cornerRadius: 22, style: .continuous)) } else { content.card(22) }
  }
}

/// The last few pictures from a chat, along a row that goes off both edges, and a way to all that’s been shared.
struct LateShared: View {
  let part: SharedBit
  @Environment(Native.self) private var native

  var body: some View {
    VStack(spacing: 10) {
      HStack(alignment: .firstTextBaseline) {
        PartTitle(title: part.title)
        if let end = part.end {
          Button { native.press(end) } label: {
            Text(end.label).font(.subheadline.weight(.semibold)).foregroundStyle(Glow.words).frame(minWidth: 44, minHeight: 44).contentShape(Rectangle())
          }
        }
      }
      ScrollView(.horizontal) {
        LazyHStack(spacing: 10) { ForEach(part.pics) { LateShot(one: $0) } }.padding(.horizontal, Room.side)
      }
      .scrollIndicators(.hidden)
      .frame(height: 124)
      .padding(.horizontal, -Room.side)
    }
  }
}

private struct LateShot: View {
  let one: SharedBit.One
  @Environment(Native.self) private var native
  private var shape: RoundedRectangle { RoundedRectangle(cornerRadius: 24, style: .continuous) }

  var body: some View {
    let image = one.pic.flatMap { native.picture($0) }
    Button { native.press(one.id) } label: {
      ZStack {
        Rectangle().fill(Ink.fill)
        if let image {
          Image(uiImage: image).resizable().scaledToFill().frame(width: 124, height: 124).transition(.opacity)
        } else {
          Image(systemName: one.film == true ? "play.fill" : "photo").font(.system(size: 26, weight: .medium)).foregroundStyle(Ink.soft)
        }
      }
      .frame(width: 124, height: 124)
      .clipShape(shape)
      .contentShape(shape)
      .animation(.easeOut(duration: 0.25), value: image != nil)
    }
    .buttonStyle(Pressing())
    .accessibilityLabel(one.says)
  }
}
