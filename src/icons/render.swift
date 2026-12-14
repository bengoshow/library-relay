import AppKit

// Keep both icons local and reproducible with just the macOS build tools.
let resources = URL(fileURLWithPath: CommandLine.arguments[1], isDirectory: true)
let iconset = URL(fileURLWithPath: "build/Relay.iconset", isDirectory: true)
try FileManager.default.createDirectory(at: iconset, withIntermediateDirectories: true)

func render(_ source: String, pixels: Int, to url: URL) throws {
  guard let image = NSImage(contentsOfFile: "src/icons/\(source).svg"),
    let bitmap = NSBitmapImageRep(
      bitmapDataPlanes: nil, pixelsWide: pixels, pixelsHigh: pixels, bitsPerSample: 8,
      samplesPerPixel: 4, hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB,
      bytesPerRow: 0, bitsPerPixel: 0),
    let context = NSGraphicsContext(bitmapImageRep: bitmap)
  else { throw CocoaError(.fileReadCorruptFile) }
  NSGraphicsContext.saveGraphicsState()
  NSGraphicsContext.current = context
  context.imageInterpolation = .high
  image.draw(in: NSRect(origin: .zero, size: bitmap.size))
  NSGraphicsContext.restoreGraphicsState()
  guard let png = bitmap.representation(using: .png, properties: [:]) else {
    throw CocoaError(.fileWriteUnknown)
  }
  try png.write(to: url, options: .atomic)
}

for scale in 1...2 {
  let suffix = scale == 1 ? "" : "@2x"
  for size in [16, 32, 128, 256, 512] {
    try render("Dock", pixels: size * scale,
      to: iconset.appendingPathComponent("icon_\(size)x\(size)\(suffix).png"))
  }
  try render("MenuBar", pixels: 18 * scale,
    to: resources.appendingPathComponent("RelayMenuTemplate\(suffix).png"))
}
