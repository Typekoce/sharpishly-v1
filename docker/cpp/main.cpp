#include <chrono>
#include <csignal>
#include <iostream>
#include <thread>

namespace {
volatile sig_atomic_t running = 1;
void handle_signal(int) { running = 0; }
}

int main() {
    std::signal(SIGTERM, handle_signal);
    std::signal(SIGINT, handle_signal);
    std::cout << "cpp-app started\n";
    while (running) {
        std::this_thread::sleep_for(std::chrono::seconds(5));
    }
    std::cout << "cpp-app stopping\n";
    return 0;
}
