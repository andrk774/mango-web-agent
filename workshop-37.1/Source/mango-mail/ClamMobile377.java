package app.mango.bridge;

import android.content.Context;
import android.net.Uri;
import org.json.JSONArray;
import org.json.JSONObject;

import java.io.*;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.StandardCopyOption;
import java.security.MessageDigest;
import java.util.*;
import java.util.concurrent.TimeUnit;
import java.util.zip.GZIPInputStream;

/** Local, single-file ClamAV. Every entry point is called on the scanner worker. */
final class ClamMobile377 {
    private static final String VERSION = "1.5.5";
    private static final int MIB = 1 << 20;
    private static final String PRELOAD = "libcrypto.so:libssl.so:libz.so:libbz2.so:libxml2.so";
    private static final String DAILY = "daily.cvd";
    private static final String[] SOURCES = {"main.cvd", DAILY, "bytecode.cvd"};

    private static final String[][] OPTIONAL_MAIN = {
        {"main.cvd", "0b2182d229f46981ec8f535382222f7c9dfdd656b250ad47988b910a8d302365"},
        {"main-63.cvd.sign", "c030a2235e0ac8b53f95bc6f79563c2b3ddfdcf4fd1d722634578a79530898e2"}
    };
    private final File root, builtin, cache, executable, certs;
    private final boolean expanded;
    private final List<File> databases = new ArrayList<>();
    private String reason;
    private int dailyVersion;
    private long dailyAt;
    private boolean stale, incomplete;

    private ClamMobile377(Context context) throws Exception {
        root = new File(context.getFilesDir(), "ClamAV");
        cache = context.getCacheDir().getCanonicalFile();
        // Stable private directory from 2.1. A switch from Full to standard must retain main.
        builtin = new File(root, "builtin-28210");
        certs = new File(root, "certs");
        executable = new File(context.getApplicationInfo().nativeLibraryDir, "libclamscan.so");
        if (!executable.isFile() || !executable.canExecute())
            throw new IOException("Движок недоступен. Нужна сборка для ARM64 или x86-64.");
        asset(context, certs, "clamav/clamav.crt", "60200e4b4b1b1b7257bb4550487aeb142034341f3300a8526e77a3134a940e9d");
        asset(context, builtin, "mango377.ndb", "b51f09f3eeac6732070b051abc923c4742810152a1a39a37eb6cd19c9d4c9546");
        asset(context, builtin, "daily-28227.cvd.sign", "2f88a7d614d095145e593aa4dbd2eb2d362665c28b272c9e6d145f7a31f954e4");
        asset(context, builtin, DAILY, "26c87812416795d73f26f2c2b1ad4eaf4aba8c393de31ac489c30f254e43d6a6");
        asset(context, builtin, "bytecode-339.cvd.sign", "94eb76eff8cf3ab90ec3a67992727e84f9be257f294d72504228e89fa566592f");
        asset(context, builtin, "bytecode.cvd", "6d4aa01f219e988060fc419f495d07f27e0cdf1a2cccc065971da922c76f7ffb");
        // A previously expanded installation keeps its intact baseline after an APK swap.
        List<String> assets = Arrays.asList(context.getAssets().list(""));
        boolean supplied = assets.contains("main.cvd") || assets.contains("main-63.cvd.sign");
        boolean complete = true;
        for (String[] item : OPTIONAL_MAIN) {
            if (supplied) asset(context, builtin, item[0], item[1]);
            else if (!verified(new File(builtin, item[0]), item[1])) complete = false;
        }
        expanded = complete;
        refresh();
    }

    private void refresh() throws IOException {
        databases.clear();
        List<String> invalid = new ArrayList<>();
        for (String name : SOURCES) {
            File installed = new File(root, name);
            File file = !name.equals("main.cvd") || expanded ? new File(builtin, name) : null;
            long baseline = file == null ? -1 : header(file)[0];
            if (installed.isFile()) {
                try {
                    if (header(installed)[0] > baseline) file = installed;
                } catch (IOException damaged) {
                    // A malformed import must not prevent opening the repair/import dialog.
                    invalid.add(name);
                }
            }
            if (file == null) continue;
            if (DAILY.equals(name)) {
                long[] meta = header(file);
                dailyVersion = (int) meta[0];
                dailyAt = meta[1];
                stale = System.currentTimeMillis() / 1000 - dailyAt > 7 * 86400;
            }
            if (file.isFile()) databases.add(file);
        }
        databases.add(new File(builtin, "mango377.ndb"));
        incomplete = stale || databases.size() != 4 || !invalid.isEmpty();
        reason = "Daily " + dailyVersion + ". " + (databases.size() == 4
            ? "Подключены main, daily и bytecode."
            : "Набор баз ограничен. Для полной проверки добавьте main.cvd.");
        if (!invalid.isEmpty()) reason += " Пропущены повреждённые базы: " + String.join(", ", invalid) + ".";
        if (stale) reason += " Базе daily больше 7 дней.";
    }

    private static void copy(InputStream input, File target, int limit) throws IOException {
        if (input == null) throw new IOException("Файл недоступен.");
        try (InputStream in = input; FileOutputStream out = new FileOutputStream(target)) {
            byte[] buffer = new byte[65536];
            int count;
            while ((count = in.read(buffer)) != -1) {
                if (count > limit) throw new IOException("Файл превышает допустимый размер.");
                out.write(buffer, 0, count);
                limit -= count;
            }
            out.getFD().sync();
        }
    }

    private static boolean verified(File file, String expected) throws Exception {
        if (!file.isFile()) return false;
        MessageDigest digest = MessageDigest.getInstance("SHA-256");
        try (InputStream in = new FileInputStream(file)) {
            byte[] block = new byte[65536];
            int count;
            while ((count = in.read(block)) != -1) digest.update(block, 0, count);
        }
        StringBuilder hex = new StringBuilder();
        for (byte b : digest.digest()) hex.append(String.format(Locale.ROOT, "%02x", b & 255));
        return expected.contentEquals(hex);
    }

    private static void replace(File source, File target) throws IOException {
        Files.move(source.toPath(), target.toPath(), StandardCopyOption.ATOMIC_MOVE, StandardCopyOption.REPLACE_EXISTING);
    }

    /** Only the APK's private baseline is repaired. User-installed CVDs live separately. */
    private static void asset(Context c, File dir, String name, String checksum) throws Exception {
        if (!dir.isDirectory() && !dir.mkdirs()) throw new IOException("Не удалось создать папку ClamAV.");
        File target = new File(dir, new File(name).getName());
        if (verified(target, checksum)) return;
        File pending = new File(dir, target.getName() + ".part");
        try {
            copy(c.getAssets().open(name), pending, 192 * MIB);
            if (!verified(pending, checksum)) throw new IOException("Контрольная сумма базы не совпала.");
            replace(pending, target);
        } finally { pending.delete(); }
    }

    private static long[] header(File file) throws IOException {
        byte[] bytes = new byte[512];
        try (DataInputStream input = new DataInputStream(new FileInputStream(file))) {
            input.readFully(bytes);
        }
        String[] parts = new String(bytes, StandardCharsets.US_ASCII).trim().split(":");
        if (parts.length != 9 || !"ClamAV-VDB".equals(parts[0]) ||
                !parts[2].matches("[0-9]{1,9}") || !parts[8].matches("[0-9]{1,11}"))
            throw new IOException("Некорректный заголовок CVD.");
        return new long[]{Integer.parseInt(parts[2]), Long.parseLong(parts[8])};
    }

    // Determine the slot from the contents, never the name supplied by a document provider.
    // Read at most the first two tar headers and a bounded COPYING. Do not extract paths.
    private static String slot(File file) throws IOException {
        try (FileInputStream source = new FileInputStream(file)) {
            source.getChannel().position(512);
            try (DataInputStream data = new DataInputStream(new GZIPInputStream(source))) {
                byte[] tar = new byte[512];
                data.readFully(tar);
                if ("COPYING".equals(new String(tar, 0, 100, StandardCharsets.US_ASCII).trim())) {
                    String octal = new String(tar, 124, 12, StandardCharsets.US_ASCII).trim();
                    if (!octal.matches("[0-7]{1,11}")) throw new IOException("Некорректный архив CVD.");
                    long size = Long.parseLong(octal, 8);
                    if (size > 65536) throw new IOException("Неизвестный формат CVD.");
                    for (int i = 0; i < size; i += 512) data.readFully(tar);
                    data.readFully(tar);
                }
                String info = new String(tar, 0, 100, StandardCharsets.US_ASCII).trim();
                for (String name : SOURCES) if (info.equals(name.replace(".cvd", ".info"))) return name;
                throw new IOException("Допустимы только базы main, daily и bytecode в формате CVD.");
            }
        }
    }

    private static JSONObject base() throws Exception {
        return new JSONObject().put("engine", "ClamAV").put("version", VERSION).put("ready", false)
            .put("ok", false).put("full", false).put("databases", new JSONArray());
    }

    private JSONObject report() throws Exception {
        JSONArray list = new JSONArray();
        for (File file : databases) list.put(file.getName());
        return base().put("ok", true).put("ready", true).put("full", databases.size() == 4)
            .put("databases", list).put("reason", reason).put("stale", stale)
            .put("dailyVersion", dailyVersion).put("dailyAt", dailyAt);
    }

    private static String failure(ClamMobile377 current, String message) {
        try {
            JSONObject state = current == null ? base() : current.report();
            return state.put("ok", false).put("reason", message).put("error", message)
                .put("level", "unknown").put("reasons", new JSONArray().put(message)).toString();
        } catch (Exception ignored) {
            return "{\"ok\":false,\"ready\":false,\"level\":\"unknown\",\"error\":\"Ошибка ClamAV.\"}";
        }
    }

    static synchronized String status(Context context) {
        try { return new ClamMobile377(context).report().toString(); }
        catch (Exception e) { return failure(null, "Не удалось подготовить ClamAV и встроенную базу. Проверьте сборку и свободное место."); }
    }

    static synchronized String install(Context context, Uri uri) {
        ClamMobile377 current = null;
        File staging = null;
        try {
            current = new ClamMobile377(context);
            if (uri == null || !"content".equals(uri.getScheme())) return failure(current, "Выберите локальный файл CVD.");
            staging = Files.createTempDirectory(current.root.toPath(), "install-").toFile();
            File pending = new File(staging, "candidate.cvd");
            copy(context.getContentResolver().openInputStream(uri), pending, 192 * MIB);
            long version = header(pending)[0];
            String name = slot(pending);
            File target = new File(current.root, name);
            long active = -1;
            for (File db : current.databases) if (db.getName().equals(name)) active = header(db)[0];
            if (version <= active) return failure(current, "Версия " + name + " уже установлена или новее.");
            // Verification runs in a separate process against the candidate alone. Only an
            // official, loadable CVD which actually scans our benign probe can be promoted.
            File candidate = new File(staging, name);
            replace(pending, candidate);
            File probe = new File(staging, "probe.txt");
            Files.write(probe.toPath(), "Mango local validation file".getBytes(StandardCharsets.US_ASCII));
            if (current.run(probe, candidate) != null) return failure(current, "ClamAV отклонил базу.");
            replace(candidate, target);
            current.refresh();
            return current.report().put("reason", "Установлена база " + name + " (" + version + "). " + current.reason).toString();
        } catch (Exception e) {
            return failure(current, "Не удалось проверить и установить базу. Нужен подписанный файл CVD и свободное место.");
        } finally { cleanup(staging); }
    }

    static synchronized String scan(Context context, File file, String name) {
        ClamMobile377 current = null;
        try {
            current = new ClamMobile377(context);
            if (file == null || !file.isFile() || !current.cache.equals(file.getCanonicalFile().getParentFile())
                    || file.length() < 1 || file.length() > 32L * MIB)
                return failure(current, "Для проверки нужен непустой файл до 32 МиБ.");
            String hit = current.run(file.getCanonicalFile(), null);
            String level = hit == null ? "info" : hit.startsWith("Heuristics.") ? "warn" : "high";
            String result = hit == null ? "ClamAV не нашёл совпадений в подключённых базах." : "ClamAV: " + hit;
            JSONArray reasons = new JSONArray().put(result);
            if (current.incomplete) reasons.put(current.reason);
            return current.report().put("level", level).put("reasons", reasons).toString();
        } catch (Exception e) {
            return failure(current, "ClamAV не завершил проверку. Проверьте базы, память и свободное место.");
        }
    }

    private static void cleanup(File dir) {
        if (dir == null) return;
        if (!Files.isSymbolicLink(dir.toPath()) && dir.isDirectory()) {
            File[] children = dir.listFiles();
            if (children != null) for (File child : children) cleanup(child);
        }
        dir.delete();
    }

    /** A nonzero exit code, timeout, malformed result or missing per-file verdict is never clean. */
    private String run(File file, File candidate) throws Exception {
        File temporary = Files.createTempDirectory(cache.toPath(), "clam-").toFile();
        Process child = null;
        try {
            List<String> args = new ArrayList<>(Arrays.asList(executable.getPath(), "--no-summary", "--stdout",
                "--cvdcertsdir=" + certs, "--tempdir=" + temporary, "--max-scantime=0", "--max-filesize=64M",
                "--max-scansize=256M", "--max-files=5000", "--max-recursion=20", "--alert-encrypted=yes",
                "--alert-exceeds-max=yes", "--bytecode-unsigned=no"));
            if (candidate == null) {
                for (File database : databases) args.add("--database=" + database);
            } else {
                args.add("--official-db-only=yes");
                args.add("--database=" + candidate);
            }
            args.add(file.getPath());
            File log = new File(temporary, "report");
            ProcessBuilder builder = new ProcessBuilder(args).directory(temporary).redirectErrorStream(true).redirectOutput(log);
            builder.environment().put("LD_LIBRARY_PATH", executable.getParent());
            // Android extracts only lib*.so. Bionic registers the five preloaded libraries
            // with the original versioned ELF SONAMEs required by Termux's libclamav.
            builder.environment().put("LD_PRELOAD", PRELOAD);
            builder.environment().put("TMPDIR", temporary.getPath());
            builder.environment().put("LC_ALL", "C");
            child = builder.start();
            if (!child.waitFor(180, TimeUnit.SECONDS)) throw new IOException("ClamAV timeout");
            int code = child.exitValue();
            if ((code != 0 && code != 1) || log.length() > 65536) throw new IOException("ClamAV failed");
            String prefix = file.getPath() + ": ";
            String verdict = null;
            for (String line : Files.readAllLines(log.toPath(), StandardCharsets.UTF_8)) {
                if (line.startsWith("ERROR:") || line.startsWith("LibClamAV Error:")) throw new IOException("Scan error");
                if (line.startsWith(prefix)) verdict = line.substring(prefix.length());
            }
            if (code == 0 && "OK".equals(verdict)) return null;
            if (code == 1 && verdict != null && verdict.matches("[A-Za-z0-9_.+@-]{1,200} FOUND"))
                return verdict.substring(0, verdict.length() - 6);
            throw new IOException("Incomplete verdict");
        } finally {
            if (child != null && child.isAlive()) child.destroyForcibly();
            cleanup(temporary);
        }
    }
}
