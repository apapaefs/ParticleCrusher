import XCTest

final class ParticleCrusherTests: XCTestCase {
    @MainActor
    func testBundledCampaignAndSettings() {
        continueAfterFailure = false
        let app = XCUIApplication()
        app.launch()
        XCTAssertTrue(app.webViews.firstMatch.waitForExistence(timeout: 30))

        // WebKit can expose a toggle as a button or a switch. Match its HTML
        // identifier or accessible name, allowing the selected graphics checkmark.
        func control(_ id: String, _ label: String) -> XCUIElement {
            let predicate = NSPredicate(format: "identifier == %@ OR label BEGINSWITH[c] %@", id, label)
            let element = app.descendants(matching: .any).matching(predicate).firstMatch
            XCTAssertTrue(element.waitForExistence(timeout: 10), "Missing control: \(label)")
            return element
        }

        func capture(_ name: String) {
            let attachment = XCTAttachment(screenshot: XCUIScreen.main.screenshot())
            attachment.name = name
            attachment.lifetime = .keepAlways
            add(attachment)
        }

        func selected(_ element: XCUIElement) -> Bool {
            element.isSelected || element.label.contains("✓") || (element.value as? String) == "1"
        }

        // The level counter is populated by the campaign after loading an event.
        let level = app.descendants(matching: .any)
            .matching(NSPredicate(format: "label BEGINSWITH[c] 'LEVEL ' OR label BEGINSWITH[c] 'FCC ' OR label BEGINSWITH[c] 'MIX ·'"))
            .firstMatch
        XCTAssertTrue(level.waitForExistence(timeout: 30), "The bundled campaign failed to start")
        let originalLevel = level.label
        capture("Campaign")
        control("openSettings", "Settings").tap()
        let startedInPixel = selected(control("pixelMode", "Pixel art"))
        let smooth = control("smoothMode", "Smooth")
        smooth.tap()
        XCTAssertTrue(selected(smooth), "Smooth graphics did not become active")
        capture("Smooth graphics")
        control("resetGame", "Reset game").tap()
        let cancel = control("cancelReset", "Cancel")
        capture("Reset confirmation")
        cancel.tap()
        _ = control("resetGame", "Reset game")
        control("closeSettings", "Close settings").tap()
        XCTAssertTrue(level.waitForExistence(timeout: 10))
        XCTAssertEqual(level.label, originalLevel)
        capture("Campaign after cancelling reset")

        let device = XCUIDevice.shared
        let originalOrientation = device.orientation == .unknown ? .portrait : device.orientation
        defer { device.orientation = originalOrientation }
        device.orientation = .landscapeLeft
        control("inspect", "Inspect particles").tap()
        control("plus", "Zoom in").tap()
        let zoomOut = control("minus", "Zoom out")
        XCTAssertTrue(zoomOut.isEnabled)
        capture("Inspect in landscape")
        zoomOut.tap()
        control("dismiss", "Exit inspection").tap()
        if startedInPixel {
            device.orientation = originalOrientation
            control("openSettings", "Settings").tap()
            control("pixelMode", "Pixel art").tap()
            control("closeSettings", "Close settings").tap()
        }
    }
}
