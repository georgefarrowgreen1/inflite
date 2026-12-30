import SwiftUI
import UIKit

/// Keeps a field and the page’s own word of it together: each letter’s sent as it’s typed, and what comes back is only put in the field where it’s news to it.
struct LetterKeeps: ViewModifier {
  let id: String
  let value: String
  @Binding var typed: String
  @State private var echo = Echo()
  @State private var began = false
  @Environment(Native.self) private var native

  func body(content: Content) -> some View {
    content
      .onAppear {
        guard !began else { return }
        began = true
        typed = value
      }
      .onChange(of: value) { _, now in if let says = echo.came(now, over: typed) { typed = says } }
      .onChange(of: typed) { _, now in
        guard began, now != value || !echo.isStill else { return }
        echo.sent(now)
        native.press(id, value: now)
      }
  }
}

/// The words of an email. They’re told to the page as they’re typed, as a note’s are (WriteBox.swift), and the time it understood of them is underlined.
struct LetterBox: UIViewRepresentable {
  let part: WritePart
  let id: String
  let native: Native
  let pictures: [String: UIImage]
  /// What was understood, as it’s offered.
  let offers: String?
  /// It goes up each time the words are to be typed in.
  let wants: Int

  @MainActor final class Keeper {
    var echo = Echo()
    var said: [WroteLine]?
    var wait: Task<Void, Never>?
    var offers: String?
    var had = 0
    let line = CAShapeLayer()
    var width: CGFloat = 0

    func underline(_ box: WriteText) {
      let path = UIBezierPath(), spot = offers.flatMap { LetterSums.spot(of: $0, in: box.textStorage.string) }
      if let spot {
        let glyphs = box.layoutManager.glyphRange(forCharacterRange: spot, actualCharacterRange: nil), top = box.textContainerInset.top
        box.layoutManager.enumerateEnclosingRects(forGlyphRange: glyphs, withinSelectedGlyphRange: NSRange(location: NSNotFound, length: 0), in: box.textContainer) { its, _ in
          path.append(UIBezierPath(roundedRect: CGRect(x: its.minX, y: its.maxY + top - 3, width: its.width, height: 3), cornerRadius: 1.5))
        }
      }
      CATransaction.begin()
      CATransaction.setDisableActions(true)
      line.path = path.cgPath
      CATransaction.commit()
    }
  }
  func makeCoordinator() -> Keeper { Keeper() }

  func makeUIView(context: Context) -> WriteText {
    let box = WriteText(), line = context.coordinator.line
    box.accessibilityLabel = part.label
    line.fillColor = UIColor(red: 1, green: 0.67, blue: 0.32, alpha: 1).cgColor
    box.layer.addSublayer(line)
    return box
  }
  func updateUIView(_ box: WriteText, context: Context) {
    let keeper = context.coordinator, id = id, native = native
    box.says = part.holds
    keeper.offers = offers
    box.changed = { [weak box] lines in
      let words = WriteSums.said(lines)
      @MainActor func send() {
        keeper.wait?.cancel()
        keeper.wait = nil
        native.unsent = nil
        keeper.echo.sent(WriteSums.key(lines))
        native.press(id, value: words)
      }
      if let box { keeper.underline(box) }
      // (a long one isn’t said again at every letter, and is before anything else is pressed)
      keeper.wait?.cancel()
      if words.utf8.count < 6000 { return send() }
      native.unsent = send
      keeper.wait = Task { @MainActor in
        try? await Task.sleep(for: .milliseconds(150))
        if !Task.isCancelled { send() }
      }
    }
    if keeper.said != part.lines {
      let isFirst = keeper.said == nil
      keeper.said = part.lines
      if isFirst { box.show(part.lines, pictures: pictures) } else if keeper.wait == nil, keeper.echo.came(WriteSums.key(part.lines), over: WriteSums.key(box.lines)) != nil { box.show(part.lines, pictures: pictures) }
    }
    box.see(pictures)
    if keeper.had != wants {
      keeper.had = wants
      Task { @MainActor in _ = box.becomeFirstResponder() }
    }
    // (once it’s been laid out)
    Task { @MainActor in keeper.underline(box) }
  }
  func sizeThatFits(_ proposal: ProposedViewSize, uiView: WriteText, context: Context) -> CGSize? {
    let width = proposal.width.flatMap { $0.isFinite && $0 > 0 ? $0 : nil } ?? 320, keeper = context.coordinator
    if keeper.width != width {
      keeper.width = width
      Task { @MainActor in keeper.underline(uiView) }
    }
    return CGSize(width: width, height: max(160, uiView.sizeThatFits(CGSize(width: width, height: .greatestFiniteMagnitude)).height))
  }
}

/// One after another, and on to the next line when there’s no more room.
struct LetterFlow: Layout {
  var gap: CGFloat = 8

  private func places(_ views: Subviews, _ room: CGFloat) -> ([CGRect], CGFloat) {
    var out: [CGRect] = [], x: CGFloat = 0, y: CGFloat = 0, tall: CGFloat = 0
    for view in views {
      var size = view.sizeThatFits(.unspecified)
      if size.width > room { size = view.sizeThatFits(ProposedViewSize(width: room, height: nil)) }
      if x > 0, x + size.width > room {
        x = 0
        y += tall + gap
        tall = 0
      }
      out.append(CGRect(x: x, y: y, width: min(size.width, room), height: size.height))
      x += size.width + gap
      tall = max(tall, size.height)
    }
    return (out, y + tall)
  }
  func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
    let room = proposal.width.flatMap { $0.isFinite ? $0 : nil } ?? 340
    return CGSize(width: room, height: places(subviews, room).1)
  }
  func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
    for (view, at) in zip(subviews, places(subviews, bounds.width).0) {
      view.place(at: CGPoint(x: bounds.minX + at.minX, y: bounds.minY + at.minY), proposal: .init(width: at.width, height: at.height))
    }
  }
}
