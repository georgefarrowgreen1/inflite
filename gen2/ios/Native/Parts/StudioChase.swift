import SwiftUI

/// Everyone’s time on one course, over its hills: whoever was quickest is furthest along. A face or a row that’s pressed, or a finger drawn along the hills,
/// is whom to go after.
struct StudioChase: View {
  let part: ChaseBit
  @Binding var picked: String?
  @State private var room: CGSize = CGSize(width: 390, height: 210)
  @Environment(\.accessibilityReduceMotion) private var still

  static func chosen(_ part: ChaseBit, _ picked: String?) -> ChaseBit.Rival? { part.rivals.first { $0.id == picked } ?? part.rivals.first { $0.id == part.on } ?? part.rivals.first }

  private var on: Int { part.rivals.firstIndex { $0.id == Self.chosen(part, picked)?.id } ?? 0 }
  private var shape: [Double] { StudioHills.shape(part.heights, part.high) }
  /// Those there’s room for the faces of, round the one that’s chosen.
  private var seen: Range<Int> { StudioSums.run(part.rivals.count, round: on, most: 7) }
  private var places: [Double] { StudioSums.apart(part.rivals[seen].map(\.far), least: 0.118, from: 0.07, to: 0.93) }

  var body: some View {
    VStack(spacing: 0) {
      hills
      StudioChaseFigures(part: part, rival: Self.chosen(part, picked)).padding(.top, 6)
      VStack(spacing: 0) {
        ForEach(part.rivals) { rival in
          StudioRival(rival: rival, isOn: rival.id == Self.chosen(part, picked)?.id) { pick(rival.id) }
        }
      }
      .padding(6)
      .card(26)
      .padding(.top, 18)
    }
    .sensoryFeedback(.selection, trigger: picked)
  }

  private func pick(_ id: String) {
    guard Self.chosen(part, picked)?.id != id else { return }
    withAnimation(still ? .easeInOut(duration: 0.2) : Animation.small) { picked = id }
  }

  private var hills: some View {
    let places = places, seen = seen
    return StudioHills(heights: part.heights, high: part.high, line: Color.white.opacity(0.85), fill: StudioInk.earth, wide: 3)
      .frame(height: 210)
      .overlay {
        ForEach(Array(seen.enumerated()), id: \.element) { n, i in
          face(part.rivals[i], isOn: i == on)
            .position(RaceRidge.place(shape, places.indices.contains(n) ? places[n] : 0.5, in: room))
            .zIndex(i == on ? 2 : 1)
        }
      }
      .onGeometryChange(for: CGSize.self) { $0.size } action: { room = $0 }
      .contentShape(Rectangle())
      .modifier(Slid { x in
        guard let x, let n = StudioSums.nearest(places, to: Double(x / max(1, room.width))) else { return }
        pick(part.rivals[seen.lowerBound + n].id)
      })
      .padding(.horizontal, -Room.side)
      .accessibilityElement(children: .ignore)
      .accessibilityLabel(part.says)
      .accessibilityValue(Self.chosen(part, picked).map { said($0) } ?? "")
      .accessibilityAdjustableAction { way in
        let to = on + (way == .increment ? 1 : -1)
        if part.rivals.indices.contains(to) { pick(part.rivals[to].id) }
      }
  }

  private func said(_ rival: ChaseBit.Rival) -> String { [rival.place, rival.name, rival.end].compactMap { $0 }.joined(separator: ", ") }

  private func face(_ rival: ChaseBit.Rival, isOn: Bool) -> some View {
    Button { pick(rival.id) } label: {
      StudioFace(rival: rival)
        .padding(3)
        .background(isOn ? Glow.accent : StudioInk.night, in: Circle())
        .scaleEffect(isOn ? 1.28 : 1)
        .frame(width: 44, height: 44)
        .contentShape(Circle())
    }
    .buttonStyle(Pressing())
  }
}

private struct StudioFace: View {
  let rival: ChaseBit.Rival
  var size: CGFloat = 36

  var body: some View {
    if rival.me == true {
      Text("You").font(.system(size: size * 0.36, weight: .bold)).foregroundStyle(Glow.onAccent).frame(width: size, height: size).background(Glow.accent, in: Circle())
    } else if let face = rival.face { FaceView(face, size: size) } else { Circle().fill(Color.white.opacity(0.3)).frame(width: size, height: size) }
  }
}

/// Their best, how far that is from whoever’s chosen, and where it puts them.
private struct StudioChaseFigures: View {
  let part: ChaseBit
  let rival: ChaseBit.Rival?
  @Environment(\.accessibilityReduceMotion) private var still
  @Environment(\.dynamicTypeSize) private var type

  var body: some View {
    let laid = type.isAccessibilitySize ? AnyLayout(VStackLayout(alignment: .leading, spacing: 12)) : AnyLayout(HStackLayout(alignment: .firstTextBaseline, spacing: 10))
    laid {
      if let mine = part.mine { figure(mine, isMine: true) }
      if let gap = rival?.gap ?? own { figure(gap, isMine: false) }
      if let place = part.place { figure(place, isMine: false) }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
    .padding(.horizontal, 4)
  }
  /// It’s their own that’s chosen, so there’s nothing between them.
  private var own: ChaseBit.Figure? { rival?.me == true && part.mine?.value != rival?.end ? rival.map { ChaseBit.Figure(value: $0.end, label: "this week") } : nil }

  private func figure(_ it: ChaseBit.Figure, isMine: Bool) -> some View {
    VStack(alignment: .leading, spacing: 1) {
      Text(it.value)
        .font(.system(.title, weight: .bold))
        .tracking(-0.6)
        .monospacedDigit()
        .lineLimit(1)
        .minimumScaleFactor(0.6)
        .foregroundStyle(isMine ? Glow.accent : Color.white)
        .contentTransition(still ? .opacity : .numericText())
      Text(it.label).font(.subheadline).foregroundStyle(Ink.soft)
    }
    .frame(maxWidth: .infinity, alignment: .leading)
    .accessibilityElement(children: .combine)
  }
}

private struct StudioRival: View {
  let rival: ChaseBit.Rival
  let isOn: Bool
  let press: () -> Void

  var body: some View {
    let isMe = rival.me == true
    Button(action: press) {
      HStack(spacing: 12) {
        Text(rival.place ?? "").font(.body.weight(.semibold)).monospacedDigit().foregroundStyle(isMe ? Glow.accent : Color.white.opacity(0.76)).frame(minWidth: 22)
        StudioFace(rival: rival)
        VStack(alignment: .leading, spacing: 1) {
          Text(rival.name).font(.body.weight(isMe || isOn ? .semibold : .regular)).foregroundStyle(Color.white)
          if let detail = rival.detail, !detail.isEmpty { Text(detail).font(.footnote).foregroundStyle(Ink.soft) }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        Text(rival.end).font(.body.weight(.semibold)).monospacedDigit().foregroundStyle(isMe ? Glow.accent : Color.white)
      }
      .padding(.horizontal, 12)
      .padding(.vertical, 8)
      .frame(minHeight: 56)
      .background { if isMe { RoundedRectangle(cornerRadius: 20, style: .continuous).fill(Glow.accent.opacity(0.16)) } }
      .overlay { if isOn { RoundedRectangle(cornerRadius: 20, style: .continuous).strokeBorder(Glow.accent, lineWidth: 2) } }
      .contentShape(Rectangle())
    }
    .buttonStyle(Pressing(small: 0.98))
    .accessibilityElement(children: .combine)
    .accessibilityAddTraits(isOn ? [.isButton, .isSelected] : .isButton)
  }
}

/// The same on any other page, which has what sets off after them under it.
struct StudioChaseCard: View {
  let part: ChaseBit
  @State private var picked: String?

  var body: some View {
    VStack(spacing: 14) {
      StudioChase(part: part, picked: $picked)
      if let act = StudioChase.chosen(part, picked)?.act { StudioAct(act: act.set, isRound: false) }
    }
    .padding(Room.side)
    .background(StudioInk.night, in: RoundedRectangle(cornerRadius: 26, style: .continuous))
    .clipShape(RoundedRectangle(cornerRadius: 26, style: .continuous))
    .environment(\.colorScheme, .dark)
  }
}

extension Act {
  /// The same, as the one that stands out.
  var set: Act {
    var act = self
    act.kind = .go
    return act
  }
}
