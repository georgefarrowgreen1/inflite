import SwiftUI

/// Who’s written, as their faces: what whoever’s chosen says, what can be answered, and the rest of the inbox.
struct ShelfMailView: View {
  private let page: ShelfPiece<ShelfMail>

  init(_ page: ShelfPiece<ShelfMail>) { self.page = page }

  var body: some View {
    ShelfLaid(page, hasRows: page.got?.rows.isEmpty == false) { ShelfFacesGhost() } inside: { got in ShelfLetters(mail: got) }.shelfDraws(.mail)
  }
}

private struct ShelfLetters: View {
  let mail: ShelfMail
  /// Whose face was pressed. Nil: it’s as it came, with whoever’s waiting said, or that nothing’s new.
  @State private var on: String?
  @ScaledMetric(relativeTo: .title2) private var size: CGFloat = 22
  @Environment(Native.self) private var native
  @Environment(\.pageShows) private var shows
  @Environment(\.accessibilityReduceMotion) private var still

  private var isQuiet: Bool { mail.quiet != nil }
  /// Whoever’s letter is said.
  private var chosen: ShelfMail.One? { mail.faces.first { $0.id == on } ?? (isQuiet ? nil : mail.faces.first) }

  var body: some View {
    let chosen = chosen
    VStack(alignment: .leading, spacing: 0) {
      ShelfFaces(mail: mail, chosen: chosen?.id, isPressed: on != nil && chosen?.id == on) { one in withAnimation(still ? nil : Animation.small) { on = one.id } }
      if let chosen {
        FitsSay(title: chosen.title).padding(.top, 16)
        VStack(alignment: .leading, spacing: 6) {
          Text(chosen.says).font(.system(size: size)).tracking(-0.4).lineSpacing(2.7).foregroundStyle(Ink.main).lineLimit(4)
          if let then = chosen.then, !then.isEmpty { Text(then).font(.body).foregroundStyle(Ink.soft) }
        }
        .multilineTextAlignment(.leading)
        .fixedSize(horizontal: false, vertical: true)
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(.horizontal, FitsRoom.side)
        .padding(.top, 7)
        .contentTransition(still ? .identity : .opacity)
        if !chosen.acts.isEmpty { ShelfActs(acts: chosen.acts).padding(.top, 17) }
      } else if let quiet = mail.quiet {
        FitsSay(title: quiet.title, text: quiet.text).padding(.top, 18)
      }
      rows.padding(.top, chosen == nil ? 14 : 18)
    }
    .onChange(of: shows) { _, now in if !now { on = nil } }
  }

  private var rows: some View {
    VStack(spacing: 0) {
      ForEach(mail.rows) { row in
        if row.id != mail.rows.first?.id { ShelfRule() }
        // (bold only where it hasn’t been read)
        ShelfRow(row.name, text: row.says, isBold: row.fresh == true, says: [row.fresh == true ? "New" : "", row.name, row.says, row.time].filter { !$0.isEmpty }.joined(separator: ", "), does: { native.open(row.href) }) {
          FaceView(row.face, size: 44)
        } end: {
          ShelfEnd(text: row.time)
        }
        .grows(row.href, corner: 14)
        .modifier(RoomMenu(acts: row.acts ?? []))
      }
    }
  }
}

// MARK: - The faces

/// Up to five of them on one line, whoever’s waiting the largest, and how many are new at its end. In the largest words they’re one under another.
private struct ShelfFaces: View {
  let mail: ShelfMail
  let chosen: String?
  /// Somebody’s been pressed: they’re lifted a little, and the others are fainter.
  let isPressed: Bool
  let choose: (ShelfMail.One) -> Void
  @ScaledMetric(relativeTo: .largeTitle) private var size: CGFloat = 34
  @State private var room: CGFloat = 342
  @Environment(Native.self) private var native
  @Environment(\.dynamicTypeSize) private var type

  private var isQuiet: Bool { mail.quiet != nil }

  var body: some View {
    if type.isAccessibilitySize { rows } else { line }
  }

  private var line: some View {
    let its = ShelfSpots.faces(mail.faces.count, isQuiet: isQuiet, room: Double(room), new: mail.unread, size: Double(min(size, 40))), tall = CGFloat(its.first)
    return VStack(alignment: .leading, spacing: 12) {
      HStack(alignment: .top, spacing: CGFloat(its.gap)) {
        ForEach(Array(mail.faces.enumerated()), id: \.element.id) { n, one in
          ShelfFace(one: one, size: CGFloat(n == 0 ? its.first : its.rest), tall: tall, gap: CGFloat(its.gap), isOn: chosen == one.id, isPressed: isPressed, choose: { choose(one) })
        }
      }
      .frame(maxWidth: .infinity, alignment: .leading)
      .overlay(alignment: .topTrailing) { if its.hasCount { count.frame(height: tall) } }
      // (five of them on the narrowest phones leave nothing for it beside them, so it’s under them)
      if mail.unread > 0, !isQuiet, !its.hasCount { Text("\(mail.unread) new").font(.headline).foregroundStyle(Ink.main) }
    }
    .onGeometryChange(for: CGFloat.self) { $0.size.width } action: { room = $0 }
    .padding(.horizontal, FitsRoom.side)
  }
  private var count: some View {
    VStack(alignment: .trailing, spacing: -4) {
      Text("\(mail.unread)").font(.system(size: min(size, 40), weight: .bold)).tracking(-1).monospacedDigit().foregroundStyle(Ink.main)
      Text("new").font(.subheadline).foregroundStyle(Ink.soft)
    }
    .dynamicTypeSize(...DynamicTypeSize.xxLarge)
    .accessibilityElement(children: .ignore)
    .accessibilityLabel("\(mail.unread) new")
  }

  private var rows: some View {
    VStack(spacing: 0) {
      if mail.unread > 0, !isQuiet { Text("\(mail.unread) new").font(.headline).foregroundStyle(Ink.main).frame(maxWidth: .infinity, alignment: .leading).padding(.horizontal, FitsRoom.side) }
      ForEach(mail.faces) { one in
        if one.id != mail.faces.first?.id { ShelfRule() }
        let isOn = chosen == one.id
        ShelfRow(one.name, text: one.time, isBold: isOn, says: one.aloud, does: { if isOn { native.open(one.href) } else { choose(one) } }) {
          EmptyView()
        } end: {
          if isOn { ShelfArrow() }
        }
        .accessibilityAddTraits(isOn ? .isSelected : [])
      }
    }
  }
}

private extension ShelfMail.One {
  /// “Ben, 40 minutes ago, needs an answer”
  var aloud: String { [name, time.replacingOccurrences(of: " min ago", with: " minutes ago"), asks == true ? "needs an answer" : ""].filter { !$0.isEmpty }.joined(separator: ", ") }
}

/// One of them. A press says what they wrote, and another opens it.
private struct ShelfFace: View {
  let one: ShelfMail.One
  let size: CGFloat
  /// The first of them, whose middle they’re all level with.
  let tall: CGFloat
  let gap: CGFloat
  let isOn: Bool
  let isPressed: Bool
  let choose: () -> Void
  @State private var place = Place()
  @ScaledMetric(relativeTo: .callout) private var name: CGFloat = 16
  @Environment(Native.self) private var native
  @Environment(\.pageShows) private var shows
  @Environment(\.accessibilityReduceMotion) private var still

  /// (not watched: nothing’s drawn by it. Its page opens out of it only on the press that opens it, so it isn’t `.grows`)
  private final class Place { var rect: CGRect = .zero }

  var body: some View {
    // (a name may go a little way into the room beside it, and never as far as the next)
    let more = max(0, gap - 4)
    Button { pressed() } label: {
      VStack(spacing: 0) {
        FaceView(one.face, size: size)
          .onGeometryChange(for: CGRect.self) { $0.frame(in: .global) } action: { now in
            place.rect = now
            if shows { Stage.shared.spots[one.href] = Touched(rect: now, corner: Double(size / 2)) }
          }
          .scaleEffect(isPressed && isOn && !still ? 1.05 : 1)
          .opacity(isPressed && !isOn ? 0.6 : 1)
          .frame(height: tall)
        VStack(spacing: 1) {
          Text(one.name).font(.system(size: name, weight: .semibold)).foregroundStyle(Ink.main)
          Text(one.time).font(.subheadline).foregroundStyle(Ink.soft)
        }
        .lineLimit(1)
        .minimumScaleFactor(0.7)
        .frame(width: size + more)
        .padding(.top, 7)
        .padding(.bottom, 1)
      }
      .frame(width: size)
      .contentShape(Rectangle())
    }
    .buttonStyle(Pressing())
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(one.aloud)
    .accessibilityHint(isOn ? "Opens the letter" : "Says what’s in it")
    .accessibilityAddTraits(isOn ? [.isButton, .isSelected] : .isButton)
  }

  private func pressed() {
    guard isOn else { return choose() }
    Stage.shared.touched(place.rect, corner: Double(size / 2))
    native.open(one.href)
  }
}

/// Three of nobody.
private struct ShelfFacesGhost: View {
  var body: some View {
    HStack(spacing: 34) { ForEach(0..<3, id: \.self) { _ in Circle().fill(FitsInk.ghost).frame(width: 72, height: 72) } }
      .frame(maxWidth: .infinity, alignment: .leading)
      .padding(.horizontal, FitsRoom.side)
  }
}
