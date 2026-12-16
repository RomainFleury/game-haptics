#pragma once

#include <stddef.h>
#include <stdint.h>

struct Hook {
    void* target = nullptr;
    void* detour = nullptr;
    void* trampoline = nullptr;
    uint8_t original[64] = {};
    size_t stolen = 0;
    bool installed = false;
};

// Install a relative JMP at target. Copies `stolen` original bytes into an
// executable trampoline that ends with JMP back to target+stolen.
// For CoJ2 script stubs, pass the full stub length (25/28) and set
// trampoline_is_complete_stub=true so there is no jmp-back (stub ends in jmp edx).
bool HookInstall(Hook* hook, void* target, void* detour, size_t stolen, bool trampoline_is_complete_stub);
void HookRemove(Hook* hook);
