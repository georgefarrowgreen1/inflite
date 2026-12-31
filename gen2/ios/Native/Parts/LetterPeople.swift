import SwiftUI

/// Who an email’s to: each with their face, pressed to take them out, and a way to put in another. Who it might be is under it as they’re typed.
struct LetterPeople: View {
  let part: PeoplePart
  let id: String
  /// The first line has no name: it’s plain who it’s to. The rest say which they are.
  let isFirst: Bool
  let focus: FocusState<String?>.Binding
  @State private var typed = ""
  @State private var telling = Telling()
  @State private var isOpen = false
  @Environment(Native.self) private var native
  @Environment(\.isOver) private var isOver
  @Environment(\.accessibilityReduceMotion) private var still

  /// Somewhere to type, where there’s nobody yet or another’s wanted.
  private var types: Bool { !isFirst || isOpen || part.items.isEmpty || !typed.isEmpty || !part.value.isEmpty || part.error != nil }

  var body: some View {
    VStack(alignment: .leading, spacing: 6) {
      if isFirst || !part.items.isEmpty {
        LetterFlow {
          ForEach(part.items) { one in LetterChip(one: one) }
          if isFirst, !part.items.isEmpty { plus }
          if !types { ways }
        }
      }
      if types {
        HStack(spacing: 10) {
          Text(part.label).foregroundStyle(Ink.soft).accessibilityHidden(true)
          field
          ways
        }
        .overlay(alignment: .bottom) { Rectangle().fill(Ink.line).frame(height: 0.7) }
      }
      if let error = part.error { Text(error).font(.footnote.weight(.medium)).foregroundStyle(Look.bad) }
      ForEach(part.options) { one in option(one) }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
    .animation(still ? .easeOut(duration: 0.15) : Animation.small, value: part.items)
    .animation(still ? .easeOut(duration: 0.15) : Animation.small, value: types)
    .sensoryFeedback(.selection, trigger: part.items.count)
  }

  private var plus: some View {
    Button {
      isOpen = true
      // (once it’s there to be typed in)
      Task { @MainActor in focus.wrappedValue = id }
    } label: {
      Glyph("plus", size: 21).foregroundStyle(Ink.main).frame(width: 44, height: 44).background(Ink.fill, in: Circle()).contentShape(Circle())
    }
    .buttonStyle(Pressing())
    .accessibilityLabel("Add someone")
  }
  @ViewBuilder private var ways: some View {
    ForEach(part.acts ?? [], id: \.id) { act in
      Button { native.press(act) } label: {
        Group { if let glyph = act.glyph { Glyph(glyph, size: 17) } else { Text(act.label).font(.subheadline.weight(.semibold)) } }
          .foregroundStyle(Ink.soft).frame(minWidth: 44, minHeight: 44).contentShape(Rectangle())
      }
      .buttonStyle(Pressing())
      .accessibilityLabel(act.label)
    }
  }
  private var field: some View {
    TextField(part.label, text: $typed, prompt: Text(""))
      .keyboardType(.emailAddress)
      .textInputAutocapitalization(.never)
      .autocorrectionDisabled()
      .submitLabel(.next)
      .foregroundStyle(Ink.main)
      .tint(Glow.words)
      .focused(focus, equals: id)
      .frame(minHeight: 46)
      .accessibilityLabel(part.label)
      .modifier(LetterKeeps(id: id, value: part.value, typed: $typed, telling: $telling))
      .onChange(of: part.items.count) { was, now in
        // (a list of addresses put in at once is taken as it comes, and the page never had it in the field)
        guard now > was, part.value.isEmpty, typed.contains(where: { ",;".contains($0) }) else { return }
        telling.begins("")
        typed = ""
      }
      .onSubmit {
        if telling.tells(typed) { native.press(id, value: typed) }
        native.press("\(id):enter")
        focus.wrappedValue = typed.isEmpty ? nil : id
      }
      .onChange(of: focus.wrappedValue) { was, now in
        // (it stays while it’s typed in, as there’s often another)
        if now == id { isOpen = true }
        guard was == id, now != id else { return }
        if isOver == (native.over != nil) { native.press("\(id):out") }
        isOpen = false
      }
  }
  private func option(_ one: PeoplePart.One) -> some View {
    Button { native.press(one.id) } label: {
      HStack(spacing: 11) {
        FaceView(Face(id: one.label, name: one.label), size: 36)
        VStack(alignment: .leading, spacing: 1) {
          Text(one.label).font(.body.weight(.medium)).foregroundStyle(Ink.main)
          if let detail = one.detail { Text(detail).font(.footnote).foregroundStyle(Ink.soft).multilineTextAlignment(.leading) }
        }
      }
      .frame(maxWidth: .infinity, minHeight: 52, alignment: .leading)
      .contentShape(Rectangle())
    }
    .buttonStyle(Pressing(small: 0.985))
  }
}

private struct LetterChip: View {
  let one: PeoplePart.One
  @Environment(Native.self) private var native
  /// (the ends of a capsule would cut into the words once they’re on several lines)
  private let shape = RoundedRectangle(cornerRadius: 22, style: .circular)

  var body: some View {
    Button { native.press(one.id) } label: {
      HStack(spacing: 8) {
        FaceView(Face(id: one.label, name: one.label), size: 36)
        Text(one.label).font(.body.weight(.semibold)).multilineTextAlignment(.leading).foregroundStyle(one.bad == true ? AnyShapeStyle(Look.bad) : AnyShapeStyle(Ink.main))
        Image(systemName: "xmark").font(.caption2.weight(.bold)).foregroundStyle(Ink.soft)
      }
      .padding(.leading, 4)
      .padding(.trailing, 14)
      .padding(.vertical, 4)
      .frame(minHeight: 44)
      .background(Ink.fill, in: shape)
      .contentShape(shape)
    }
    .buttonStyle(Pressing())
    .transition(.scale(scale: 0.9).combined(with: .opacity))
    .accessibilityLabel("Take out \(one.label)")
  }
}
