#include "daemon.h"
#include "log.h"

#include <stdio.h>
#include <string.h>
#include <windows.h>

#if defined(_MSC_VER) && _MSC_VER < 1900
#define snprintf _snprintf
#endif

bool InstallCoj2Hooks();
void RemoveCoj2Hooks();

using DirectInput8Create_t = HRESULT(WINAPI*)(
    HINSTANCE hinst,
    DWORD dwVersion,
    REFIID riidltf,
    LPVOID* ppvOut,
    LPUNKNOWN punkOuter);

static HMODULE g_real_dinput8 = nullptr;
static DirectInput8Create_t g_real_DirectInput8Create = nullptr;
static HANDLE g_worker = nullptr;
static volatile LONG g_running = 1;

static HMODULE LoadRealDinput8() {
    char path[MAX_PATH] = {};
    GetSystemDirectoryA(path, MAX_PATH);
    size_t len = strlen(path);
    snprintf(path + len, MAX_PATH - len, "\\dinput8.dll");
    return LoadLibraryA(path);
}

extern "C" __declspec(dllexport) HRESULT WINAPI DirectInput8Create(
    HINSTANCE hinst,
    DWORD dwVersion,
    REFIID riidltf,
    LPVOID* ppvOut,
    LPUNKNOWN punkOuter) {
    if (!g_real_DirectInput8Create) {
        return E_FAIL;
    }
    return g_real_DirectInput8Create(hinst, dwVersion, riidltf, ppvOut, punkOuter);
}

static DWORD WINAPI WorkerThread(LPVOID) {
    Logf("Worker waiting for CoJ2_x86.dll ...");
    for (int i = 0; i < 600 && g_running; ++i) {  // ~60s
        if (GetModuleHandleA("CoJ2_x86.dll")) {
            Logf("CoJ2_x86.dll detected — installing hooks");
            InstallCoj2Hooks();
            return 0;
        }
        Sleep(100);
    }
    Logf("ERROR: timed out waiting for CoJ2_x86.dll");
    return 1;
}

BOOL APIENTRY DllMain(HMODULE module, DWORD reason, LPVOID) {
    if (reason == DLL_PROCESS_ATTACH) {
        DisableThreadLibraryCalls(module);
        LogInit();
        DaemonInit();

        g_real_dinput8 = LoadRealDinput8();
        if (!g_real_dinput8) {
            Logf("ERROR: failed to load system dinput8.dll");
            return TRUE;
        }
        g_real_DirectInput8Create =
            reinterpret_cast<DirectInput8Create_t>(GetProcAddress(g_real_dinput8, "DirectInput8Create"));
        if (!g_real_DirectInput8Create) {
            Logf("ERROR: DirectInput8Create missing in system dinput8");
        } else {
            Logf("Proxied system dinput8.dll OK");
        }

        g_worker = CreateThread(nullptr, 0, WorkerThread, nullptr, 0, nullptr);
    } else if (reason == DLL_PROCESS_DETACH) {
        InterlockedExchange(&g_running, 0);
        if (g_worker) {
            WaitForSingleObject(g_worker, 2000);
            CloseHandle(g_worker);
            g_worker = nullptr;
        }
        RemoveCoj2Hooks();
        DaemonClose();
        if (g_real_dinput8) {
            FreeLibrary(g_real_dinput8);
            g_real_dinput8 = nullptr;
        }
        LogClose();
    }
    return TRUE;
}
