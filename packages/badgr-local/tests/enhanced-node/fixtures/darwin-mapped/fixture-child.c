/* SPDX-License-Identifier: Apache-2.0 -- harmless owned read-only probe target. */
#include <stdio.h>
#include <dlfcn.h>
extern int badgr_fixture_value(void);
int main(int argc, char **argv) {
    if (argc != 2 || badgr_fixture_value() != 17) return 1;
    if (puts("ready") < 0 || fflush(stdout)) return 2;
    void *late = NULL;
    for (;;) {
        int c = getchar();
        if (c == EOF || c == 'Q') break;
        if (c == 'L' && !late) {
            late = dlopen(argv[1], RTLD_NOW | RTLD_LOCAL);
            if (!late || !dlsym(late, "badgr_fixture_value")) return 3;
            if (puts("late") < 0 || fflush(stdout)) return 4;
        }
    }
    if (late) dlclose(late);
    return 0;
}
