import QuartzCore
import UIKit

/// How much work the app’s own pages are for this iPhone, on made-up pages (`-IFGallery all -IFStrain 1`): six are opened, pictures and other
/// pages’ news come while they’re kept, and then it goes about between them. Send/look.sh writes down what it says. A Debug build only.
enum Strain {
  #if DEBUG
    @MainActor private(set) static var rows = 0
    @MainActor static func row() { rows += 1 }
    static let isOn = UserDefaults.standard.bool(forKey: "IFStrain")

    @MainActor static func run() async {
      let native = Native.shared, watch = Frames()
      try? FileManager.default.removeItem(at: URL.documentsDirectory.appending(path: "strain.txt"))
      write("STRAIN began")
      await wait(4)
      for path in ["/library", "/people", "/fitness", "/mail", "/"] { native.at(path); await wait(1.5) }
      await wait(3)
      // What comes while they’re looking at Today, none of it on Today
      let picture = made()
      var other = native.papers["/settings"]
      var (busy, drawn) = (now(), rows)
      watch.begin()
      for n in 0..<60 {
        native.take(picture: picture, "strain:\(n)")
        if n % 2 == 0, var its = other {
          its.title = "Settings \(n)"
          other = its
          native.take(its)
        }
        await wait(0.03)
      }
      await wait(0.5)
      say("news", busy: now() - busy, rows: rows - drawn, frames: watch.end())
      // Going from one to another
      (busy, drawn) = (now(), rows)
      watch.begin()
      for path in ["/library", "/people", "/fitness", "/mail", "/", "/library", "/people", "/"] { native.at(path); await wait(1) }
      say("going", busy: now() - busy, rows: rows - drawn, frames: watch.end())
      // Nothing at all
      await wait(4)
      (busy, drawn) = (now(), rows)
      watch.begin()
      await wait(5)
      say("rest", busy: now() - busy, rows: rows - drawn, frames: watch.end())
      write("STRAIN done")
    }

    /// How long this thread, the one that moves the screen, has been at work.
    private static func now() -> Double { Double(clock_gettime_nsec_np(CLOCK_THREAD_CPUTIME_ID)) / 1e6 }
    private static func wait(_ seconds: Double) async { try? await Task.sleep(nanoseconds: UInt64(seconds * 1e9)) }
    private static func say(_ what: String, busy: Double, rows: Int, frames: (late: Int, longest: Double)) {
      write("STRAIN \(what): busy \(Int(busy)) ms, \(rows) rows drawn, \(frames.late) late, longest \(Int(frames.longest)) ms")
    }
    /// (into a file of its own: what an app prints doesn’t always get as far as whoever opened it)
    private static func write(_ line: String) {
      let file = URL.documentsDirectory.appending(path: "strain.txt")
      let before = (try? String(contentsOf: file, encoding: .utf8)) ?? ""
      try? (before + line + "\n").write(to: file, atomically: true, encoding: .utf8)
    }
    @MainActor private static func made() -> Data {
      let size = CGSize(width: 480, height: 480)
      return UIGraphicsImageRenderer(size: size).jpegData(withCompressionQuality: 0.8) { at in
        for n in 0..<48 {
          UIColor(hue: CGFloat(n) / 48, saturation: 0.7, brightness: 0.8, alpha: 1).setFill()
          at.fill(CGRect(x: 0, y: CGFloat(n) * 10, width: size.width, height: 10))
        }
      }
    }

    /// The gaps between one change of the screen and the next.
    @MainActor private final class Frames: NSObject {
      private var link: CADisplayLink?
      private var last = 0.0, late = 0, longest = 0.0
      func begin() {
        (last, late, longest) = (0, 0, 0)
        let link = CADisplayLink(target: self, selector: #selector(tick))
        link.add(to: .main, forMode: .common)
        self.link = link
      }
      func end() -> (late: Int, longest: Double) {
        link?.invalidate()
        link = nil
        return (late, longest)
      }
      @objc private func tick(_ link: CADisplayLink) {
        let now = CACurrentMediaTime()
        if last > 0 {
          let gap = (now - last) * 1000
          longest = max(longest, gap)
          if gap > 34 { late += 1 }
        }
        last = now
      }
    }
  #endif
}
