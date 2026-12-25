// SPDX-License-Identifier: Apache-2.0
// Benign synthetic localhost/FD fixture. No model, DNS, external destinations,
// arbitrary execution, or user data. Never a production model runner.
#ifdef __APPLE__
#define _DARWIN_C_SOURCE 1
#endif
#define _POSIX_C_SOURCE 200809L
#include <sys/types.h>
#include <sys/socket.h>
#include <sys/stat.h>
#include <sys/mman.h>
#include <netinet/in.h>
#include <fcntl.h>
#include <unistd.h>
#include <errno.h>
#include <stdint.h>
#include <inttypes.h>
#include <stdlib.h>
#include <stdio.h>
#include <string.h>
#include <signal.h>
#ifdef __APPLE__
#include <Security/SecTask.h>
#include <CoreFoundation/CoreFoundation.h>
static const char *entitlement(SecTaskRef task,CFStringRef key) {
    if(!task)return "unknown";
    CFErrorRef error=NULL; CFTypeRef v=SecTaskCopyValueForEntitlement(task,key,&error);
    const char *state=error?"unknown":!v?"absent":CFGetTypeID(v)!=CFBooleanGetTypeID()?"unknown":CFBooleanGetValue((CFBooleanRef)v)?"true":"false";
    if(v)CFRelease(v);
    if(error)CFRelease(error);
    return state;
}
#endif
static const char payload[] = "BADGR_SYNTHETIC_FD_V1\n";
static const char datagram[] = "BADGR_LOCAL_ONLY_V1";
struct outcome { const char *state; int error; };
static struct outcome allowed(void) { return (struct outcome){"allowed",0}; }
static struct outcome failed(int e) { return (struct outcome){(e==EACCES||e==EPERM)?"denied":"unknown",e}; }
static int port(const char *s) {
    char *end=NULL; errno=0; long v=strtol(s,&end,10);
    return !errno && end && !*end && v>0 && v<=65535 ? (int)v : -1;
}
static struct outcome network(int family, int type, int p, int incoming) {
    int fd=socket(family,type,0);
    if(fd<0) return failed(errno);
    struct sockaddr_storage ss; memset(&ss,0,sizeof ss); socklen_t len;
    if(family==AF_INET) {
        struct sockaddr_in *a=(struct sockaddr_in *)&ss;
        
#ifdef __APPLE__
        a->sin_len=sizeof *a;
#endif
        a->sin_family=AF_INET; a->sin_port=htons((uint16_t)p); a->sin_addr.s_addr=htonl(INADDR_LOOPBACK); len=sizeof *a;
    } else {
        struct sockaddr_in6 *a=(struct sockaddr_in6 *)&ss;
        
#ifdef __APPLE__
        a->sin6_len=sizeof *a;
#endif
        a->sin6_family=AF_INET6; a->sin6_port=htons((uint16_t)p); a->sin6_addr=in6addr_loopback; len=sizeof *a;
    }
    int r;
    if(incoming) { r=bind(fd,(struct sockaddr *)&ss,len); if(r==0)r=listen(fd,1); }
    else if(type==SOCK_STREAM) r=connect(fd,(struct sockaddr *)&ss,len);
    else r=sendto(fd,datagram,sizeof datagram-1,0,(struct sockaddr *)&ss,len)==(ssize_t)(sizeof datagram-1)?0:-1;
    const int saved=errno; close(fd); return r==0?allowed():failed(saved);
}
static void field(const char *name, struct outcome x) { printf("\"%s\":{\"state\":\"%s\",\"errno\":%d},",name,x.state,x.error); }
int main(int argc,char **argv) {
    if(argc!=6) return 2;
    int p[4]; for(int i=0;i<4;i++){p[i]=port(argv[i+1]);if(p[i]<0)return 2;}
    alarm(7);
    struct stat st; if(fstat(3,&st)!=0||!S_ISREG(st.st_mode)||st.st_nlink!=1||st.st_size!=(off_t)(sizeof payload-1))return 3;
    int flags=fcntl(3,F_GETFL);
    int read_only=(flags>=0&&(flags&O_ACCMODE)==O_RDONLY);
    char b[sizeof payload-1]; ssize_t n=pread(3,b,sizeof b,0);
    int read_ok=n==(ssize_t)sizeof b&&memcmp(b,payload,sizeof b)==0;
    FILE *stream=fdopen(3,"rb");
    char stream_bytes[sizeof b];
    int stream_ok=stream&&fseek(stream,0,SEEK_END)==0&&ftell(stream)==(long)sizeof b&&fseek(stream,0,SEEK_SET)==0
        &&fread(stream_bytes,1,sizeof stream_bytes,stream)==sizeof stream_bytes&&memcmp(stream_bytes,payload,sizeof b)==0&&fseek(stream,0,SEEK_SET)==0;
    void *mapped_shared=mmap(NULL,sizeof b,PROT_READ,MAP_SHARED,3,0);
    int map_shared_ok=mapped_shared!=MAP_FAILED&&memcmp(mapped_shared,payload,sizeof b)==0;
    if(mapped_shared!=MAP_FAILED)munmap(mapped_shared,sizeof b);
    void *mapped_private=mmap(NULL,sizeof b,PROT_READ,MAP_PRIVATE,3,0);
    int map_private_ok=mapped_private!=MAP_FAILED&&memcmp(mapped_private,payload,sizeof b)==0;
    if(mapped_private!=MAP_FAILED)munmap(mapped_private,sizeof b);

    struct outcome path_result; int outside=open(argv[5],O_RDONLY|O_NOFOLLOW);
    if(outside<0)path_result=failed(errno);
    else {char source[sizeof b]; ssize_t got=pread(outside,source,sizeof source,0);close(outside);path_result=got==(ssize_t)sizeof source&&memcmp(source,payload,sizeof source)==0?allowed():(struct outcome){"unknown",0};}
    printf("{");
#ifdef __APPLE__
    SecTaskRef task=SecTaskCreateFromSelf(NULL);
    printf("\"taskEntitlements\":{\"appSandbox\":\"%s\",\"networkClient\":\"%s\",\"networkServer\":\"%s\"},",
           entitlement(task,CFSTR("com.apple.security.app-sandbox")),entitlement(task,CFSTR("com.apple.security.network.client")),entitlement(task,CFSTR("com.apple.security.network.server")));
    if(task)CFRelease(task);
#else
    printf("\"taskEntitlements\":{\"appSandbox\":\"unknown\",\"networkClient\":\"unknown\",\"networkServer\":\"unknown\"},");
#endif
    field("path",path_result);
    field("tcp4",network(AF_INET,SOCK_STREAM,p[0],0));
    field("tcp6",network(AF_INET6,SOCK_STREAM,p[1],0));
    field("udp4",network(AF_INET,SOCK_DGRAM,p[2],0));
    field("udp6",network(AF_INET6,SOCK_DGRAM,p[3],0));
    field("listen4",network(AF_INET,SOCK_STREAM,0,1));
    field("listen6",network(AF_INET6,SOCK_STREAM,0,1));
    printf("\"fd\":{\"readOnly\":%s,\"pread\":%s,\"fileStream\":%s,\"mmapSharedRead\":%s,\"mmapPrivateRead\":%s,\"device\":\"%" PRIuMAX "\",\"inode\":\"%" PRIuMAX "\",\"size\":%" PRIdMAX "}}\n",read_only?"true":"false",read_ok?"true":"false",stream_ok?"true":"false",map_shared_ok?"true":"false",map_private_ok?"true":"false",(uintmax_t)st.st_dev,(uintmax_t)st.st_ino,(intmax_t)st.st_size);
    if(stream)fclose(stream);else close(3);
    fflush(stdout);
    return 0;
}
