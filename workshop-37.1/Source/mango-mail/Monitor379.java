package app.mango.bridge;

import android.app.ActivityManager;
import android.app.Application;
import android.content.Context;
import android.net.TrafficStats;
import android.os.Debug;
import android.os.Process;
import android.os.StatFs;
import android.os.SystemClock;
import org.json.JSONArray;
import org.json.JSONObject;

import java.util.HashSet;
import java.util.List;

/** Called on Post.io. Uses public APIs only. Never reports another UID's processes. */
final class Monitor379 {
    private String owner;
    private long previousTime, previousCpu, previousRx, previousTx;
    private static final Object NA = JSONObject.NULL;

    private static Object rate(long deltaMs, long now, long before) {
        if (deltaMs <= 0 || deltaMs > 30000 || before < 0 || now < before) return NA;
        return Math.round((now - before) * 1000.0 / deltaMs);
    }

    private static long traffic(boolean down) {
        try {
            return down ? TrafficStats.getUidRxBytes(Process.myUid())
                        : TrafficStats.getUidTxBytes(Process.myUid());
        } catch (RuntimeException unavailable) {
            return -1;
        }
    }

    JSONObject snapshot(Context context, String profile) throws Exception {
        long now = SystemClock.elapsedRealtime();
        long cpuTime = Process.getElapsedCpuTime();
        long rx = traffic(true), tx = traffic(false);
        long dt = profile.equals(owner) ? now - previousTime : 0;
        Object cpu = NA;
        if (dt > 0 && dt <= 30000 && cpuTime >= previousCpu && previousCpu >= 0) {
            int cores = Math.max(Runtime.getRuntime().availableProcessors(), 1);
            cpu = Math.min(100.0, Math.round((cpuTime - previousCpu) * 1000.0 / dt / cores) / 10.0);
        }
        JSONObject result = new JSONObject().put("platform", "android").put("scope", "app")
            .put("cpu", cpu).put("gpu", NA).put("readBps", NA).put("writeBps", NA)
            .put("rxBps", rate(dt, rx, previousRx)).put("txBps", rate(dt, tx, previousTx))
            .put("ramTotal", NA).put("ramUsed", NA).put("diskTotal", NA).put("diskUsed", NA);
        previousTime = now;
        previousCpu = cpuTime;
        previousRx = rx;
        previousTx = tx;
        owner = profile;

        ActivityManager manager = context.getSystemService(ActivityManager.class);
        if (manager != null) {
            try {
                ActivityManager.MemoryInfo ram = new ActivityManager.MemoryInfo();
                manager.getMemoryInfo(ram);
                if (ram.totalMem > 0 && ram.availMem >= 0 && ram.availMem <= ram.totalMem)
                    result.put("ramTotal", ram.totalMem).put("ramUsed", ram.totalMem - ram.availMem)
                          .put("lowMemory", ram.lowMemory);
            } catch (RuntimeException ignored) {}
        }
        try {
            StatFs fs = new StatFs(context.getFilesDir().getAbsolutePath());
            long total = fs.getTotalBytes(), available = fs.getAvailableBytes();
            if (total > 0 && available >= 0 && available <= total)
                result.put("diskTotal", total).put("diskUsed", total - available);
        } catch (RuntimeException ignored) {}

        int pid = Process.myPid();
        JSONObject self = new JSONObject().put("pid", pid).put("name", Application.getProcessName())
            .put("cpu", cpu).put("ram", NA);
        try {
            long pss = Debug.getPss();  // Android returns proportional set size in KiB.
            if (pss > 0) self.put("ram", pss * 1024L);
        } catch (RuntimeException ignored) {}
        JSONArray rows = new JSONArray().put(self);
        HashSet<Integer> seen = new HashSet<>();
        seen.add(pid);
        if (manager != null) {
            try {
                List<ActivityManager.RunningAppProcessInfo> running = manager.getRunningAppProcesses();
                if (running != null) for (ActivityManager.RunningAppProcessInfo p : running) {
                    if (p == null || p.uid != Process.myUid() || p.processName == null
                        || p.pid <= 0 || !seen.add(p.pid)) continue;
                    rows.put(new JSONObject().put("pid", p.pid).put("name", p.processName)
                        .put("cpu", NA).put("ram", NA));
                }
            } catch (RuntimeException ignored) {}
        }
        return result.put("processes", rows).put("processCount", rows.length());
    }
}
