import SwiftUI

/// The next time out with others: its way on the ground with the faces of who’s coming, how far and how long, and an answer where one’s asked for.
struct KitOuting: View {
  let part: OutingBit
  /// How tall the faces and the figures are, over the foot of the map.
  @State private var tall: CGFloat = 74
  @Environment(Native.self) private var native
  @Environment(\.dynamicTypeSize) private var type

  var body: some View {
    VStack(spacing: 12) {
      if part.line != nil || !part.faces.isEmpty || part.pill != nil {
        Button { native.open(part.href) } label: { picture }
          .buttonStyle(Pressing(small: 0.98))
          .grows(part.href, corner: 30)
          .accessibilityElement(children: .ignore)
          .accessibilityLabel(part.says)
          .accessibilityAddTraits(.isButton)
          .accessibilityAction { native.open(part.href) }
      }
      if let acts = part.acts, !acts.isEmpty { answers(acts) }
    }
    .sensoryFeedback(.success, trigger: part.acts?.first?.label) { was, _ in was != nil }
  }

  @ViewBuilder private var picture: some View {
    if let line = part.line, !line.isEmpty {
      OutingMap(line: line, foot: tall)
        .frame(height: 296)
        .overlay(alignment: .bottom) { LinearGradient(colors: [Color.clear, Color.black.opacity(0.16)], startPoint: .top, endPoint: .bottom).frame(height: 110).allowsHitTesting(false) }
        .overlay(alignment: .bottom) { foot(isOver: true).padding(14).onGeometryChange(for: CGFloat.self) { $0.size.height } action: { tall = $0 } }
        .clipShape(RoundedRectangle(cornerRadius: 30, style: .continuous))
        .contentShape(RoundedRectangle(cornerRadius: 30, style: .continuous))
    } else {
      // (with no way known, only who and how long: never an empty map)
      foot(isOver: false).padding(16).frame(maxWidth: .infinity).card(30).contentShape(Rectangle())
    }
  }

  private func foot(isOver: Bool) -> some View {
    HStack(alignment: .center, spacing: 12) {
      OutingFaces(faces: part.faces)
      Spacer(minLength: 0)
      if let pill = part.pill {
        if isOver { words(pill).padding(.horizontal, 15).frame(minHeight: 40).glass(20) } else { words(pill) }
      }
    }
  }

  private func words(_ pill: String) -> some View {
    Text(pill).font(.subheadline.weight(.semibold)).monospacedDigit().foregroundStyle(Ink.main).multilineTextAlignment(.trailing).dynamicTypeSize(...DynamicTypeSize.accessibility2)
  }

  /// The one that says yes has the room, and the other’s beside it.
  @ViewBuilder private func answers(_ acts: [Act]) -> some View {
    if type.isAccessibilitySize || acts.count != 2 { ActsRow(acts: acts) } else {
      HStack(spacing: 10) {
        ActButton(acts[0])
        ActButton(acts[1]).frame(width: 118)
      }
    }
  }
}

private struct OutingFaces: View {
  let faces: [Face]
  @State private var isSeen = false
  @Environment(\.accessibilityReduceMotion) private var still

  var body: some View {
    HStack(spacing: -10) {
      ForEach(Array(faces.enumerated()), id: \.element.id) { n, face in
        FaceView(face, size: 46)
          .overlay { Circle().strokeBorder(Color.white, lineWidth: 2.5) }
          .scaleEffect(isSeen || still ? 1 : 0.4)
          .opacity(isSeen || still ? 1 : 0)
          .animation(still ? nil : .spring(response: 0.42, dampingFraction: 0.68).delay(0.12 + Double(n) * 0.07), value: isSeen)
      }
    }
    .firstSeen { isSeen = true }
  }
}
