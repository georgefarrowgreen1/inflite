import SwiftUI
import UIKit

/// Whether what’s been said so far is open. The button at the top opens it, and so do their words over the title. MindPage shows it.
@MainActor @Observable final class MindSoFar {
  static let shared = MindSoFar()
  var isOpen = false
}

// MARK: - The two ways to it

/// The top right of a page of Ask’s that has the line: “Said so far”, from the second thing said. Held, it has what the corner has on other pages (`acts`).
struct MindTopEnd: View {
  let mind: MindPart
  let acts: [Act]
  @State private var asks = false
  @State private var asking: Act?
  @Environment(Native.self) private var native
  @Environment(\.accessibilityReduceMotion) private var still

  var body: some View {
    let all = MindSaidSums.opened(acts)
    ZStack {
      if mind.said != nil {
        Menu { MindCornerActs(acts: all, press: press) } label: { CornerLabel(words: "Said so far") } primaryAction: { MindSoFar.shared.isOpen = true }
          .menuStyle(.button)
          .buttonStyle(Pressing())
          .accessibilityLabel("Said so far")
          .accessibilityHint("Shows everything said in this talk")
          .accessibilityActions { MindCornerActs(acts: all, press: press) }
          .accessibilityShowsLargeContentViewer { Label("Said so far", systemImage: "text.bubble") }
          .modifier(Asking(act: asking ?? Act(id: "", label: ""), asks: $asks))
          .transition(.opacity)
      }
    }
    .animation(.easeInOut(duration: still ? 0.15 : 0.3), value: mind.said != nil)
  }

  private func press(_ act: Act) {
    guard act.sure != nil else { return native.press(act) }
    asking = act
    asks = true
  }
}

/// What the corner has, one after another.
private struct MindCornerActs: View {
  let acts: [Act]
  let press: @MainActor (Act) -> Void

  var body: some View {
    ForEach(acts) { act in
      Button(role: act.kind == .danger ? ButtonRole.destructive : nil) { press(act) } label: { MenuWords(act: act) }.disabled(act.off == true)
    }
  }
}

/// What they last said, over the title. Pressed, it opens all of it, where there’s more than that. Until there is, there’s no button at the top, so what’s in the corner on other pages is behind holding this.
struct MindAskedWords: View {
  let mind: MindPart
  @State private var asks = false
  @State private var asking: Act?
  @ScaledMetric(relativeTo: .body) private var size: CGFloat = 16
  @Environment(Native.self) private var native
  @Environment(\.mindActs) private var acts

  /// Over and under the words, for a finger. It’s taken off again round them, so nothing’s further apart for it.
  private static let room: CGFloat = 13

  var body: some View {
    let asked = mind.asked ?? ""
    Group {
      if mind.said != nil {
        Button { MindSoFar.shared.isOpen = true } label: { held(Text("\(Text(verbatim: asked))\u{00A0}\(Text(Image(systemName: "chevron.right")).font(.system(size: size * 0.8, weight: .semibold)))")) }
          .buttonStyle(Pressing(small: 0.98))
          .accessibilityLabel("You said: \(asked)")
          .accessibilityHint("Shows everything said so far")
      } else {
        held(Text(verbatim: asked))
          .contextMenu { MindCornerActs(acts: acts, press: press) }
          .accessibilityLabel("You said: \(asked)")
          .accessibilityActions { MindCornerActs(acts: acts, press: press) }
          .modifier(Asking(act: asking ?? Act(id: "", label: ""), asks: $asks))
      }
    }
    .padding(.vertical, -Self.room)
  }

  private func held(_ words: Text) -> some View {
    words
      .font(.system(size: size, weight: .semibold))
      .foregroundStyle(Color.white.opacity(0.84))
      .multilineTextAlignment(.leading)
      .fixedSize(horizontal: false, vertical: true)
      .padding(.vertical, Self.room)
      .contentShape(Rectangle())
  }

  private func press(_ act: Act) {
    guard act.sure != nil else { return native.press(act) }
    asking = act
    asks = true
  }
}

// MARK: - All of it

/// All that’s been said, over the page: what they said and what came of it, a row each, and any of them gone back to. What’s waiting is still waiting, and there’s always somewhere to say more.
struct MindSaidSheet: View {
  let mind: MindPart
  /// What there was, for as long as this takes to go once there’s none.
  @State private var last: MindSaidSoFar?
  @State private var head: CGFloat = 0
  @State private var list: CGFloat = 0
  @State private var foot: CGFloat = 0
  @Environment(Native.self) private var native
  @Environment(\.dynamicTypeSize) private var type
  @Environment(\.accessibilityReduceTransparency) private var solid
  @Environment(\.colorSchemeContrast) private var contrast

  static let side: CGFloat = 22
  private var tall: CGFloat { Screen.window?.bounds.height ?? 852 }
  /// (a sheet’s own height leaves out what’s under the bar at the foot of the screen, and this is drawn down to that)
  private var under: CGFloat { Screen.window?.safeAreaInsets.bottom ?? 0 }
  private var detents: Set<PresentationDetent> {
    if type.isAccessibilitySize { return [.large] }
    if head == 0 || list == 0 || foot == 0 { return [.fraction(0.6)] }
    return [.height(CGFloat(MindSaidSums.sheet(Double(head + list + foot), of: Double(tall))) - under)]
  }

  var body: some View {
    VStack(spacing: 0) {
      if let said = mind.said ?? last {
        top(said)
        rows(said)
        Spacer(minLength: 0)
        end(said)
      }
    }
    .frame(maxWidth: Room.widest)
    .frame(maxWidth: .infinity)
    .ignoresSafeArea(.container, edges: .bottom)
    .foregroundStyle(Color.white)
    .environment(\.colorScheme, .dark)
    .background { KeyWays(back: { shut() }) }
    .onChange(of: mind.said, initial: true) { _, now in if let now { last = now } }
    .presentationDetents(detents)
    // (it has its own: Apple’s would be dark on this by day)
    .presentationDragIndicator(.hidden)
    .presentationCornerRadius(44)
    .presentationBackground { ground }
  }

  private func shut() { MindSoFar.shared.isOpen = false }

  /// The evening, whatever the hour, with a little of the page seen through it.
  @ViewBuilder private var ground: some View {
    if solid || contrast == .increased { Room.sheet.environment(\.colorScheme, .dark) } else {
      ZStack {
        Rectangle().fill(.ultraThinMaterial).environment(\.colorScheme, .dark)
        LinearGradient(stops: [.init(color: Glow.hex(0x262a3c).opacity(0.93), location: 0), .init(color: Glow.hex(0x141724).opacity(0.97), location: 0.6)], startPoint: .top, endPoint: .bottom)
      }
    }
  }

  private func top(_ said: MindSaidSoFar) -> some View {
    HStack(alignment: .firstTextBaseline, spacing: 12) {
      Text(said.title).font(.system(.title, weight: .bold)).tracking(-0.7).lineLimit(2).minimumScaleFactor(0.7).frame(maxWidth: .infinity, alignment: .leading).accessibilityAddTraits(.isHeader)
      Button { shut() } label: { Text("Done").font(.system(.body, weight: .semibold)).frame(minWidth: Look.tap, minHeight: Look.tap, alignment: .trailing).contentShape(Rectangle()) }
        .buttonStyle(Pressing())
    }
    .padding(.horizontal, Self.side)
    .padding(.top, 26)
    .padding(.bottom, 14)
    .overlay(alignment: .top) { Capsule().fill(Color.white.opacity(0.4)).frame(width: 38, height: 5).padding(.top, 9).accessibilityHidden(true) }
    .overlay(alignment: .bottom) { MindThin().padding(.horizontal, Self.side) }
    .onGeometryChange(for: CGFloat.self) { $0.size.height } action: { head = $0 }
  }

  private func rows(_ said: MindSaidSoFar) -> some View {
    ScrollView {
      VStack(spacing: 0) {
        ForEach(Array(said.rows.enumerated()), id: \.element.id) { nth, row in
          MindSaidRow(row: row) {
            native.press(row.id)
            shut()
          }
          .overlay(alignment: .top) { if nth > 0 { MindThin().padding(.horizontal, row.on == true ? 0 : Self.side) } }
        }
      }
      .onGeometryChange(for: CGFloat.self) { $0.size.height } action: { list = $0 }
    }
    // (the last thing said is what they’ll look for first)
    .defaultScrollAnchor(.bottom, for: .initialOffset)
    .scrollBounceBehavior(.basedOnSize)
    .frame(maxHeight: list == 0 ? nil : list)
  }

  /// The foot of the page, over again: something new, and somewhere to go on.
  private func end(_ said: MindSaidSoFar) -> some View {
    VStack(spacing: CGFloat(FootLine.gap)) {
      MindSlotView(slot: .quiet([said.fresh]), tall: tall)
      MindLineView(mind: mind, path: native.path, leaves: { shut() })
    }
    .frame(maxWidth: 460)
    .padding(.horizontal, CGFloat(FootLine.side))
    .padding(.top, 20)
    .padding(.bottom, max(under - 12, 16))
    .onGeometryChange(for: CGFloat.self) { $0.size.height } action: { foot = $0 }
  }
}

/// One thing that was said, and what came of it. The one they’re at is only marked, as it’s already behind this.
private struct MindSaidRow: View {
  let row: MindSaidSoFar.Row
  let press: () -> Void
  @ScaledMetric(relativeTo: .body) private var size: CGFloat = 19
  @Environment(\.dynamicTypeSize) private var type

  private var isOn: Bool { row.on == true }

  var body: some View {
    if isOn {
      inside
        .background(Color.white.opacity(0.07))
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(MindSaidSums.spoken(row))
        .accessibilityValue("You’re here")
        .accessibilityAddTraits(.isSelected)
    } else {
      Button(action: press) { inside.contentShape(Rectangle()) }
        .buttonStyle(Pressing(small: 0.98))
        .accessibilityLabel(MindSaidSums.spoken(row))
        .accessibilityHint("Goes back to it")
    }
  }

  private var inside: some View {
    let laid = type.isAccessibilitySize ? AnyLayout(VStackLayout(alignment: .leading, spacing: 8)) : AnyLayout(HStackLayout(spacing: 12))
    return laid {
      VStack(alignment: .leading, spacing: 3) {
        Text(row.asked).font(.subheadline).foregroundStyle(Color.white.opacity(0.72))
        Text(row.title).font(.system(size: size, weight: .semibold)).tracking(-0.4)
      }
      .lineLimit(2)
      .multilineTextAlignment(.leading)
      .fixedSize(horizontal: false, vertical: true)
      .frame(maxWidth: .infinity, alignment: .leading)
      HStack(spacing: 6) {
        switch row.isMarked {
        case .kept:
          Image(systemName: "checkmark").font(.system(.subheadline, weight: .bold))
          Text("Kept").font(.system(.subheadline, weight: .semibold))
        case .unsent: Text("Not sent yet").font(.system(.subheadline, weight: .semibold))
        case nil: EmptyView()
        }
        if !isOn { Image(systemName: "chevron.right").font(.system(.subheadline, weight: .semibold)).padding(.leading, 4) }
      }
      .lineLimit(1)
      .fixedSize()
    }
    .foregroundStyle(Color.white)
    .padding(.horizontal, MindSaidSheet.side)
    .padding(.vertical, 12)
    .frame(maxWidth: .infinity, minHeight: 82, alignment: .leading)
  }
}

private struct MindThin: View {
  @Environment(\.colorSchemeContrast) private var contrast
  var body: some View { Color.white.opacity(contrast == .increased ? 0.6 : 0.22).frame(height: 0.8).accessibilityHidden(true) }
}
