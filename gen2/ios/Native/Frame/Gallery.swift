import Foundation

/// `-IFGallery <name>`: one made-up page, drawn as it would be, with no web page and nobody signed in. A Debug build only.
enum Gallery {
  #if DEBUG
    @MainActor static let paper: Paper? = {
      // (iOS puts what an app’s started with among its settings)
      guard let name = UserDefaults.standard.string(forKey: "IFGallery"), !name.isEmpty else { return nil }
      guard let file = Bundle.main.url(forResource: "paper-\(name)", withExtension: "json"), let data = try? Data(contentsOf: file) else {
        fatalError("There’s no paper-\(name).json")
      }
      do {
        return try JSONDecoder().decode(Paper.self, from: data)
      } catch { fatalError("paper-\(name).json isn’t a Paper: \(error)") }
    }()
  #else
    @MainActor static let paper: Paper? = nil
  #endif
}
