import AppKit
import SwiftUI

final class RelayAboutWindow: NSWindow {
  private let roll = CreditsScrollView()
  private let playback = NSButton()
  private var timer: Timer?

  init() {
    super.init(
      contentRect: NSRect(x: 0, y: 0, width: 360, height: 420),
      styleMask: [.titled, .closable, .fullSizeContentView], backing: .buffered, defer: false)
    title = "About Relay"
    titleVisibility = .hidden
    titlebarAppearsTransparent = true
    appearance = NSAppearance(named: .darkAqua)
    backgroundColor = NSColor(srgbRed: 20 / 255, green: 42 / 255, blue: 35 / 255, alpha: 1)
    isMovableByWindowBackground = true
    isReleasedWhenClosed = false

    let credits = NSHostingView(rootView: RelayCredits { [weak self] in self?.showFelixFavoriteBook() })
    let document = FlippedView(frame: NSRect(origin: .zero, size: credits.fittingSize))
    credits.frame = document.bounds
    document.addSubview(credits)
    roll.documentView = document
    roll.drawsBackground = false
    roll.hasVerticalScroller = true
    roll.autohidesScrollers = true
    roll.scrollerStyle = .overlay
    roll.scrollerKnobStyle = .light
    roll.onManualScroll = { [weak self] in self?.setPlaying(false) }

    playback.target = self
    playback.action = #selector(togglePlayback)
    playback.bezelStyle = .circular
    playback.imagePosition = .imageOnly
    playback.keyEquivalent = " "
    playback.keyEquivalentModifierMask = []
    updatePlaybackButton()

    guard let container = contentView else { return }
    roll.translatesAutoresizingMaskIntoConstraints = false
    playback.translatesAutoresizingMaskIntoConstraints = false
    container.addSubview(roll)
    container.addSubview(playback)
    NSLayoutConstraint.activate([
      roll.topAnchor.constraint(equalTo: container.topAnchor),
      roll.bottomAnchor.constraint(equalTo: container.bottomAnchor),
      roll.leadingAnchor.constraint(equalTo: container.leadingAnchor),
      roll.trailingAnchor.constraint(equalTo: container.trailingAnchor),
      playback.trailingAnchor.constraint(equalTo: container.trailingAnchor, constant: -16),
      playback.bottomAnchor.constraint(equalTo: container.bottomAnchor, constant: -15),
      playback.widthAnchor.constraint(equalToConstant: 28),
      playback.heightAnchor.constraint(equalToConstant: 28),
    ])
  }

  func show() {
    if !isVisible {
      center()
      scroll(to: 0)
      setPlaying(!NSWorkspace.shared.accessibilityDisplayShouldReduceMotion)
    }
    NSApp.activate(ignoringOtherApps: true)
    makeKeyAndOrderFront(nil)
  }

  override func close() {
    setPlaying(false)
    super.close()
  }

  override func cancelOperation(_ sender: Any?) { close() }

  @objc private func togglePlayback() {
    if timer == nil, roll.contentView.bounds.minY >= endOffset - 1 { scroll(to: 0) }
    setPlaying(timer == nil)
  }

  private var endOffset: CGFloat {
    max((roll.documentView?.frame.height ?? 0) - roll.contentView.bounds.height, 0)
  }

  private func setPlaying(_ playing: Bool) {
    timer?.invalidate()
    timer = nil
    if playing {
      let timer = Timer(timeInterval: 1.0 / 60, repeats: true) { [weak self] _ in
        MainActor.assumeIsolated { self?.advanceRoll() }
      }
      RunLoop.main.add(timer, forMode: .common)
      self.timer = timer
    }
    updatePlaybackButton()
  }

  private func advanceRoll() {
    let next = min(roll.contentView.bounds.minY + 0.65, endOffset)
    scroll(to: next)
    if next >= endOffset { setPlaying(false) }
  }

  private func scroll(to offset: CGFloat) {
    roll.contentView.scroll(to: NSPoint(x: 0, y: offset))
    roll.reflectScrolledClipView(roll.contentView)
  }

  private func updatePlaybackButton() {
    let playing = timer != nil
    let label = playing ? "Pause credits" : "Play credits"
    playback.image = NSImage(
      systemSymbolName: playing ? "pause.fill" : "play.fill", accessibilityDescription: label)
    playback.setAccessibilityLabel(label)
    playback.toolTip = "\(label) (Space)"
  }

  private func showFelixFavoriteBook() {
    guard attachedSheet == nil else { return }
    setPlaying(false)
    let favoriteBook = NSAlert()
    favoriteBook.icon = NSApp.applicationIconImage
    favoriteBook.messageText = "Felix’s favorite book"
    favoriteBook.informativeText = "The Mouse and the Motorcycle\nBeverly Cleary"
    favoriteBook.addButton(withTitle: "Back to the shelves")
    favoriteBook.beginSheetModal(for: self)
  }
}

private struct RelayCredits: View {
  let showFelixFavoriteBook: () -> Void

  var body: some View {
    let version = Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? ""
    let build = Bundle.main.object(forInfoDictionaryKey: "CFBundleVersion") as? String ?? ""

    VStack(spacing: 68) {
      VStack(spacing: 8) {
        Button(action: showFelixFavoriteBook) {
          Image(nsImage: NSApp.applicationIconImage)
            .resizable()
            .aspectRatio(contentMode: .fit)
            .frame(width: 100, height: 100)
        }
        .buttonStyle(.plain)
        .accessibilityLabel("Felix, bookshop cat")
        .keyboardShortcut("f", modifiers: [.command, .shift])
        Text("Felix, bookshop cat")
          .font(.system(size: 13).italic())
          .foregroundStyle(.secondary)
        Text("Relay")
          .font(.system(size: 36, design: .serif))
          .padding(.top, 12)
        Text("Version \(version) (build \(build))")
          .font(.caption)
          .foregroundStyle(.secondary)
      }

      VStack(spacing: 8) {
        Text("MADE WITH LOVE AND ROBOTS")
          .font(.caption.weight(.semibold))
          .tracking(1.5)
          .foregroundStyle(Color(red: 0.96, green: 0.74, blue: 0.39))
        Text("Ben Goshow")
          .font(.system(size: 27, design: .serif))
      }
    }
    .multilineTextAlignment(.center)
    .padding(.top, 92)
    .padding(.bottom, 174)
    .frame(width: 360)
    .environment(\.colorScheme, .dark)
  }
}

private final class FlippedView: NSView {
  override var isFlipped: Bool { true }
}

private final class CreditsScrollView: NSScrollView {
  var onManualScroll: (() -> Void)?

  override func scrollWheel(with event: NSEvent) {
    onManualScroll?()
    super.scrollWheel(with: event)
  }
}
