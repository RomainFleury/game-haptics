#include "log.h"

#include <stdarg.h>
#include <stdio.h>
#include <string.h>
#include <windows.h>

#if defined(_MSC_VER) && !defined(snprintf)
#define snprintf _snprintf
#define vsnprintf _vsnprintf
#endif

static CRITICAL_SECTION g_lock;
static HANDLE g_file = INVALID_HANDLE_VALUE;
static bool g_ready = false;

static void GetLogPath(char* out, size_t out_size) {
    char module_path[MAX_PATH] = {};
    HMODULE self = nullptr;
    GetModuleHandleExA(
        GET_MODULE_HANDLE_EX_FLAG_FROM_ADDRESS | GET_MODULE_HANDLE_EX_FLAG_UNCHANGED_REFCOUNT,
        reinterpret_cast<LPCSTR>(&LogInit),
        &self);
    GetModuleFileNameA(self, module_path, MAX_PATH);

    char* slash = strrchr(module_path, '\\');
    if (slash) {
        *(slash + 1) = '\0';
    }
    snprintf(out, out_size, "%stsc_coj2_hooks.log", module_path);
}

void LogInit(void) {
    InitializeCriticalSection(&g_lock);

    char path[MAX_PATH] = {};
    GetLogPath(path, sizeof(path));
    g_file = CreateFileA(
        path,
        GENERIC_WRITE,
        FILE_SHARE_READ | FILE_SHARE_WRITE,
        nullptr,
        CREATE_ALWAYS,
        FILE_ATTRIBUTE_NORMAL,
        nullptr);
    g_ready = (g_file != INVALID_HANDLE_VALUE);

    SYSTEMTIME st = {};
    GetLocalTime(&st);
    Logf(
        "=== CoJ2 haptic probe started %04d-%02d-%02d %02d:%02d:%02d ===",
        st.wYear,
        st.wMonth,
        st.wDay,
        st.wHour,
        st.wMinute,
        st.wSecond);
    Logf("Log file: %s", path);
    Logf("Play SP or MP, shoot, reload, take damage. Close the game, then send this log.");
}

void LogClose(void) {
    Logf("=== CoJ2 haptic probe stopped ===");
    if (g_file != INVALID_HANDLE_VALUE) {
        CloseHandle(g_file);
        g_file = INVALID_HANDLE_VALUE;
    }
    if (g_ready) {
        DeleteCriticalSection(&g_lock);
        g_ready = false;
    }
}

void Logf(const char* fmt, ...) {
    if (!g_ready || g_file == INVALID_HANDLE_VALUE) {
        return;
    }

    char line[1024];
    SYSTEMTIME st = {};
    GetLocalTime(&st);
    int prefix = snprintf(
        line,
        sizeof(line),
        "%02d:%02d:%02d.%03d | ",
        st.wHour,
        st.wMinute,
        st.wSecond,
        st.wMilliseconds);

    va_list args;
    va_start(args, fmt);
    int body = vsnprintf(line + prefix, sizeof(line) - prefix - 2, fmt, args);
    va_end(args);
    if (body < 0) {
        body = 0;
    }

    size_t len = static_cast<size_t>(prefix + body);
    if (len + 2 >= sizeof(line)) {
        len = sizeof(line) - 3;
    }
    line[len++] = '\r';
    line[len++] = '\n';

    EnterCriticalSection(&g_lock);
    DWORD written = 0;
    WriteFile(g_file, line, static_cast<DWORD>(len), &written, nullptr);
    FlushFileBuffers(g_file);
    LeaveCriticalSection(&g_lock);
}
