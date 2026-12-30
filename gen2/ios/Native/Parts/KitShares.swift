import SwiftUI

/// What people have shared: two beside each other, each by the shape of where it went, with something to say to it.
struct KitShares: View {
  let part: SharesBit
  @Environment(\.dynamicTypeSize) private var type

  private var rows: [[SharesBit.One]] {
    if type.isAccessibilitySize { return part.items.map { [$0] } }
    return stride(from: 0, to: part.items.count, by: 2).map { Array(part.items[$0..<min($0 + 2, part.items.count)]) }
  }

  var body: some View {
    VStack(alignment: .leading, spacing: 10) {
      if let title = part.title { PartTitle(title: title) }
      ForEach(rows, id: \.first?.id) { row in
        HStack(alignment: .top, spacing: 10) {
          ForEach(row) { one in ShareCard(one: one) }
          if row.count == 1, !type.isAccessibilitySize, part.items.count > 1 { Color.clear.frame(maxWidth: .infinity, maxHeight: 1) }
        }
        .fixedSize(horizontal: false, vertical: true)
      }
      if let end = part.end { ActsRow(acts: [end]) }
    }
  }
}

private struct ShareCard: View {
  let one: SharesBit.One
  @Environment(Native.self) private var native

  private func open() { if let href = one.href { native.open(href) } else { native.press(one.talk.id) } }

  var body: some View {
    VStack(alignment: .leading, spacing: 0) {
      Button(action: open) { about }
        .buttonStyle(Pressing(small: 0.98))
        .accessibilityElement(children: .ignore)
        .accessibilityLabel([one.name, one.by, one.when, one.figures, one.words ?? "", one.liked ?? ""].filter { !$0.isEmpty }.joined(separator: ", "))
        .accessibilityHint(one.href == nil ? "Opens what’s been said about it" : "")
        .accessibilityAddTraits(.isButton)
        .accessibilityAction { open() }
      Spacer(minLength: 0)
      foot
    }
    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
    .clipShape(RoundedRectangle(cornerRadius: 26, style: .continuous))
    .card()
    .modifier(MayGrow(href: one.href))
  }

  private var about: some View {
    VStack(alignment: .leading, spacing: 2) {
      ShareShape(shape: one.shape, glyph: one.glyph).frame(height: 92).padding(.bottom, 8)
      Text(one.name).font(.body.weight(.semibold)).tracking(-0.2).foregroundStyle(Ink.main)
      Text("\(one.by), \(one.when)").font(.subheadline).foregroundStyle(Ink.soft)
      Text(one.figures).font(.subheadline).monospacedDigit().foregroundStyle(Ink.main)
      if let words = one.words { Text(words).font(.subheadline).foregroundStyle(Ink.soft).lineLimit(3).padding(.top, 3) }
      if let liked = one.liked { Text(liked).font(.footnote).foregroundStyle(Ink.soft).padding(.top, 3) }
    }
    .multilineTextAlignment(.leading)
    .fixedSize(horizontal: false, vertical: true)
    .frame(maxWidth: .infinity, alignment: .leading)
    .padding(.horizontal, 14)
    .padding(.top, 14)
    .padding(.bottom, 4)
    .contentShape(Rectangle())
  }

  /// “Well done” is a heart with how many, and what’s been said a bubble with how many: the words are there for whoever can’t see that.
  private var foot: some View {
    HStack(spacing: 2) {
      if let like = one.like { ShareAct(glyph: like.on ? "heart.fill" : "heart", many: many(like.label), says: like.label, isOn: like.on) { native.press(like.id) } }
      ShareAct(glyph: "bubble.left", many: many(one.talk.label), says: one.talk.label, isOn: false) { native.press(one.talk.id) }
      Spacer(minLength: 0)
    }
    .padding(.horizontal, 4)
    .padding(.bottom, 4)
  }
  private func many(_ label: String) -> String? { label.split(separator: " ").first { Int($0) != nil }.map(String.init) }
}

private struct MayGrow: ViewModifier {
  let href: String?
  @ViewBuilder func body(content: Content) -> some View { if let href { content.grows(href, corner: 26) } else { content } }
}

private struct ShareAct: View {
  let glyph: String
  let many: String?
  let says: String
  let isOn: Bool
  let does: () -> Void
  @Environment(\.accessibilityReduceMotion) private var still

  var body: some View {
    Button(action: does) {
      HStack(spacing: 5) {
        Image(systemName: glyph)
          .font(.body.weight(.medium))
          .symbolEffect(.bounce, options: .speed(1.3), value: still ? false : isOn)
        if let many { Text(many).font(.subheadline.weight(.semibold)).monospacedDigit() }
      }
      .foregroundStyle(isOn ? AnyShapeStyle(Glow.coral) : AnyShapeStyle(Ink.soft))
      .padding(.horizontal, 10)
      .frame(minWidth: 44, minHeight: 44)
      .contentShape(Rectangle())
    }
    .buttonStyle(Pressing())
    .sensoryFeedback(.impact(weight: .light), trigger: isOn) { _, now in now }
    .accessibilityLabel(says)
    .accessibilityAddTraits(isOn ? [.isSelected] : [])
  }
}

/// Where it went, drawn along as it’s first seen; or what sort it was, where that isn’t known.
private struct ShareShape: View {
  let shape: String?
  let glyph: String
  @State private var drawn: Double = 0
  @Environment(\.accessibilityReduceMotion) private var still

  var body: some View {
    Group {
      if let shape {
        ShareLine(moves: DrawnSums.moves(shape))
          .trim(from: 0, to: still ? 1 : drawn)
          .stroke(BikeInk.hot, style: StrokeStyle(lineWidth: 3.5, lineCap: .round, lineJoin: .round))
          .padding(3)
          .firstSeen { withAnimation(still ? nil : .easeInOut(duration: 1)) { drawn = 1 } }
      } else { Glyph(glyph, size: 40).foregroundStyle(BikeInk.hot) }
    }
    .frame(maxWidth: .infinity, maxHeight: .infinity)
    .accessibilityHidden(true)
  }
}

private struct ShareLine: Shape {
  let moves: [DrawnSums.Move]

  /// As large as there’s room for, and in the middle, whatever part of its box it’s in.
  func path(in rect: CGRect) -> Path {
    var path = Path()
    for move in moves {
      switch move {
      case .move(let x, let y): path.move(to: CGPoint(x: x, y: y))
      case .line(let x, let y): if !path.isEmpty { path.addLine(to: CGPoint(x: x, y: y)) }
      case .curve(let a, let b, let c, let d, let x, let y): if !path.isEmpty { path.addCurve(to: CGPoint(x: x, y: y), control1: CGPoint(x: a, y: b), control2: CGPoint(x: c, y: d)) }
      case .close: path.closeSubpath()
      }
    }
    let box = path.boundingRect
    guard !path.isEmpty, box.width + box.height > 0 else { return Path() }
    let scale: CGFloat = min(rect.width / max(box.width, 1), rect.height / max(box.height, 1))
    let across = CGAffineTransform(translationX: rect.midX - box.midX * scale, y: rect.midY - box.midY * scale).scaledBy(x: scale, y: scale)
    return path.applying(across)
  }
}
