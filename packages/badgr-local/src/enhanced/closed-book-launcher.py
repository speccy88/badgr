# SPDX-License-Identifier: Apache-2.0
"""Linux x86-64 only: install an inherited outbound-network-denying seccomp
filter before exec of the owned native server. Not a general hostile-code
sandbox: the existing runtime/weights/source checks remain mandatory."""
import ctypes
import errno
import hashlib
import os
import platform
import socket
import struct
import sys

# Linux classic BPF: load 32-bit absolute, JEQ, JGE, AND, RET.
LD, JEQ, JGE, AND, RET = 0x20, 0x15, 0x35, 0x54, 0x06
ALLOW, DENY, KILL = 0x7fff0000, 0x00050000 | errno.EPERM, 0x80000000
AUDIT_ARCH_X86_64 = 0xC000003E
# All socket connect paths, explicit-address sends via sendmsg/sendmmsg,
# raw socket / descriptor injection, alternate io_uring network path.
BLOCK = (42, 46, 53, 101, 272, 307, 308, 310, 311, 321, 425, 426, 427, 438)


def build_filter():
    code, labels = [], {}
    def label(name):
        labels[name] = len(code)
    def op(kind, value, yes=0, no=0):
        code.append((kind, yes, no, value))
    op(LD, 4)  # architecture
    op(JEQ, AUDIT_ARCH_X86_64, 0, "kill")
    op(LD, 0)  # syscall number
    op(JGE, 0x40000000, "kill")  # x32 / unexpected ABI
    for nr in BLOCK:
        op(JEQ, nr, "deny")
    op(JEQ, 41, "socket")
    op(JEQ, 44, "sendto")
    op(RET, ALLOW)
    label("socket")
    op(LD, 16)  # args[0] domain
    op(JEQ, socket.AF_INET, "type")
    op(JEQ, socket.AF_INET6, "type", "deny")
    label("type")
    op(LD, 24)  # args[1] type (ignore CLOEXEC/NONBLOCK only)
    op(AND, 0xF)
    op(JEQ, socket.SOCK_STREAM, 0, "deny")
    op(LD, 32)  # args[2] protocol
    op(JEQ, 0, "allow")
    op(JEQ, socket.IPPROTO_TCP, "allow", "deny")
    label("sendto")
    # TCP send() uses sendto with null destination. Never allow addressed
    # transmission. Check both halves of the native 64-bit pointer.
    op(LD, 48)  # args[4] dest address low
    op(JEQ, 0, 0, "deny")
    op(LD, 52)
    op(JEQ, 0, "allow", "deny")
    label("deny")
    op(RET, DENY)
    label("kill")
    op(RET, KILL)
    label("allow")
    op(RET, ALLOW)
    def jump(v, i):
        offset = labels[v]-i-1 if isinstance(v, str) else v
        if not 0 <= offset <= 255:
            raise RuntimeError("invalid filter jump")
        return offset
    return [(k, jump(y,i), jump(n,i), val) for i,(k,y,n,val) in enumerate(code)]


def status():
    with open("/proc/self/status", encoding="ascii") as f:
        return dict(line.strip().split(":",1) for line in f if ":" in line)


def verify_ep(fn):
    try:
        fn()
    except OSError as e:
        if e.errno == errno.EPERM:
            return
        raise
    raise RuntimeError("network syscall was not denied")


def main():
    if sys.platform != "linux" or platform.machine() != "x86_64" or os.geteuid() == 0:
        raise RuntimeError("closed-book Linux x86-64 unprivileged process required")
    if len(sys.argv) < 2 or not os.path.isabs(sys.argv[1]):
        raise RuntimeError("absolute native executable required")
    before = status()
    if any(int(before.get(k,"1").strip(),16) for k in ("CapEff","CapPrm","CapAmb")):
        raise RuntimeError("unprivileged process required")
    code = build_filter()
    raw = b"".join(struct.pack("<HBBI",*x) for x in code)
    class Filter(ctypes.Structure):
        _fields_ = [("code",ctypes.c_ushort),("jt",ctypes.c_ubyte),("jf",ctypes.c_ubyte),("k",ctypes.c_uint32)]
    class Program(ctypes.Structure):
        _fields_ = [("len",ctypes.c_ushort),("filter",ctypes.POINTER(Filter))]
    filters = (Filter*len(code))(*(Filter(*x) for x in code))
    program = Program(len(code), filters)
    libc = ctypes.CDLL(None,use_errno=True)
    if libc.prctl(38,1,0,0,0) != 0:
        raise OSError(ctypes.get_errno(),"no_new_privs failed")
    if libc.prctl(22,2,ctypes.byref(program),0,0) != 0:
        raise OSError(ctypes.get_errno(),"seccomp filter failed")
    after = status()
    baseline = int(before.get("Seccomp_filters","0"))
    count = int(after.get("Seccomp_filters","0"))
    if after.get("NoNewPrivs","").strip() != "1" or after.get("Seccomp","").strip() != "2" or count != baseline+1:
        raise RuntimeError("kernel filter state unavailable")
    with socket.socket(socket.AF_INET,socket.SOCK_STREAM) as s:
        verify_ep(lambda:s.connect(("127.0.0.1",9)))
        verify_ep(lambda:s.sendto(b"x",("127.0.0.1",9)))
        verify_ep(lambda:s.sendmsg([b"x"]))
    verify_ep(lambda:socket.socket(socket.AF_INET,socket.SOCK_DGRAM))
    verify_ep(lambda:socket.socket(socket.AF_UNIX,socket.SOCK_STREAM))
    # No inherited non-stdio descriptor can bypass socket policy.
    for fd in os.listdir("/proc/self/fd"):
        if fd.isdigit() and int(fd)>2:
            try: os.close(int(fd))
            except OSError as e:
                if e.errno != errno.EBADF: raise
    sys.stderr.write("BADGR_CLOSED_BOOK_ISOLATION %s %d %d\n"%(hashlib.sha256(raw).hexdigest(),baseline,count))
    sys.stderr.flush()
    # Do not propagate parent environment secrets, proxy, loader injection or
    # runtime argument overrides. Native bundled library path only, after filter.
    env = {'PATH':'/usr/bin:/bin','LANG':'C.UTF-8','LC_ALL':'C.UTF-8','LD_LIBRARY_PATH':os.path.dirname(sys.argv[1])}
    os.execve(sys.argv[1],sys.argv[1:],env)

if __name__ == "__main__":
    main()
