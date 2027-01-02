import SwiftUI
import UIKit

/// A picture the page has sent, by its key: filling its frame, or nothing until it comes.
struct Picture: View {
  private let key: String?
  @Environment(Native.self) private var native

  init(_ key: String?) { self.key = key }

  var body: some View {
    if let key, let image = native.picture(key) {
      Image(uiImage: image).resizable().scaledToFill().accessibilityHidden(true)
    } else {
      Rectangle().fill(Ink.fill).accessibilityHidden(true)
    }
  }
}

/// Someone: their picture, or their initials. Their name’s always beside it, so VoiceOver isn’t told twice.
struct FaceView: View {
  private let face: Face
  private let size: CGFloat
  @Environment(Native.self) private var native

  init(_ face: Face, size: CGFloat = 44) {
    self.face = face
    self.size = size
  }

  private var initials: String {
    let words = face.name.split(whereSeparator: { $0 == " " || $0 == "-" })
    let first = words.first?.first.map { String($0) } ?? ""
    let last = words.count > 1 ? words.last?.first.map { String($0) } ?? "" : ""
    return (first + last).uppercased()
  }

  var body: some View {
    ZStack {
      if let pic = face.pic, native.picture(pic) != nil {
        Picture(pic)
      } else {
        Circle().fill(Glow.face(face.id))
        Text(initials)
          .font(.system(size: size * 0.38, weight: .semibold))
          .foregroundStyle(.white)
      }
    }
    .frame(width: size, height: size)
    .clipShape(Circle())
    .accessibilityHidden(true)
  }
}

/// Asks first, for what can’t be undone, then does it.
struct Asking: ViewModifier {
  let act: Act
  @Binding var asks: Bool
  @Environment(Native.self) private var native

  func body(content: Content) -> some View {
    content.confirmationDialog(act.sure?.title ?? act.label, isPresented: $asks, titleVisibility: .visible) {
      Button(act.sure?.label ?? act.label, role: act.kind == .danger ? ButtonRole.destructive : nil) { native.press(act) }
      Button("Cancel", role: .cancel) {}
    } message: {
      if let detail = act.sure?.detail { Text(detail) }
    }
  }
}

/// Something to press, as wide as it’s given. One that has others in it opens them as a menu, and does nothing itself.
struct ActButton: View {
  private let act: Act
  private let flat: Bool
  @State private var asks = false
  /// The one in its menu that asks first.
  @State private var asked: Act?
  @Environment(Native.self) private var native
  @Environment(\.paperLook) private var look
  @Environment(\.onCard) private var onCard
  @Environment(\.actsAreFlat) private var allFlat
  @Environment(\.actDoes) private var does
  @Environment(\.actsAreGlass) private var allGlass

  init(_ act: Act, flat: Bool = false) {
    self.act = act
    self.flat = flat
  }

  private var isFlat: Bool { flat || allFlat }
  private var tall: CGFloat {
    if allGlass { return 52 }
    if isFlat { return 50 }
    return act.kind == .go ? 54 : 48
  }

  private var words: AnyShapeStyle {
    switch act.kind ?? .plain {
    case .go: return AnyShapeStyle(Glow.onAccent)
    case .danger: return AnyShapeStyle(Look.bad)
    case .plain: return act.on == true ? AnyShapeStyle(Glow.onAccent) : AnyShapeStyle(Ink.main)
    }
  }

  private var label: some View {
    HStack(spacing: 8) {
      if let glyph = act.glyph { Glyph(glyph, size: 20) }
      Text(act.label)
        .font(.body.weight(.semibold))
        .multilineTextAlignment(.center)
        .fixedSize(horizontal: false, vertical: true)
    }
    .foregroundStyle(words)
    .padding(.horizontal, 14)
    .padding(.vertical, 10)
    .frame(maxWidth: .infinity, minHeight: tall)
  }
  private var face: some View { label.modifier(ActBack(isGo: act.kind == .go || act.on == true, isGlass: (look == .full || allGlass) && !onCard, isFlat: isFlat)) }

  var body: some View {
    if let acts = act.acts, !acts.isEmpty { menu(acts) } else {
      Button { ask(act) } label: { face }
        .buttonStyle(Pressing())
        .disabled(act.off == true)
        .opacity(act.off == true ? 0.5 : 1)
        .accessibilityAddTraits(act.on == true ? .isSelected : [])
        .modifier(Asking(act: act, asks: $asks))
    }
  }

  private func ask(_ one: Act) {
    guard one.sure != nil else {
      if let does, does(one) { return }
      native.press(one)
      return
    }
    asked = one
    asks = true
  }

  /// Apple’s own menu, which opens out of the button.
  private func menu(_ acts: [Act]) -> some View {
    Menu {
      ForEach(acts) { one in
        Button(role: one.kind == .danger ? ButtonRole.destructive : nil) { ask(one) } label: { MenuWords(act: one) }
          .disabled(one.off == true)
          .accessibilityAddTraits(one.on == true ? .isSelected : [])
      }
    } label: { face }
      .menuOrder(.fixed)
      .disabled(act.off == true)
      .opacity(act.off == true ? 0.5 : 1)
      .accessibilityLabel(act.label)
      .modifier(Asking(act: asked ?? act, asks: $asks))
  }
}

private struct ActBack: ViewModifier {
  let isGo: Bool
  let isGlass: Bool
  let isFlat: Bool
  private var shape: RoundedRectangle { RoundedRectangle(cornerRadius: isFlat ? 25 : isGo ? 27 : 24, style: .continuous) }

  func body(content: Content) -> some View {
    if isGo, isFlat {
      content.background(Glow.go, in: shape).contentShape(shape)
    } else if isGo {
      content
        .background(Glow.go, in: shape)
        .overlay { shape.strokeBorder(LinearGradient(colors: [.white.opacity(0.7), .white.opacity(0.1), .white.opacity(0.3)], startPoint: .top, endPoint: .bottom), lineWidth: 1) }
        .shadow(color: Glow.accent.opacity(0.22), radius: 12, y: 5)
        .contentShape(shape)
    } else if isGlass {
      content.glass(24, live: true)
    } else {
      content.background(Ink.fill, in: shape).contentShape(shape)
    }
  }
}

/// Several to press: beside each other where they fit, and one under the other where they don’t. The one that stands out is last.
struct ActsRow: View {
  let acts: [Act]
  @Environment(\.dynamicTypeSize) private var type

  var body: some View {
    if acts.count > 1, acts.allSatisfy({ $0.small == true && $0.glyph != nil }) {
      HStack(spacing: 8) {
        ForEach(acts) { act in SmallAct(act: act) }
        Spacer(minLength: 0)
      }
    } else {
      Abreast(may: !type.isAccessibilitySize && acts.count <= 3) { ForEach(acts) { act in ActButton(act) } }
    }
  }
}

/// Beside each other when all their words fit on a line each: the same width where that does, or as wide as their words need. Under each
/// other when they don’t, so that no button’s words are ever cut short.
private struct Abreast: Layout {
  let may: Bool
  private let gap: CGFloat = 9

  /// How wide each is, or nothing when they’re to go under each other.
  private func widths(_ views: Subviews, _ room: CGFloat) -> [CGFloat]? {
    guard may, !views.isEmpty else { return nil }
    let needs = views.map { $0.sizeThatFits(.unspecified).width.rounded(.up) }, all = needs.reduce(0, +)
    let left = room - gap * CGFloat(views.count - 1), even = left / CGFloat(views.count)
    if needs.allSatisfy({ $0 <= even }) { return needs.map { _ in even } }
    return all <= left ? needs.map { $0 + (left - all) / CGFloat(views.count) } : nil
  }

  private func room(_ proposal: ProposedViewSize, _ views: Subviews) -> CGFloat {
    if let width = proposal.width, width.isFinite { return width }
    return views.map { $0.sizeThatFits(.unspecified).width.rounded(.up) }.reduce(0, +) + gap * CGFloat(max(0, views.count - 1))
  }

  func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
    let room = room(proposal, subviews)
    if let widths = widths(subviews, room) {
      return CGSize(width: room, height: zip(subviews, widths).map { $0.sizeThatFits(.init(width: $1, height: nil)).height }.max() ?? 0)
    }
    let tall = subviews.map { $0.sizeThatFits(.init(width: room, height: nil)).height }.reduce(0, +)
    return CGSize(width: room, height: tall + gap * CGFloat(max(0, subviews.count - 1)))
  }

  func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
    if let widths = widths(subviews, bounds.width) {
      var x = bounds.minX
      for (view, width) in zip(subviews, widths) {
        view.place(at: CGPoint(x: x, y: bounds.minY), proposal: .init(width: width, height: bounds.height))
        x += width + gap
      }
    } else {
      var y = bounds.minY
      for view in subviews {
        let size = view.sizeThatFits(.init(width: bounds.width, height: nil))
        view.place(at: CGPoint(x: bounds.minX, y: y), proposal: .init(width: bounds.width, height: size.height))
        y += size.height + gap
      }
    }
  }
}

/// A round one for the corner: a glyph where it has one, or its words.
struct CornerButton: View {
  let act: Act
  /// A menu without a glyph says its words: “Ride, last 3 months”.
  var worded = false
  @State private var asks = false
  /// The one in its menu that asks first.
  @State private var asked: Act?
  @Environment(Native.self) private var native

  var body: some View {
    if let acts = act.acts, !acts.isEmpty { menu(acts) } else { button }
  }

  /// Apple’s own menu, which opens out of the button.
  private func menu(_ acts: [Act]) -> some View {
    Menu {
      ForEach(acts) { act in
        Button(role: act.kind == .danger ? .destructive : nil) {
          if act.sure == nil { native.press(act) } else {
            asked = act
            asks = true
          }
        } label: {
          MenuWords(act: act)
        }
        .disabled(act.off == true)
        .accessibilityAddTraits(act.on == true ? .isSelected : [])
      }
    } label: {
      if worded, act.glyph == nil { CornerWords(words: act.label) } else { CornerLabel(glyph: act.glyph ?? "plus") }
    }
    .menuOrder(.fixed)
    .accessibilityLabel(act.label)
    .modifier(Asking(act: asked ?? act, asks: $asks))
  }

  private var button: some View {
    Button {
      if act.sure != nil { asks = true } else { native.press(act) }
    } label: {
      CornerLabel(glyph: act.glyph, words: act.glyph == nil ? act.label : nil)
    }
    .buttonStyle(Pressing())
    .disabled(act.off == true)
    .opacity(act.off == true ? 0.5 : 1)
    .accessibilityLabel(act.label)
    // (not on a menu of Apple’s, which being held opens)
    .accessibilityShowsLargeContentViewer { Label(act.label, systemImage: Glyph.symbol(act.glyph ?? "more")) }
    .accessibilityAddTraits(act.on == true ? .isSelected : [])
    .modifier(Asking(act: act, asks: $asks))
  }
}

/// One line of Apple’s own menu: a tick at what’s on, or its glyph.
struct MenuWords: View {
  let act: Act

  var body: some View {
    if act.on == true { Label(act.label, systemImage: "checkmark") } else if let glyph = act.glyph { Label(act.label, systemImage: Glyph.symbol(glyph)) } else { Text(act.label) }
  }
}

/// What’s chosen, with a menu of the others behind it.
private struct CornerWords: View {
  let words: String

  var body: some View {
    HStack(spacing: 6) {
      Text(words).font(.subheadline.weight(.semibold)).lineLimit(1).minimumScaleFactor(0.8)
      Glyph("down", size: 12)
    }
    .foregroundStyle(Ink.main)
    .padding(.horizontal, 15)
    .frame(minHeight: 46)
    .glass(23, live: true)
  }
}

struct CornerLabel: View {
  var glyph: String?
  var words: String?

  var body: some View {
    HStack(spacing: 6) {
      if let glyph { Glyph(glyph, size: 20) }
      if let words { Text(words).font(.subheadline.weight(.semibold)).lineLimit(1) }
    }
    .foregroundStyle(Ink.main)
    .padding(.horizontal, words == nil ? 0 : 14)
    .frame(minWidth: 46, minHeight: 46)
    .glass(23, live: true)
  }
}
