// The only Fortran I/O in scalint.f precedes STOP for an unsupported D0.
// Trap in the worker instead of linking a file system or exiting the page.
#include "f2c.h"
integer s_wsle(cilist *unit) { __builtin_trap(); }
integer do_lio(integer *type, integer *n, char *s, ftnlen len) { __builtin_trap(); }
integer e_wsle(void) { __builtin_trap(); }
int s_stop(char *s, ftnlen len) { __builtin_trap(); }
