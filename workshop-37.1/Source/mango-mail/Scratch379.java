package app.mango.bridge;

import android.os.SystemClock;
import android.system.Os;
import android.system.OsConstants;
import android.system.StructStat;
import org.json.JSONArray;
import org.json.JSONObject;

import java.io.File;
import java.io.FileInputStream;
import java.io.IOException;
import java.security.MessageDigest;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.UUID;
import java.util.regex.Pattern;

/** A one-use preview of stale Mango scratch files. No caller-supplied paths, no recursion. */
final class Scratch379 {
    private static final int LIMIT = 100;
    private static final long MAX_BYTES = 256L * 1024 * 1024;
    private static final Pattern TEMP = Pattern.compile(
        "(?:motion-voice-[0-9]{1,20}\\.wav|(?:motion-render|mango-scan)-[0-9]{1,20}\\.part)");
    private final long started = System.currentTimeMillis();
    private final File cache;
    private String owner;
    private long previewTime;
    private LinkedHashMap<String, Entry> preview = new LinkedHashMap<>();

    Scratch379(File cache) { this.cache = cache; }

    private static final class Entry {
        final File file;
        final StructStat info;
        final byte[] hash;
        Entry(File file, StructStat info, byte[] hash) {
            this.file = file;
            this.info = info;
            this.hash = hash;
        }
        boolean matches(StructStat current) {
            return current != null && current.st_dev == info.st_dev && current.st_ino == info.st_ino
                && current.st_size == info.st_size && current.st_mtime == info.st_mtime
                && current.st_ctime == info.st_ctime;
        }
    }

    private StructStat candidate(File file) throws Exception {
        if (!TEMP.matcher(file.getName()).matches() || !cache.equals(file.getParentFile())) return null;
        StructStat stat = Os.lstat(file.getPath());
        long cutoff = Math.min(started, System.currentTimeMillis() - 86400000L);
        return OsConstants.S_ISREG(stat.st_mode) && stat.st_nlink == 1 && stat.st_ino != 0
            && stat.st_mtime > 0 && stat.st_mtime * 1000L < cutoff && stat.st_size >= 0 ? stat : null;
    }

    private static byte[] digest(File file, long expected) throws Exception {
        MessageDigest sha = MessageDigest.getInstance("SHA-256");
        try (FileInputStream in = new FileInputStream(file)) {
            byte[] block = new byte[64 * 1024];
            int n;
            while ((n = in.read(block)) > 0) {
                if ((expected -= n) < 0) throw new IOException();
                sha.update(block, 0, n);
            }
            if (expected != 0) throw new IOException();
        }
        return sha.digest();
    }

    private JSONObject inspect(String profile) throws Exception {
        preview.clear();
        owner = profile;
        JSONArray items = new JSONArray();
        long remaining = MAX_BYTES;
        File[] files = cache == null ? null : cache.listFiles();
        boolean limited = false;
        if (files != null) for (File file : files) {
            try {
                StructStat attr = candidate(file);
                if (attr == null) continue;
                if (preview.size() >= LIMIT || attr.st_size > remaining) {
                    limited = true;
                    continue;
                }
                remaining -= attr.st_size;
                Entry entry = new Entry(file, attr, digest(file, attr.st_size));
                if (!entry.matches(candidate(file))) continue;
                String id = UUID.randomUUID().toString().replace("-", "");
                preview.put(id, entry);
                items.put(new JSONObject().put("id", id).put("name", file.getName()).put("size", attr.st_size));
            } catch (Exception changed) { limited = true; }
        }
        previewTime = SystemClock.elapsedRealtime();
        return new JSONObject().put("items", items).put("supported", files != null).put("limited", limited);
    }

    JSONObject command(String profile, JSONObject req) throws Exception {
        if (profile == null || !profile.matches("local|[0-9a-f]{32}")) throw new IOException();
        if ("cachePreview".equals(req.optString("action"))) return inspect(profile);
        if (!"cacheClean".equals(req.optString("action"))) throw new IOException();
        LinkedHashMap<String, Entry> snapshot = preview;
        preview = new LinkedHashMap<>();
        JSONArray ids = req.optJSONArray("ids");
        JSONObject expired = new JSONObject().put("error",
            "Обновите список временных файлов и подтвердите выбор заново.");
        if (!profile.equals(owner) || ids == null || ids.length() < 1 || ids.length() > LIMIT
                || SystemClock.elapsedRealtime() - previewTime >= 300000L) return expired;
        HashSet<String> selection = new HashSet<>();
        for (int i = 0; i < ids.length(); i++) {
            Object key = ids.get(i);
            if (!(key instanceof String) || !snapshot.containsKey(key) || !selection.add((String)key))
                return expired;
        }
        long bytes = 0;
        int count = 0;
        for (String key : selection) {
            Entry entry = snapshot.get(key);
            try {
                if (entry.matches(candidate(entry.file))
                    && MessageDigest.isEqual(entry.hash, digest(entry.file, entry.info.st_size))
                    && entry.matches(candidate(entry.file)) && entry.file.delete()) {
                    count++;
                    bytes += entry.info.st_size;
                }
            } catch (Exception ignored) { /* Already gone, inaccessible or modified. */ }
        }
        return new JSONObject().put("count", count).put("bytes", bytes);
    }
}
