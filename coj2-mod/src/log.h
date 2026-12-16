#pragma once

#ifdef __cplusplus
extern "C" {
#endif

void LogInit(void);
void LogClose(void);
void Logf(const char* fmt, ...);

#ifdef __cplusplus
}
#endif
