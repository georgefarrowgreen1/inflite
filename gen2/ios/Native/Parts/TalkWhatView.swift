import SwiftUI
import UIKit

/// What was said, by itself: its words, its picture, a plan or a card, with what it answers and its reactions. In the thread; and, while it’s held, again over everything.
struct TalkWhat: View {
  let row: TalkRow
  /// What there is to do with one, in a chat where a message can be held. Without it there’s Apple’s own menu, and the web’s page.
  let hold: TalkPart.Hold?
  /// It’s held.
  var isHeld = false
  /// The one over everything, which is only looked at.
  var isCopy = false
  @Environment(Native.self) private var native
  @Environment(\.layoutDirection) private var direction
  @Environment(\.accessibilityReduceMotion) private var still
  @State private var selects = false
  /// Its picture’s open.
  @State private var sees = false
  @Namespace private var spot

  private enum Piece { case pic, words, plan, card }

  private var said: TalkPart.Said { row.said }
  private var text: String { said.text ?? "" }
  private var side: HorizontalAlignment { said.me ? .trailing : .leading }
  /// Its reactions are on the corner of whichever’s lowest.
  private var lowest: Piece { said.other != nil ? .card : said.plan != nil ? .plan : text.isEmpty ? .pic : .words }
  /// What’s said of all of it is said by the first of these there is, and so that’s what has what can be done with it.
  private var teller: Piece { !text.isEmpty ? .words : said.plan != nil ? .plan : said.pic != nil ? .pic : .card }

  var body: some View {
    VStack(alignment: side, spacing: 4) {
      if text.isEmpty, said.re != nil || said.over != nil { before }
      if said.pic != nil { picture.modifier(corner(.pic)) }
      if !text.isEmpty { bubble.modifier(corner(.words)) }
      if let plan = said.plan {
        TalkPlanView(plan: plan, spoken: row.spoken, hands: hands(.plan))
          .modifier(AppleMenu(isOn: hold == nil, corner: 26) { more })
          .modifier(corner(.plan))
      }
      if let other = said.other { card(other).modifier(hands(.card)).modifier(corner(.card)) }
    }
    .sheet(isPresented: $selects) { SelectText(text: text) }
  }

  private func corner(_ piece: Piece) -> TalkCorner { TalkCorner(said: said, isOn: !isCopy && hold != nil && piece == lowest) }
  private func hands(_ piece: Piece) -> TalkHands { TalkHands(said: piece == teller ? said : nil, hold: hold, isHeld: isHeld && !isCopy) }
  /// (letting go of one that’s been held or pulled doesn’t press what was under the finger as well)
  private var isFree: Bool { TalkHolds.shared.isFree }

  // MARK: Its words

  private var words: some View {
    Text(TalkLinks.of(text))
      .font(.body)
      .multilineTextAlignment(TalkLinks.isRightToLeft(text) == (direction == .rightToLeft) ? .leading : .trailing)
      .fixedSize(horizontal: false, vertical: true)
      .padding(.horizontal, 14)
      .padding(.vertical, 9)
  }

  @ViewBuilder private var inside: some View {
    if let re = said.re {
      VStack(alignment: .leading, spacing: 0) {
        if let over = said.over { sentOn(over) }
        TalkQuoted() {
          quoteBack
          quote(re)
          words
        }
      }
    } else if let over = said.over {
      VStack(alignment: .leading, spacing: -5) {
        sentOn(over)
        words
      }
    } else { words }
  }

  @ViewBuilder private func backed<Its: View>(_ its: Its, _ round: CGFloat) -> some View {
    if said.me {
      its.foregroundStyle(TalkLinks.onMine).tint(TalkLinks.onMine).background(TalkLinks.mine, in: RoundedRectangle(cornerRadius: round, style: .continuous))
    } else {
      its.foregroundStyle(Ink.main).tint(Glow.words).card(round)
    }
  }

  private var bubble: some View {
    backed(inside, 21)
      .modifier(AppleMenu(isOn: hold == nil, corner: 21) {
        Button { UIPasteboard.general.string = text } label: { Label("Copy", systemImage: "doc.on.doc") }
        Button { selects = true } label: { Label("Select text", systemImage: "text.cursor") }
        more
      })
      .environment(\.openURL, OpenURLAction { url in isFree ? goes(url) : .discarded })
      .accessibilityElement(children: .ignore)
      .accessibilityLabel(row.spoken)
      .accessibilityAddTraits(.isStaticText)
      .accessibilityActions {
        ForEach(TalkLinks.links(text), id: \.self) { link in
          Button("Open \(link.host ?? link.absoluteString)") { open(link) }
        }
        if hold == nil {
          Button("Copy") { UIPasteboard.general.string = text }
          Button("Reply, react and more") { native.open(place) }
        }
      }
      .modifier(hands(.words))
  }

  // MARK: What it answers

  private var quoteBack: some View {
    RoundedRectangle(cornerRadius: 13, style: .continuous).fill(said.me ? AnyShapeStyle(TalkLinks.onMine.opacity(0.12)) : AnyShapeStyle(Ink.fill))
  }
  private func quote(_ re: TalkPart.Re) -> some View {
    VStack(alignment: .leading, spacing: 1) {
      Text(re.who).font(.subheadline.weight(.bold)).lineLimit(1)
      if !re.text.isEmpty { Text(re.text).font(.subheadline).lineLimit(2).foregroundStyle(said.me ? AnyShapeStyle(TalkLinks.onMine) : AnyShapeStyle(Ink.soft)) }
    }
    .multilineTextAlignment(.leading)
    .padding(.horizontal, 11)
    .padding(.vertical, 7)
    .contentShape(Rectangle())
    .onTapGesture { if isFree { TalkHolds.shared.goes(to: re) } }
  }
  private func sentOn(_ over: String) -> some View {
    HStack(spacing: 5) {
      Glyph("forward", size: 13)
      Text(over).font(.footnote.weight(.medium))
    }
    .foregroundStyle(said.me ? AnyShapeStyle(TalkLinks.onMine) : AnyShapeStyle(Ink.soft))
    .padding(.horizontal, 14)
    .padding(.top, 8)
    .padding(.bottom, 1)
  }
  /// Over a picture, a recording or a card, which have no words of their own for it to be in.
  private var before: some View {
    backed(VStack(alignment: .leading, spacing: 0) {
      if let over = said.over { sentOn(over).padding(.bottom, said.re == nil ? 7 : 0) }
      if let re = said.re {
        TalkQuoted() {
          quoteBack
          quote(re)
        }
      }
    }, 18)
    .accessibilityHidden(true)
  }

  // MARK: Its picture

  @ViewBuilder private var picture: some View {
    let size = pictureSize
    let shown = Picture(said.pic)
      .frame(width: size.width, height: size.height)
      .clipShape(RoundedRectangle(cornerRadius: 20, style: .continuous))
      .contentShape(RoundedRectangle(cornerRadius: 20, style: .continuous))
    if let other = said.other {
      Button { if isFree { goes(to: other) } } label: { shown }
        .buttonStyle(Pressing(small: 0.985))
        .accessibilityLabel(text.isEmpty ? row.spoken : other.label)
        .modifier(hands(.pic))
    } else {
      Button { if isFree { see() } } label: { shown.matchedTransitionSource(id: said.id, in: spot) }
        .buttonStyle(Pressing(small: 0.985))
        .disabled(said.pic.map { native.picture($0) == nil } ?? true)
        .modifier(AppleMenu(isOn: hold == nil, corner: 20) { more })
        .accessibilityLabel(text.isEmpty ? row.spoken : "Picture")
        .accessibilityAddTraits(.isImage)
        .modifier(hands(.pic))
        .fullScreenCover(isPresented: $sees) { large }
    }
  }
  private func see() {
    sees = true
    // (as large as it can be had, once it’s wanted)
    native.press("see:\(said.id)")
  }
  /// It opens out of where it is, or only appears.
  @ViewBuilder private var large: some View {
    if let key = said.pic {
      let its = PicView(key: key, spoken: row.spoken).environment(native)
      if still { its } else { its.navigationTransition(.zoom(sourceID: said.id, in: spot)) }
    }
  }

  /// As it is, within reason. Room’s kept for one that hasn’t come.
  private var pictureSize: CGSize {
    let wide: CGFloat = 236
    guard let key = said.pic, let image = native.picture(key), image.size.width > 0, image.size.height > 0 else { return CGSize(width: wide, height: 177) }
    let tall = wide * image.size.height / image.size.width
    return tall > 320 ? CGSize(width: max(140, 320 / tall * wide), height: 320) : CGSize(width: wide, height: max(90, tall))
  }

  // MARK: A card

  private func goes(to other: TalkPart.Other) { if let press = other.press { native.press(press) } else { native.open(other.href) } }
  /// What the app can’t draw itself: what’s in it opens over the chat, or on the page that can.
  private func card(_ other: TalkPart.Other) -> some View {
    Button { if isFree { goes(to: other) } } label: {
      HStack(spacing: 10) {
        Text(other.label)
          .font(.body.weight(.semibold))
          .multilineTextAlignment(.leading)
          .fixedSize(horizontal: false, vertical: true)
        Glyph("next", size: 16).foregroundStyle(Ink.soft)
      }
      .foregroundStyle(Ink.main)
      .padding(.horizontal, 15)
      .padding(.vertical, 10)
      .frame(minHeight: Look.tap)
      .card(21)
      .contentShape(Rectangle())
    }
    .buttonStyle(Pressing(small: 0.985))
    // (with nothing else to it, it says whose it is and when as well)
    .accessibilityLabel(text.isEmpty && said.pic == nil ? row.spoken : other.label)
  }

  // MARK: Where it goes

  /// Everything else that can be done with it is on the web’s own page, which opens there.
  private var place: String { TalkHolds.web(native.path, said.id) }
  private var more: some View {
    Button { native.open(place) } label: { Label("Reply, react and more", systemImage: "arrowshape.turn.up.left") }
  }

  /// InFlite’s own open here. Anything else is the phone’s to open, and only what a link in a message should be.
  private func goes(_ url: URL) -> OpenURLAction.Result {
    switch TalkLinks.way(url) {
    case .here(let href):
      native.open(href)
      return .handled
    case .outside: return .systemAction
    case .no: return .discarded
    }
  }
  private func open(_ url: URL) {
    switch TalkLinks.way(url) {
    case .here(let href): native.open(href)
    case .outside: UIApplication.shared.open(url)
    case .no: break
    }
  }
}

/// Apple’s own menu on something that’s held, in a chat whose page doesn’t say what can be done with it.
private struct AppleMenu<Items: View>: ViewModifier {
  let isOn: Bool
  let corner: CGFloat
  @ViewBuilder let items: () -> Items

  func body(content: Content) -> some View {
    if isOn { content.contentShape(.contextMenuPreview, RoundedRectangle(cornerRadius: corner, style: .continuous)).contextMenu { items() } } else { content }
  }
}

/// What can be done with a message, for whoever can’t hold it or see what comes when it’s held; and once that’s shut, they’re back at the message.
struct TalkHands: ViewModifier {
  /// Nil for a part of one that isn’t what says it.
  let said: TalkPart.Said?
  let hold: TalkPart.Hold?
  let isHeld: Bool
  @AccessibilityFocusState private var reads: Bool
  @Environment(Native.self) private var native

  init(said: TalkPart.Said?, hold: TalkPart.Hold?, isHeld: Bool) {
    self.said = said
    self.hold = hold
    self.isHeld = isHeld
  }

  func body(content: Content) -> some View {
    if let said, let hold {
      let can = said.can ?? []
      content
        .accessibilityFocused($reads)
        .accessibilityActions {
          if can.contains("mark") { Button("React") { TalkHolds.shared.hold(said, on: native.path) } }
          ForEach(TalkHold.rows(hold, can: can, more: false) + TalkHold.rows(hold, can: can, more: true)) { act in
            Button(act.label) { TalkHolds.shared.does(act, with: said, native: native) }
          }
          if let re = said.re { Button("Go to what it answers") { TalkHolds.shared.goes(to: re) } }
        }
        .onChange(of: isHeld) { _, now in
          guard !now, TalkHolds.shared.returns else { return }
          Task { @MainActor in
            // (once what was over it has gone)
            try? await Task.sleep(nanoseconds: 450_000_000)
            if TalkHolds.shared.open == nil { reads = true }
          }
        }
    } else { content }
  }
}

// MARK: - On its corner

/// The reactions on the bottom corner that’s away from the message’s own side: half past its side, and mostly under it.
private struct TalkCorner: ViewModifier {
  let said: TalkPart.Said
  let isOn: Bool
  @Environment(Native.self) private var native

  func body(content: Content) -> some View {
    content.overlay(alignment: said.me ? .bottomLeading : .bottomTrailing) {
      if isOn, let marks = said.marks, !marks.isEmpty {
        TalkMarks(look: TalkHold.look(marks))
          // (something small to press, with room round it to do that)
          .padding(8)
          .contentShape(Rectangle())
          .onTapGesture { if TalkHolds.shared.isFree { TalkHolds.shared.hold(said, on: native.path) } }
          .offset(x: said.me ? -22 : 22, y: 26)
          .accessibilityHidden(true)
      }
    }
  }
}

/// An amber disc for the one they’ve given by themselves; and for anything else a capsule, with theirs lit in it.
private struct TalkMarks: View {
  let look: TalkHold.Look
  @Environment(\.colorSchemeContrast) private var contrast

  var body: some View {
    switch look {
    case .none: EmptyView()
    case .mine(let r):
      Text(verbatim: r)
        .font(.system(size: 15))
        .frame(width: 28, height: 28)
        .background(Glow.go, in: Circle())
        .background { Circle().fill(Room.ground).padding(-2) }
    case .several(let marks, let total):
      HStack(spacing: 1) {
        ForEach(marks, id: \.r) { mark in
          Text(verbatim: mark.r)
            .font(.system(size: 15))
            .frame(width: 24, height: 24)
            .background { if mark.mine == true { Circle().fill(Glow.go).opacity(0.35) } }
        }
        if let total { Text(verbatim: "\(total)").font(.footnote.weight(.semibold)).monospacedDigit().foregroundStyle(Ink.main).padding(.leading, 2).padding(.trailing, 4).dynamicTypeSize(...DynamicTypeSize.large) }
      }
      .padding(.horizontal, 3)
      .frame(minWidth: 30, minHeight: 28)
      // (flat, as the bubbles are, with an edge to be seen by: there may be a hundred of these, and each piece of glass is work for as long as it’s there)
      .background(Room.paper, in: Capsule())
      .overlay { Capsule().strokeBorder(Ink.line, lineWidth: contrast == .increased ? 1.5 : 1) }
      .background { Capsule().fill(Room.ground).padding(-2) }
    }
  }
}

// MARK: - What it answers, over its words

/// A quote and the words under it, both as wide as the wider of them. What’s behind the quote is the first of the three, and the words may not be there.
private struct TalkQuoted: Layout {
  private let edge: CGFloat = 5

  private func sizes(_ wide: CGFloat?, _ views: Subviews) -> (quote: CGSize, words: CGSize) {
    let quote = views[1].sizeThatFits(ProposedViewSize(width: wide.map { max(0, $0 - edge * 2) }, height: nil))
    let words = views.count > 2 ? views[2].sizeThatFits(ProposedViewSize(width: wide, height: nil)) : CGSize(width: 0, height: edge)
    return (quote, words)
  }

  func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
    guard subviews.count > 1 else { return .zero }
    let its = sizes(proposal.width, subviews)
    return CGSize(width: max(its.quote.width + edge * 2, its.words.width), height: edge + its.quote.height + its.words.height)
  }
  func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
    guard subviews.count > 1 else { return }
    let its = sizes(bounds.width, subviews), at = CGPoint(x: bounds.minX + edge, y: bounds.minY + edge), wide = max(0, bounds.width - edge * 2)
    subviews[0].place(at: at, proposal: ProposedViewSize(width: wide, height: its.quote.height))
    subviews[1].place(at: at, proposal: ProposedViewSize(width: wide, height: its.quote.height))
    if subviews.count > 2 { subviews[2].place(at: CGPoint(x: bounds.minX, y: at.y + its.quote.height), proposal: ProposedViewSize(width: bounds.width, height: its.words.height)) }
  }
}
