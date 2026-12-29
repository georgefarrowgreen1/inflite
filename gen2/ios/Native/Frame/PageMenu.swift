import Accessibility
import SwiftUI

/// The three places and Ask, floating at the foot. It’s the same on every page, and nothing ever moves it about.
struct PageMenu: View {
  let path: String
  @EnvironmentObject private var native: Native
  @EnvironmentObject private var stage: Stage

  private struct Place {
    let href: String
    let name: String
    let glyph: String
  }
  private static let places = [
    Place(href: "/", name: "Today", glyph: "day"), Place(href: "/people", name: "People", glyph: "people"),
    Place(href: "/library", name: "Library", glyph: "library"),
  ]

  private func isIn(_ href: String) -> Bool { href == "/" ? path == "/" : path == href || path.hasPrefix(href + "/") }

  private func go(_ href: String) { if path == href { stage.toTop += 1 } else { native.open(href) } }

  var body: some View {
    MenuTogether {
      HStack(spacing: 10) {
        HStack(spacing: 0) {
          ForEach(Self.places, id: \.href) { place in
            Button { go(place.href) } label: { PlaceLabel(name: place.name, glyph: place.glyph, isOn: isIn(place.href)) }
              .buttonStyle(Pressing())
              .accessibilityLabel(place.name)
              .accessibilityAddTraits(isIn(place.href) ? .isSelected : [])
              .accessibilityShowsLargeContentViewer {
                Image(systemName: Glyph.symbol(place.glyph))
                Text(place.name)
              }
          }
        }
        .padding(4)
        .frame(height: Room.menu)
        .glass(Room.menu / 2)
        Button { go("/ask") } label: {
          SunOrb()
            .frame(width: 30, height: 30)
            .frame(width: Room.menu, height: Room.menu)
            .glass(Room.menu / 2)
        }
        .buttonStyle(Pressing(small: 0.92))
        .accessibilityLabel("Ask")
        .accessibilityAddTraits(isIn("/ask") ? .isSelected : [])
        .accessibilityShowsLargeContentViewer {
          Image(systemName: "sun.max.fill")
          Text("Ask")
        }
      }
    }
    // (as in Apple’s own bars, it stays the size it is and shows itself large when it’s held)
    .dynamicTypeSize(...DynamicTypeSize.xLarge)
    .frame(maxWidth: 460)
    .padding(.horizontal, 14)
    .sensoryFeedback(.selection, trigger: Self.places.first { isIn($0.href) }?.href ?? path)
    .accessibilityElement(children: .contain)
    .accessibilityLabel("InFlite")
  }
}

private struct PlaceLabel: View {
  let name: String
  let glyph: String
  let isOn: Bool

  var body: some View {
    VStack(spacing: 1) {
      Glyph(glyph)
      Text(name).font(.caption2.weight(.semibold)).lineLimit(1)
    }
    .foregroundStyle(Ink.main)
    .frame(maxWidth: .infinity, maxHeight: .infinity)
    .background(Ink.fill.opacity(isOn ? 1 : 0), in: Capsule())
    .contentShape(Rectangle())
  }
}

/// Pieces of glass near each other are drawn as one.
private struct MenuTogether<Inside: View>: View {
  private let inside: Inside
  init(@ViewBuilder _ inside: () -> Inside) { self.inside = inside() }

  var body: some View {
    if #available(iOS 26, *) {
      GlassEffectContainer(spacing: 6) { inside }
    } else {
      inside
    }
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
  static func beside(_ paper: Paper?, back: Bool) -> CGFloat? {
    guard !back, let acts = paper?.acts, !acts.isEmpty, acts.count > 2 || acts.allSatisfy({ $0.glyph != nil }) else { return nil }
    guard acts.count <= 2 || acts[0].glyph != nil else { return nil }
    return CGFloat(min(2, acts.count)) * (Look.tap + 8)
  }

  var body: some View {
    HStack(spacing: 8) {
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
    .padding(.horizontal, 14)
    .frame(height: Self.tall)
    .dynamicTypeSize(...DynamicTypeSize.xxLarge)
  }

  static let tall: CGFloat = 48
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
    .padding(.horizontal, 14)
    .task(id: said) {
      AccessibilityNotification.Announcement(said.text).post()
      // (longer for someone who has to find the way to undo it by ear)
      try? await Task.sleep(nanoseconds: spoken || switched ? 20_000_000_000 : 5_000_000_000)
      if !Task.isCancelled, native.said == said { native.said = nil }
    }
  }
}
