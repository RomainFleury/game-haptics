#include "daemon.h"
#include "hook.h"
#include "log.h"

#include <windows.h>

namespace rva {
constexpr uintptr_t WeaponFireOnHit = 0x196C20;
constexpr uintptr_t ArmedPlayerOnTakeDamage = 0x479130;
// Session::sm_LocalPlayer — preferred image base 0x10000000
constexpr uintptr_t SmLocalPlayer = 0x9C5C28;
}  // namespace rva

static Hook g_on_hit;
static Hook g_on_damage;
static void* g_on_hit_tramp = nullptr;
static void* g_on_damage_tramp = nullptr;
static HMODULE g_coj2 = nullptr;
static volatile LONG g_installed = 0;

static DWORD g_last_fire_tick = 0;
static void* g_last_fire_obj = nullptr;
static DWORD g_last_hit_tick = 0;

static void* Resolve(uintptr_t offset) {
    return reinterpret_cast<uint8_t*>(g_coj2) + offset;
}

static bool Readable(const void* p, size_t bytes) {
    MEMORY_BASIC_INFORMATION mbi = {};
    if (VirtualQuery(p, &mbi, sizeof(mbi)) == 0) {
        return false;
    }
    if (mbi.State != MEM_COMMIT) {
        return false;
    }
    if (mbi.Protect & (PAGE_NOACCESS | PAGE_GUARD)) {
        return false;
    }
    const uint8_t* start = static_cast<const uint8_t*>(p);
    const uint8_t* end = start + bytes;
    const uint8_t* region_end = static_cast<const uint8_t*>(mbi.BaseAddress) + mbi.RegionSize;
    return end <= region_end;
}

static void* ReadLocalPlayer() {
    if (!g_coj2) {
        return nullptr;
    }
    void** slot = reinterpret_cast<void**>(Resolve(rva::SmLocalPlayer));
    if (!Readable(slot, sizeof(void*))) {
        return nullptr;
    }
    return *slot;
}

static bool ObjectReferencesPtr(void* obj, void* needle, int slots) {
    if (!obj || !needle) {
        return false;
    }
    if (obj == needle) {
        return true;
    }
    if (!Readable(obj, static_cast<size_t>(slots) * sizeof(void*))) {
        return false;
    }
    auto* p = reinterpret_cast<void**>(obj);
    for (int i = 0; i < slots; ++i) {
        if (p[i] == needle) {
            return true;
        }
    }
    return false;
}

// Session::sm_LocalPlayer is usually a session/net player object; weapons and
// ArmedPlayerBeing pawns link to an avatar pointer stored on that object — not
// always to sm_LocalPlayer itself. Walk one hop through local's pointer fields.
static bool BelongsToLocal(void* obj, void* local_player) {
    if (!obj || !local_player) {
        return false;
    }
    if (obj == local_player) {
        return true;
    }
    if (ObjectReferencesPtr(obj, local_player, 128) || ObjectReferencesPtr(local_player, obj, 256)) {
        return true;
    }
    if (!Readable(local_player, 256 * sizeof(void*))) {
        return false;
    }
    auto* lp = reinterpret_cast<void**>(local_player);
    for (int i = 0; i < 256; ++i) {
        void* cand = lp[i];
        if (!cand || cand == local_player) {
            continue;
        }
        if (reinterpret_cast<uintptr_t>(cand) < 0x10000) {
            continue;
        }
        if (obj == cand) {
            return true;
        }
        if (ObjectReferencesPtr(obj, cand, 128) || ObjectReferencesPtr(cand, obj, 128)) {
            return true;
        }
    }
    return false;
}

static void EmitFire(void* self) {
    DWORD now = GetTickCount();
    // WeaponFire logs arrive as ~5ms pairs; collapse to one shot.
    if (self == g_last_fire_obj && (now - g_last_fire_tick) < 40) {
        return;
    }
    g_last_fire_obj = self;
    g_last_fire_tick = now;

    void* local = ReadLocalPlayer();
    if (!local) {
        Logf("gun_fire SKIP no local player (weapon=%p)", self);
        return;
    }
    if (!BelongsToLocal(self, local)) {
        Logf("gun_fire SKIP remote/other weapon=%p local=%p", self, local);
        return;
    }

    Logf("gun_fire weapon=%p local=%p", self, local);
    DaemonSendEvent("gun_fire");
}

static void EmitHit(void* self) {
    DWORD now = GetTickCount();
    if ((now - g_last_hit_tick) < 40) {
        return;
    }

    void* local = ReadLocalPlayer();
    if (!local) {
        Logf("player_hit SKIP no local player (self=%p)", self);
        return;
    }
    if (!BelongsToLocal(self, local)) {
        Logf("player_hit SKIP other pawn=%p local=%p", self, local);
        return;
    }

    g_last_hit_tick = now;
    Logf("player_hit self=%p local=%p", self, local);
    DaemonSendEvent("player_hit");
}

static void __cdecl LogThisPtr(const char* tag, void* self) {
    if (tag && tag[0] == 'F') {
        EmitFire(self);
    } else {
        EmitHit(self);
    }
}

static const char kFireTag[] = "F";
static const char kHitTag[] = "H";

static void __declspec(naked) Detour_OnHit() {
    __asm {
        pushad
        push ecx
        push offset kFireTag
        call LogThisPtr
        add esp, 8
        popad
        jmp g_on_hit_tramp
    }
}

static void __declspec(naked) Detour_OnTakeDamage() {
    __asm {
        pushad
        push ecx
        push offset kHitTag
        call LogThisPtr
        add esp, 8
        popad
        jmp g_on_damage_tramp
    }
}

bool InstallCoj2Hooks() {
    if (InterlockedCompareExchange(&g_installed, 1, 0) != 0) {
        return true;
    }

    g_coj2 = GetModuleHandleA("CoJ2_x86.dll");
    if (!g_coj2) {
        Logf("CoJ2_x86.dll not loaded yet");
        InterlockedExchange(&g_installed, 0);
        return false;
    }

    Logf("CoJ2_x86.dll base = %p", g_coj2);
    Logf("sm_LocalPlayer slot = %p value = %p", Resolve(rva::SmLocalPlayer), ReadLocalPlayer());

    uint8_t* on_hit = static_cast<uint8_t*>(Resolve(rva::WeaponFireOnHit));
    uint8_t* on_dmg = static_cast<uint8_t*>(Resolve(rva::ArmedPlayerOnTakeDamage));

    if (!(on_hit[0] == 0x55 && on_hit[1] == 0x8B && on_hit[2] == 0xEC)) {
        Logf("ERROR: WeaponFire signature mismatch at %p", on_hit);
        InterlockedExchange(&g_installed, 0);
        return false;
    }
    if (!(on_dmg[0] == 0x8B && on_dmg[1] == 0x44 && on_dmg[2] == 0x24 && on_dmg[3] == 0x0C && on_dmg[4] == 0x53)) {
        Logf("ERROR: OnTakeDamage signature mismatch at %p", on_dmg);
        InterlockedExchange(&g_installed, 0);
        return false;
    }

    if (!HookInstall(&g_on_hit, on_hit, reinterpret_cast<void*>(&Detour_OnHit), 6, false)) {
        Logf("ERROR: failed WeaponFire hook");
        InterlockedExchange(&g_installed, 0);
        return false;
    }
    g_on_hit_tramp = g_on_hit.trampoline;

    if (!HookInstall(&g_on_damage, on_dmg, reinterpret_cast<void*>(&Detour_OnTakeDamage), 5, false)) {
        Logf("ERROR: failed OnTakeDamage hook");
        HookRemove(&g_on_hit);
        InterlockedExchange(&g_installed, 0);
        return false;
    }
    g_on_damage_tramp = g_on_damage.trampoline;

    Logf("Hooks ready — gun_fire + player_hit → daemon :5050");
    return true;
}

void RemoveCoj2Hooks() {
    HookRemove(&g_on_hit);
    HookRemove(&g_on_damage);
    g_on_hit_tramp = nullptr;
    g_on_damage_tramp = nullptr;
    g_coj2 = nullptr;
    InterlockedExchange(&g_installed, 0);
}
