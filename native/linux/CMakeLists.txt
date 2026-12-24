cmake_minimum_required(VERSION 3.13)
project(PotePupLinux LANGUAGES CXX)

set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_CXX_EXTENSIONS OFF)

option(POTEPUP_BUILD_TESTS "Build cross-platform pure C++ unit tests" ON)
option(POTEPUP_TESTS_ONLY "Build only pure C++17 unit tests without native GUI libraries" OFF)

# Pure C++17 unit test target (compiles & runs on Linux, macOS, and Windows)
if(POTEPUP_BUILD_TESTS)
    add_executable(potepup_linux_core_tests
        tests/core_logic_test.cpp
        src/config.cpp
        src/bridge.cpp
    )
    target_include_directories(potepup_linux_core_tests PRIVATE src)
    target_compile_definitions(potepup_linux_core_tests PRIVATE POTEPUP_PURE_LOGIC_TEST=1)
    target_compile_options(potepup_linux_core_tests PRIVATE -Wall -Wextra -Wpedantic)
    if(CMAKE_CXX_COMPILER_ID STREQUAL "GNU" AND CMAKE_CXX_COMPILER_VERSION VERSION_LESS 9.0)
        target_link_libraries(potepup_linux_core_tests PRIVATE stdc++fs)
    endif()
    enable_testing()
    add_test(NAME potepup_linux_core_tests COMMAND potepup_linux_core_tests)
endif()

# Native Linux / UnionTech UOS / Kylin OS GUI host executable
# WebKit2GTK (4.1 / 4.0) & AppIndicator3 (Ayatana / Legacy) & XRecord (libXtst)
# are loaded dynamically via dlopen at runtime so a single binary built on
# Debian Buster (glibc 2.28) runs cleanly on UOS 20, Kylin V10, Deepin,
# Debian 10-13, and Ubuntu 20.04-24.04+.
if(UNIX AND NOT APPLE AND NOT POTEPUP_TESTS_ONLY)
    find_package(PkgConfig REQUIRED)
    find_package(Threads REQUIRED)

    pkg_check_modules(GTK3 REQUIRED IMPORTED_TARGET gtk+-3.0)
    pkg_check_modules(CAIRO REQUIRED IMPORTED_TARGET cairo)
    pkg_check_modules(X11 REQUIRED IMPORTED_TARGET x11)
    pkg_check_modules(XTST IMPORTED_TARGET xtst)

    add_executable(potepup
        src/main.cpp
        src/overlay_window.cpp
        src/input_monitor.cpp
        src/audio_monitor.cpp
        src/tray_menu.cpp
        src/settings_dialog.cpp
        src/webkit_loader.cpp
        src/config.cpp
        src/bridge.cpp
    )

    target_include_directories(potepup PRIVATE src)
    target_compile_options(potepup PRIVATE -O2 -Wall -Wextra)
    target_link_libraries(potepup PRIVATE
        PkgConfig::GTK3
        PkgConfig::CAIRO
        PkgConfig::X11
        Threads::Threads
        ${CMAKE_DL_LIBS}
    )

    if(CMAKE_CXX_COMPILER_ID STREQUAL "GNU" AND CMAKE_CXX_COMPILER_VERSION VERSION_LESS 9.0)
        target_link_libraries(potepup PRIVATE stdc++fs)
    endif()

    if(XTST_FOUND)
        target_compile_definitions(potepup PRIVATE POTEPUP_HAVE_XRECORD=1)
        target_include_directories(potepup PRIVATE ${XTST_INCLUDE_DIRS})
        message(STATUS "PotePup Linux: XRecord runtime dlopen (libXtst.so.6) enabled")
    else()
        message(STATUS "PotePup Linux: libxtst headers not found; using XQueryKeymap/XQueryPointer fallback")
    endif()

    message(STATUS "PotePup Linux: WebKit2GTK runtime dlopen (4.1 -> 4.0 fallback) enabled")
    message(STATUS "PotePup Linux: AppIndicator3 runtime dlopen (Ayatana -> Legacy -> GtkStatusIcon) enabled")
endif()
