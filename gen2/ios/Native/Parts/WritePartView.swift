import SwiftUI
import UIKit

/// A note or an email being written, by the iPhone’s own keyboard and with its own bar of styles. The page keeps what it says.
struct WritePartView: View {
  let part: WritePart
  let id: String
  @Environment(Native.self) private var native
  @Environment(\.inRows) private var inRows

  var body: some View {
    let keys = Set(part.lines.compactMap(\.pic)), pictures = Dictionary(uniqueKeysWithValues: keys.compactMap { key in native.picture(key).map { (key, $0) } })
    let box = WriteBox(part: part, id: id, native: native, pictures: pictures).frame(minHeight: inRows ? 300 : 220, alignment: .top)
    if inRows { box.padding(.horizontal, Room.card).padding(.vertical, 6) } else { box.modifier(Boxed()) }
  }
}

private struct WriteBox: UIViewRepresentable {
  let part: WritePart
  let id: String
  let native: Native
  let pictures: [String: UIImage]

  @MainActor final class Keeper {
    var echo = Echo()
    var said: [WroteLine]?
    var wait: Task<Void, Never>?
  }
  func makeCoordinator() -> Keeper { Keeper() }

  func makeUIView(context: Context) -> WriteText {
    let box = WriteText()
    box.accessibilityLabel = part.label
    return box
  }
  func updateUIView(_ box: WriteText, context: Context) {
    let keeper = context.coordinator, id = id, native = native
    box.accessibilityLabel = part.label
    box.says = part.holds
    box.changed = { lines in
      let words = WriteSums.said(lines)
      @MainActor func send() {
        keeper.wait?.cancel()
        keeper.wait = nil
        native.unsent = nil
        keeper.echo.sent(WriteSums.key(lines))
        native.press(id, value: words)
      }
      // (a long one isn’t said again at every letter, and is before anything else is pressed)
      keeper.wait?.cancel()
      if words.utf8.count < 6000 { return send() }
      native.unsent = send
      keeper.wait = Task { @MainActor in
        try? await Task.sleep(for: .milliseconds(350))
        if !Task.isCancelled { send() }
      }
    }
    if keeper.said != part.lines {
      let isFirst = keeper.said == nil
      keeper.said = part.lines
      if isFirst { box.show(part.lines, pictures: pictures) } else if keeper.wait == nil, keeper.echo.came(WriteSums.key(part.lines), over: WriteSums.key(box.lines)) != nil { box.show(part.lines, pictures: pictures) }
    }
    box.see(pictures)
  }
  func sizeThatFits(_ proposal: ProposedViewSize, uiView: WriteText, context: Context) -> CGSize? {
    let width = proposal.width.flatMap { $0.isFinite && $0 > 0 ? $0 : nil } ?? 320
    return CGSize(width: width, height: max(220, uiView.sizeThatFits(CGSize(width: width, height: .greatestFiniteMagnitude)).height))
  }
}

/// Who it’s to: a name for each, pressed to take them out, and somewhere to type another. Who it might be is under it.
struct PeoplePartView: View {
  let part: PeoplePart
  let id: String
  @State private var typed = ""
  @State private var echo = Echo()
  @State private var began = false
  @FocusState private var isIn: Bool
  @Environment(Native.self) private var native
  @Environment(\.focusOn) private var focusOn
  @Environment(\.isOver) private var isOver
  @Environment(\.inRows) private var inRows

  var body: some View {
    VStack(alignment: .leading, spacing: 6) {
      VStack(alignment: .leading, spacing: 0) {
        HStack(alignment: .top, spacing: 10) {
          Text(part.label).foregroundStyle(Ink.soft).padding(.top, 14).accessibilityHidden(true)
          Flow(gap: 6) {
            ForEach(part.items) { one in token(one) }
            field.frame(minWidth: 130).layoutPriority(1)
          }
          .padding(.vertical, 6)
          ForEach(part.acts ?? [], id: \.id) { act in
            Button(act.label) { native.press(act) }.font(.subheadline.weight(.semibold)).foregroundStyle(Glow.words).frame(minWidth: 44, minHeight: 50)
          }
        }
        ForEach(part.options) { one in option(one) }
      }
      .modifier(Boxed(isBad: part.error != nil, isIn: isIn))
      .padding(.horizontal, inRows ? Room.card : 0)
      if let error = part.error { Text(error).font(.footnote.weight(.medium)).foregroundStyle(Look.bad).padding(.horizontal, inRows ? Room.card : 4).padding(.bottom, inRows ? 10 : 0) }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
  }

  private var field: some View {
    TextField(part.label, text: $typed, prompt: Text(""))
      .keyboardType(.emailAddress)
      .textInputAutocapitalization(.never)
      .autocorrectionDisabled()
      .submitLabel(.next)
      .foregroundStyle(Ink.main)
      .tint(Glow.words)
      .focused($isIn)
      .frame(minHeight: 38)
      .accessibilityLabel(part.label)
      .onSubmit {
        native.press("\(id):enter")
        // (there’s often another)
        isIn = !typed.isEmpty
      }
      .onAppear {
        guard !began else { return }
        began = true
        typed = part.value
        if focusOn == id { isIn = true }
      }
      .onChange(of: focusOn) { _, now in if now == id { isIn = true } }
      .onChange(of: part.value) { _, now in if let says = echo.came(now, over: typed) { typed = says } }
      .onChange(of: typed) { _, now in
        guard now != part.value || !echo.isStill else { return }
        echo.sent(now)
        native.press(id, value: now)
      }
      .onChange(of: isIn) { _, now in if !now, isOver == (native.over != nil) { native.press("\(id):out") } }
  }
  private func token(_ one: PeoplePart.One) -> some View {
    Button { native.press(one.id) } label: {
      HStack(spacing: 6) {
        Text(one.label).lineLimit(1)
        Image(systemName: "xmark").font(.caption2.weight(.bold)).foregroundStyle(Ink.soft)
      }
      .font(.subheadline.weight(.medium))
      .foregroundStyle(one.bad == true ? AnyShapeStyle(Look.bad) : AnyShapeStyle(Ink.main))
      .padding(.horizontal, 12)
      .frame(minHeight: 34)
      .background(Ink.fill, in: Capsule())
      .frame(minHeight: 44)
      .contentShape(Capsule())
    }
    .buttonStyle(.plain)
    .accessibilityLabel("Take out \(one.label)")
  }
  private func option(_ one: PeoplePart.One) -> some View {
    Button { native.press(one.id) } label: {
      VStack(alignment: .leading, spacing: 1) {
        Text(one.label).font(.body.weight(.medium)).foregroundStyle(Ink.main)
        if let detail = one.detail { Text(detail).font(.footnote).foregroundStyle(Ink.soft).lineLimit(1) }
      }
      .frame(maxWidth: .infinity, minHeight: 50, alignment: .leading)
      .contentShape(Rectangle())
    }
    .buttonStyle(.plain)
    .overlay(alignment: .top) { Rectangle().fill(Ink.line).frame(height: 0.5) }
  }
}

/// One after another, and on to the next line when there’s no more room. The last takes what’s left of its line.
private struct Flow: Layout {
  let gap: CGFloat

  private func places(_ views: Subviews, _ room: CGFloat) -> ([CGRect], CGFloat) {
    var out: [CGRect] = [], x: CGFloat = 0, y: CGFloat = 0, tall: CGFloat = 0
    for (n, view) in views.enumerated() {
      var size = view.sizeThatFits(.unspecified)
      let isLast = n == views.count - 1
      if isLast { size.width = min(130, room) }
      size.width = min(size.width, room)
      if x > 0, x + size.width > room {
        x = 0
        y += tall
        tall = 0
      }
      if isLast { size.width = room - x }
      out.append(CGRect(origin: CGPoint(x: x, y: y), size: size))
      x += size.width + gap
      tall = max(tall, size.height)
    }
    // (each in the middle of its line)
    return (out.map { $0.offsetBy(dx: 0, dy: $0.minY == y ? (tall - $0.height) / 2 : 0) }, y + tall)
  }
  func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
    let room = proposal.width.flatMap { $0.isFinite ? $0 : nil } ?? 260
    return CGSize(width: room, height: places(subviews, room).1)
  }
  func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
    for (view, at) in zip(subviews, places(subviews, bounds.width).0) {
      view.place(at: CGPoint(x: bounds.minX + at.minX, y: bounds.minY + at.minY), proposal: .init(width: at.width, height: at.height))
    }
  }
}
