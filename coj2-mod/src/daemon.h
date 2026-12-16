#pragma once

#ifdef __cplusplus
extern "C" {
#endif

void DaemonInit(void);
void DaemonClose(void);
void DaemonSendEvent(const char* event_name);

#ifdef __cplusplus
}
#endif
