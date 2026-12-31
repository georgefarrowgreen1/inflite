import SwiftUI

/// How a ride felt, as a bead on the scale, pressed once when it’s let go.
struct FitsFelt: View {
  let part: FitsRide.Felt
  @Environment(Native.self) private var native
  init(_ part: FitsRide.Felt) { self.part = part }

  var body: some View {
    let items = part.items.map { ChoosePart.Item(id: $0.id, label: $0.label) }
    VStack(alignment: .leading, spacing: 9) {
      Text(part.title).font(.headline).foregroundStyle(Ink.main).padding(.horizontal, FitsRoom.side)
      ChoiceRows(label: part.title, items: items, on: part.on) { native.press(part.id, value: $0) }.disabled(part.off != nil)
      if let off = part.off { Text(off).font(.subheadline).foregroundStyle(Ink.soft).padding(.horizontal, FitsRoom.side) }
    }
  }
}
