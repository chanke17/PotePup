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
        .library(
            name: "PotePupUI",
            targets: ["PotePupUI"]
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
        .target(
            name: "PotePupUI",
            dependencies: ["PotePupCore"],
            path: "Sources/PotePupUI",
            linkerSettings: [
                .linkedFramework("AppKit")
            ]
        ),
        .executableTarget(
            name: "PotePup",
            dependencies: ["PotePupCore", "PotePupUI"],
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
            dependencies: ["PotePupCore", "PotePupUI"],
            path: "Tests/PotePupCoreTests"
        )
    ]
)
