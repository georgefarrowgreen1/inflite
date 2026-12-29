import SwiftUI
struct ValleyView: View {
  init(scene: Scene, hour: Double? = nil, day: Int? = nil, height: CGFloat? = nil) {}
  var body: some View { LinearGradient(colors: [.blue, .indigo], startPoint: .top, endPoint: .bottom) }
}
@MainActor final class ValleyPlace: ObservableObject {
  static let shared = ValleyPlace()
  @Published var top: CGPoint?
  @Published var you: CGPoint?
}
