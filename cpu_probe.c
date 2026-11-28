// cpu_probe.c — 用系统真实头文件封装 CPU 读取, 供 Swift 调用
#include <libproc.h>
#include <sys/resource.h>
#include <stdlib.h>
#include <string.h>
#include <stdio.h>

// 匹配 WorkBuddy 应用进程(仅主程序集群, 不含工作区路径的误匹配)
int path_matches_workbuddy(const char *path) {
    if (strstr(path, "/Applications/WorkBuddy.app/") != NULL) return 1;
    if (strstr(path, "codebuddy") != NULL) return 1;
    return 0;
}

// 判断 WorkBuddy 是否正在运行: 有任一匹配 /Applications/WorkBuddy.app/ 的进程即视为在跑
int is_workbuddy_running(void) {
    int num = proc_listallpids(NULL, 0);
    if (num <= 0) return 0;
    pid_t *pids = malloc(sizeof(pid_t) * num);
    if (!pids) return 0;
    int loaded = proc_listallpids(pids, num * sizeof(pid_t));
    if (loaded <= 0) { free(pids); return 0; }

    int found = 0;
    char path[4096];
    for (int i = 0; i < loaded && !found; i++) {
        uint32_t len = proc_pidpath(pids[i], path, sizeof(path));
        if (len > 0) {
            path[len] = '\0';
            // 只认主程序, 匹配到即返回
            if (strstr(path, "/Applications/WorkBuddy.app/Contents/") != NULL) {
                found = 1;
            }
        }
    }
    free(pids);
    return found;
}

// 列出所有 WorkBuddy 相关进程 PID, 返回匹配个数
int cpu_probe_list_pids(int *out_pids, int max) {
    int num = proc_listallpids(NULL, 0);
    if (num <= 0) return 0;
    pid_t *pids = malloc(sizeof(pid_t) * num);
    if (!pids) return 0;
    int loaded = proc_listallpids(pids, num * sizeof(pid_t));
    if (loaded <= 0) { free(pids); return 0; }

    int count = 0;
    char path[4096];
    for (int i = 0; i < loaded && count < max; i++) {
        // 方式A: 用命令行参数匹配(proc_pidpath 拿的是可执行路径)
        uint32_t len = proc_pidpath(pids[i], path, sizeof(path));
        if (len > 0) {
            path[len] = '\0';
            if (path_matches_workbuddy(path)) {
                out_pids[count++] = pids[i];
            }
        } else {
            // 方式B: 名字回退
            char name[256] = {0};
            proc_name(pids[i], name, sizeof(name));
            if (strstr(name, "WorkBuddy") != NULL || strstr(name, "codebuddy") != NULL) {
                out_pids[count++] = pids[i];
            }
        }
    }
    free(pids);
    return count;
}

// 返回进程 CPU 时间(纳秒): user + system。失败返回 -1
long long cpu_probe_ns(int pid) {
    struct rusage_info_v2 info;
    int ret = proc_pid_rusage(pid, RUSAGE_INFO_V2, (rusage_info_t *)&info);
    if (ret != 0) return -1;
    long long total_ns = (long long)info.ri_user_time + (long long)info.ri_system_time;
    return total_ns;
}
