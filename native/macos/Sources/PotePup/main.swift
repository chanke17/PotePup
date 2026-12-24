import Foundation
import AppKit

let launchOptions = LaunchOptions.parse()
let app = NSApplication.shared
let delegate = AppDelegate(options: launchOptions)
app.delegate = delegate
app.run()
