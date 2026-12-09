cmake_minimum_required(VERSION 3.22.1)
project("shield_touch_engine" LANGUAGES CXX)

add_library(
    shield_touch_engine
    SHARED
    shield_touch_engine.cpp
)

find_library(log-lib log)

target_compile_options(shield_touch_engine PRIVATE -O2 -Wall -Wextra)
target_link_libraries(shield_touch_engine ${log-lib})
