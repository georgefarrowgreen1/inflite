// What iOS opens when someone chooses InFlite in a share sheet. It shows ShareSheet, and says when it's done.
import SwiftUI
import UIKit

final class ShareController: UIViewController {
  private var model: ShareModel?

  override func viewDidLoad() {
    super.viewDidLoad()
    let items = (extensionContext?.inputItems as? [NSExtensionItem]) ?? []
    let model = ShareModel { [weak self] in self?.extensionContext?.completeRequest(returningItems: nil, completionHandler: nil) }
    self.model = model

    let sheet = UIHostingController(rootView: ShareSheet(model: model))
    // (white words over a sky, and a dark keyboard, whichever the phone’s set to)
    overrideUserInterfaceStyle = .dark
    addChild(sheet)
    sheet.view.translatesAutoresizingMaskIntoConstraints = false
    view.addSubview(sheet.view)
    NSLayoutConstraint.activate([
      sheet.view.topAnchor.constraint(equalTo: view.topAnchor),
      sheet.view.bottomAnchor.constraint(equalTo: view.bottomAnchor),
      sheet.view.leadingAnchor.constraint(equalTo: view.leadingAnchor),
      sheet.view.trailingAnchor.constraint(equalTo: view.trailingAnchor),
    ])
    sheet.didMove(toParent: self)

    Task { await model.read(items) }
  }

  /// Swiped away, perhaps: what wasn't saved isn't kept.
  override func viewDidDisappear(_ animated: Bool) {
    super.viewDidDisappear(animated)
    model?.left()
  }
}
