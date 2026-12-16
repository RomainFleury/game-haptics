#include "hook.h"

#include <windows.h>

static void* AllocExec(size_t size) {
    return VirtualAlloc(nullptr, size, MEM_COMMIT | MEM_RESERVE, PAGE_EXECUTE_READWRITE);
}

static bool WriteProtect(void* addr, size_t size, DWORD* old_protect) {
    return VirtualProtect(addr, size, PAGE_EXECUTE_READWRITE, old_protect) != 0;
}

bool HookInstall(Hook* hook, void* target, void* detour, size_t stolen, bool trampoline_is_complete_stub) {
    if (!hook || !target || !detour || stolen < 5 || stolen > sizeof(hook->original)) {
        return false;
    }

    uint8_t* tramp = static_cast<uint8_t*>(AllocExec(stolen + 16));
    if (!tramp) {
        return false;
    }

    memcpy(hook->original, target, stolen);
    memcpy(tramp, target, stolen);

    if (!trampoline_is_complete_stub) {
        // jmp rel32 back to target+stolen
        tramp[stolen] = 0xE9;
        intptr_t back = reinterpret_cast<uint8_t*>(target) + stolen - (tramp + stolen + 5);
        *reinterpret_cast<int32_t*>(tramp + stolen + 1) = static_cast<int32_t>(back);
    }

    DWORD old = 0;
    if (!WriteProtect(target, stolen, &old)) {
        VirtualFree(tramp, 0, MEM_RELEASE);
        return false;
    }

    uint8_t* t = static_cast<uint8_t*>(target);
    t[0] = 0xE9;
    intptr_t rel = reinterpret_cast<uint8_t*>(detour) - (t + 5);
    *reinterpret_cast<int32_t*>(t + 1) = static_cast<int32_t>(rel);
    for (size_t i = 5; i < stolen; ++i) {
        t[i] = 0xCC;
    }

    FlushInstructionCache(GetCurrentProcess(), target, stolen);
    VirtualProtect(target, stolen, old, &old);

    hook->target = target;
    hook->detour = detour;
    hook->trampoline = tramp;
    hook->stolen = stolen;
    hook->installed = true;
    return true;
}

void HookRemove(Hook* hook) {
    if (!hook || !hook->installed || !hook->target) {
        return;
    }

    DWORD old = 0;
    if (WriteProtect(hook->target, hook->stolen, &old)) {
        memcpy(hook->target, hook->original, hook->stolen);
        FlushInstructionCache(GetCurrentProcess(), hook->target, hook->stolen);
        VirtualProtect(hook->target, hook->stolen, old, &old);
    }

    if (hook->trampoline) {
        VirtualFree(hook->trampoline, 0, MEM_RELEASE);
        hook->trampoline = nullptr;
    }
    hook->installed = false;
}
