// swift-tools-version: 5.9
import PackageDescription

let package = Package(
    name: "PotePup",
    platforms: [
        .macOS(.v12)
    ],
    products: [
        .library(
            name: "PotePupCore",
            targets: ["PotePupCore"]
        ),
        .executable(
            name: "PotePup",
            targets: ["PotePup"]
        )
    ],
    targets: [
        .target(
            name: "PotePupCore",
            path: "Sources/PotePupCore"
        ),
        .executableTarget(
            name: "PotePup",
            dependencies: ["PotePupCore"],
            path: "Sources/PotePup",
            linkerSettings: [
                .linkedFramework("AppKit"),
                .linkedFramework("WebKit"),
                .linkedFramework("CoreGraphics"),
                .linkedFramework("ApplicationServices"),
                .linkedFramework("IOKit"),
                .linkedFramework("CoreAudio"),
                .linkedFramework("ServiceManagement")
            ]
        ),
        .testTarget(
            name: "PotePupCoreTests",
            dependencies: ["PotePupCore"],
            path: "Tests/PotePupCoreTests"
        )
    ]
)
