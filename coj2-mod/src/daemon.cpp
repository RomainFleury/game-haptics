#include "daemon.h"
#include "log.h"

#include <stdio.h>
#include <string.h>
#include <winsock2.h>
#include <ws2tcpip.h>

#pragma comment(lib, "ws2_32.lib")

static SOCKET g_sock = INVALID_SOCKET;
static CRITICAL_SECTION g_lock;
static bool g_ready = false;
static DWORD g_last_connect_attempt = 0;

static bool ConnectLocked() {
    if (g_sock != INVALID_SOCKET) {
        return true;
    }

    DWORD now = GetTickCount();
    if (now - g_last_connect_attempt < 2000) {
        return false;
    }
    g_last_connect_attempt = now;

    SOCKET s = socket(AF_INET, SOCK_STREAM, IPPROTO_TCP);
    if (s == INVALID_SOCKET) {
        return false;
    }

    sockaddr_in addr = {};
    addr.sin_family = AF_INET;
    addr.sin_port = htons(5050);
    inet_pton(AF_INET, "127.0.0.1", &addr.sin_addr);

    u_long nonblock = 1;
    ioctlsocket(s, FIONBIO, &nonblock);
    int rc = connect(s, reinterpret_cast<sockaddr*>(&addr), sizeof(addr));
    if (rc == SOCKET_ERROR) {
        int err = WSAGetLastError();
        if (err != WSAEWOULDBLOCK && err != WSAEINPROGRESS) {
            closesocket(s);
            return false;
        }
        fd_set wset;
        FD_ZERO(&wset);
        FD_SET(s, &wset);
        timeval tv = {};
        tv.tv_sec = 0;
        tv.tv_usec = 200000;
        rc = select(0, nullptr, &wset, nullptr, &tv);
        if (rc <= 0) {
            closesocket(s);
            return false;
        }
    }

    nonblock = 0;
    ioctlsocket(s, FIONBIO, &nonblock);
    g_sock = s;
    Logf("Daemon connected 127.0.0.1:5050");
    return true;
}

void DaemonInit(void) {
    WSADATA wsa = {};
    WSAStartup(MAKEWORD(2, 2), &wsa);
    InitializeCriticalSection(&g_lock);
    g_ready = true;
}

void DaemonClose(void) {
    if (!g_ready) {
        return;
    }
    EnterCriticalSection(&g_lock);
    if (g_sock != INVALID_SOCKET) {
        closesocket(g_sock);
        g_sock = INVALID_SOCKET;
    }
    LeaveCriticalSection(&g_lock);
    DeleteCriticalSection(&g_lock);
    WSACleanup();
    g_ready = false;
}

void DaemonSendEvent(const char* event_name) {
    if (!g_ready || !event_name || !event_name[0]) {
        return;
    }

    char json[192];
    snprintf(
        json,
        sizeof(json),
        "{\"cmd\":\"coj2_event\",\"event\":\"%s\"}\n",
        event_name);

    EnterCriticalSection(&g_lock);
    if (!ConnectLocked()) {
        LeaveCriticalSection(&g_lock);
        return;
    }

    int len = static_cast<int>(strlen(json));
    int sent = send(g_sock, json, len, 0);
    if (sent != len) {
        Logf("Daemon send failed — reconnecting next event");
        closesocket(g_sock);
        g_sock = INVALID_SOCKET;
    }
    LeaveCriticalSection(&g_lock);
}
