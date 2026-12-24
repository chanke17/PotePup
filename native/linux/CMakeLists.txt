cmake_minimum_required(VERSION 3.16)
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
    enable_testing()
    add_test(NAME potepup_linux_core_tests COMMAND potepup_linux_core_tests)
endif()

# Native Linux GUI host executable (GTK3 + WebKit2GTK 4.1/4.0 + X11/XRecord + AppIndicator3)
if(UNIX AND NOT APPLE AND NOT POTEPUP_TESTS_ONLY)
    find_package(PkgConfig REQUIRED)
    find_package(Threads REQUIRED)

    pkg_check_modules(GTK3 REQUIRED IMPORTED_TARGET gtk+-3.0)
    pkg_check_modules(CAIRO REQUIRED IMPORTED_TARGET cairo)
    pkg_check_modules(X11 REQUIRED IMPORTED_TARGET x11)

    # Prefer webkit2gtk-4.1 (Ubuntu 22.04/24.04, Debian 12+, Fedora); fallback to 4.0 (Debian 10/11, UOS, Kylin)
    pkg_check_modules(WEBKIT2 IMPORTED_TARGET webkit2gtk-4.1)
    if(NOT WEBKIT2_FOUND)
        pkg_check_modules(WEBKIT2 REQUIRED IMPORTED_TARGET webkit2gtk-4.0)
    endif()

    pkg_check_modules(XTST IMPORTED_TARGET xtst)
    pkg_check_modules(AYATANA_APPINDICATOR IMPORTED_TARGET ayatana-appindicator3-0.1)
    if(NOT AYATANA_APPINDICATOR_FOUND)
        pkg_check_modules(APPINDICATOR IMPORTED_TARGET appindicator3-0.1)
    endif()

    add_executable(potepup
        src/main.cpp
        src/overlay_window.cpp
        src/input_monitor.cpp
        src/audio_monitor.cpp
        src/tray_menu.cpp
        src/config.cpp
        src/bridge.cpp
    )

    target_include_directories(potepup PRIVATE src)
    target_compile_options(potepup PRIVATE -O2 -Wall -Wextra)
    target_link_libraries(potepup PRIVATE
        PkgConfig::GTK3
        PkgConfig::CAIRO
        PkgConfig::X11
        PkgConfig::WEBKIT2
        Threads::Threads
    )

    if(XTST_FOUND)
        target_compile_definitions(potepup PRIVATE POTEPUP_HAVE_XRECORD=1)
        target_link_libraries(potepup PRIVATE PkgConfig::XTST)
        message(STATUS "PotePup Linux: XRecord (libxtst) enabled")
    else()
        message(STATUS "PotePup Linux: libxtst not found; using XQueryKeymap/XQueryPointer fallback")
    endif()

    if(AYATANA_APPINDICATOR_FOUND)
        target_compile_definitions(potepup PRIVATE POTEPUP_HAVE_AYATANA_APPINDICATOR=1)
        target_link_libraries(potepup PRIVATE PkgConfig::AYATANA_APPINDICATOR)
        message(STATUS "PotePup Linux: Ayatana AppIndicator3 enabled")
    elseif(APPINDICATOR_FOUND)
        target_compile_definitions(potepup PRIVATE POTEPUP_HAVE_APPINDICATOR=1)
        target_link_libraries(potepup PRIVATE PkgConfig::APPINDICATOR)
        message(STATUS "PotePup Linux: Legacy AppIndicator3 enabled")
    else()
        message(STATUS "PotePup Linux: AppIndicator3 not found; using GtkStatusIcon fallback")
    endif()
endif()
