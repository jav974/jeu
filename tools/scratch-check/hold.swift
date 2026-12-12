import Foundation
import CoreGraphics
// usage: hold <keycode> <seconds>   (123 ←, 124 →, 125 ↓, 126 ↑)
let code = CGKeyCode(Int(CommandLine.arguments[1])!)
let secs = Double(CommandLine.arguments[2])!
let src = CGEventSource(stateID: .hidSystemState)
CGEvent(keyboardEventSource: src, virtualKey: code, keyDown: true)?.post(tap: .cghidEventTap)
Thread.sleep(forTimeInterval: secs)
CGEvent(keyboardEventSource: src, virtualKey: code, keyDown: false)?.post(tap: .cghidEventTap)
