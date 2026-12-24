cmake_minimum_required(VERSION 3.20)
project(PotePupWindows LANGUAGES CXX)

set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_CXX_EXTENSIONS OFF)

option(POTEPUP_BUILD_TESTS "Build cross-platform pure C++ unit tests" ON)
option(POTEPUP_TESTS_ONLY "Build only pure C++17 unit tests without native GUI libraries" OFF)

# Pure C++17 unit test target (compiles & runs on Windows, macOS, and Linux)
if(POTEPUP_BUILD_TESTS)
    add_executable(potepup_win_core_tests
        tests/core_logic_test.cpp
        src/config.cpp
        src/bridge.cpp
    )
    target_include_directories(potepup_win_core_tests PRIVATE src)
    target_compile_definitions(potepup_win_core_tests PRIVATE POTEPUP_PURE_LOGIC_TEST=1)
    if(MSVC)
        target_compile_options(potepup_win_core_tests PRIVATE /W4 /utf-8 /EHsc)
    else()
        target_compile_options(potepup_win_core_tests PRIVATE -Wall -Wextra -Wpedantic)
    endif()
    enable_testing()
    add_test(NAME potepup_win_core_tests COMMAND potepup_win_core_tests)
endif()

# Native Windows GUI host executable (Win32 + WebView2 + Raw Input + WASAPI)
if(WIN32 AND NOT POTEPUP_TESTS_ONLY)
    set(WEBVIEW2_SDK_DIR "" CACHE PATH "Path to extracted Microsoft.Web.WebView2 NuGet package")

    set(_WV2_SEARCH_ROOTS)
    if(WEBVIEW2_SDK_DIR)
        list(APPEND _WV2_SEARCH_ROOTS "${WEBVIEW2_SDK_DIR}")
    endif()
    if(DEFINED ENV{WEBVIEW2_SDK_DIR})
        list(APPEND _WV2_SEARCH_ROOTS "$ENV{WEBVIEW2_SDK_DIR}")
    endif()
    list(APPEND _WV2_SEARCH_ROOTS
        "${CMAKE_CURRENT_SOURCE_DIR}/third_party/webview2"
        "${CMAKE_CURRENT_BINARY_DIR}/webview2"
    )

    find_path(WEBVIEW2_INCLUDE_DIR
        NAMES WebView2.h
        HINTS ${_WV2_SEARCH_ROOTS}
        PATH_SUFFIXES build/native/include include
    )

    if(CMAKE_SIZEOF_VOID_P EQUAL 8)
        set(_WV2_ARCH "x64")
    else()
        set(_WV2_ARCH "x86")
    endif()

    find_library(WEBVIEW2_LOADER_LIB
        NAMES WebView2LoaderStatic WebView2Loader.dll
        HINTS ${_WV2_SEARCH_ROOTS}
        PATH_SUFFIXES
            "build/native/${_WV2_ARCH}"
            "lib/${_WV2_ARCH}"
            lib
    )

    if(NOT WEBVIEW2_INCLUDE_DIR OR NOT WEBVIEW2_LOADER_LIB)
        message(FATAL_ERROR
            "WebView2 SDK not found!\n"
            "Run .\\build.ps1 (auto-fetches Microsoft.Web.WebView2 NuGet package) or pass:\n"
            "  -DWEBVIEW2_SDK_DIR=<path/to/Microsoft.Web.WebView2>"
        )
    endif()

    set(_POTEPUP_WIN_SOURCES
        src/main.cpp
        src/overlay_window.cpp
        src/input_monitor.cpp
        src/audio_monitor.cpp
        src/tray_menu.cpp
        src/settings_dialog.cpp
        src/config.cpp
        src/bridge.cpp
        app.manifest
    )
    if(EXISTS "${CMAKE_CURRENT_SOURCE_DIR}/resource.rc")
        list(APPEND _POTEPUP_WIN_SOURCES resource.rc)
    endif()

    add_executable(PotePup WIN32 ${_POTEPUP_WIN_SOURCES})

    target_include_directories(PotePup PRIVATE src "${WEBVIEW2_INCLUDE_DIR}")
    target_compile_definitions(PotePup PRIVATE
        UNICODE
        _UNICODE
        NOMINMAX
        WIN32_LEAN_AND_MEAN
        _WIN32_WINNT=0x0A00
        WINVER=0x0A00
    )

    if(MSVC)
        target_compile_options(PotePup PRIVATE /O2 /utf-8 /EHsc /W4 /MT)
    else()
        target_compile_options(PotePup PRIVATE -O2 -Wall -Wextra -municode)
    endif()

    target_link_libraries(PotePup PRIVATE
        "${WEBVIEW2_LOADER_LIB}"
        user32
        gdi32
        dwmapi
        shell32
        advapi32
        ole32
        shlwapi
        version
        comctl32
        comdlg32
    )
endif()
