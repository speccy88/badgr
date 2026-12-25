/* SPDX-License-Identifier: Apache-2.0
 * Source-only macOS SDK probe. Observes one PID, no task ports, no memory
 * reads, no process mutation. The caller must bind PID to its owned child.
 * Native SDK compilation/validation REQUIRED before any admission.
 */
#if !defined(__APPLE__) || (!defined(__aarch64__) && !defined(__arm64__))
#error "Darwin arm64 SDK required"
#endif
#include <libproc.h>
#include <sys/proc_info.h>
#include <sys/types.h>
#include <mach/vm_prot.h>
#include <errno.h>
#include <stdint.h>
#include <inttypes.h>
#include <limits.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <unistd.h>
#define MAX_REGIONS 16384u
#define MAX_EXEC_REGIONS 512u
static int fail(const char *reason) { fprintf(stderr,"probe refused: %s\n",reason); return 1; }
static int hexpath(const char *p,size_t cap) {
    size_t n=strnlen(p,cap); if(n>=cap) return 0;
    if(!n) { putchar('-');return 1; }
    for(size_t i=0;i<n;i++) printf("%02x",(unsigned char)p[i]);
    return 1;
}
static int identity(pid_t pid) {
    struct proc_bsdinfo b={0}; char path[PROC_PIDPATHINFO_MAXSIZE]={0};
    int n=proc_pidinfo(pid,PROC_PIDTBSDINFO,0,&b,sizeof(b));
    if(n!=(int)sizeof(b)||b.pbi_pid!=(unsigned)pid||b.pbi_uid!=getuid()||b.pbi_ruid!=getuid()||b.pbi_svuid!=getuid()||getuid()==0||b.pbi_flags&(PROC_FLAG_TRACED|PROC_FLAG_INEXIT|PROC_FLAG_PSUGID)||!b.pbi_start_tvsec||b.pbi_start_tvusec>=1000000) return 0;
    if(proc_pidpath(pid,path,sizeof(path))<=0||path[0]!='/'||strnlen(path,sizeof(path))>=sizeof(path)) return 0;
    printf("I\t%u\t%u\t%u\t%u\t%u\t%" PRIu64 "\t%" PRIu64 "\t", b.pbi_pid,b.pbi_ppid,b.pbi_uid,b.pbi_ruid,b.pbi_svuid,(uint64_t)b.pbi_start_tvsec,(uint64_t)b.pbi_start_tvusec);
    if(!hexpath(path,sizeof(path)))return 0;
    putchar('\n');
    return 1;
}
int main(int argc,char **argv) {
    if(argc!=2||getuid()==0)return fail("exact unprivileged PID required");
    char *end=NULL;errno=0;long value=strtol(argv[1],&end,10);
    if(errno||!end||*end||value<2||value>INT_MAX)return fail("invalid PID");
    pid_t pid=(pid_t)value;
    if(!identity(pid))return fail("initial identity unavailable");
    uint64_t address=0; unsigned count=0,executable=0;int terminal=0;
    for(;count<MAX_REGIONS;count++) {
        struct proc_regionwithpathinfo r={0}; errno=0;
        int n=proc_pidinfo(pid,PROC_PIDREGIONPATHINFO,address,&r,sizeof(r));
        if(n==0&&errno==EINVAL&&count>0){terminal=errno;break;}
        if(n!=(int)sizeof(r)) return fail("region enumeration unavailable or incomplete");
        uint64_t start=r.prp_prinfo.pri_address,length=r.prp_prinfo.pri_size;
        if(start<address||!length||UINT64_MAX-start<length||start+length<=address)return fail("nonmonotonic region enumeration");
        address=start+length;
        if((r.prp_prinfo.pri_protection&VM_PROT_EXECUTE)==0)continue;
        if(++executable>MAX_EXEC_REGIONS)return fail("executable region cap");
        printf("R\t%" PRIu64 "\t%" PRIu64 "\t%u\t%" PRIu32 "\t%" PRIu64 "\t",start,length,r.prp_prinfo.pri_protection,(uint32_t)r.prp_vip.vip_vi.vi_stat.vst_dev,(uint64_t)r.prp_vip.vip_vi.vi_stat.vst_ino);
        if(!hexpath(r.prp_vip.vip_path,sizeof(r.prp_vip.vip_path)))return fail("unterminated mapped path");
        putchar('\n');
    }
    if(!terminal||!executable||!identity(pid))return fail("terminal region or final identity unavailable");
    printf("E\t%u\t%u\t%d\n",count,executable,terminal);
    return ferror(stdout)?1:0;
}
