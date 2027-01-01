package app.mango.bridge;

import android.content.Context;
import android.content.pm.PackageManager;
import android.content.pm.PackageInfo;
import android.content.pm.Signature;
import android.net.Uri;
import java.io.*;
import java.security.MessageDigest;
import java.util.Locale;
import java.util.TreeSet;
import org.json.JSONArray;
import org.json.JSONObject;

/** Read one local, user-selected APK. No install intent, dynamic loading or archive extraction. */
final class Apk383 {
    static final long MAX = 512L * 1024 * 1024;
    private static final int FLAGS =
        PackageManager.GET_SIGNING_CERTIFICATES | PackageManager.GET_PERMISSIONS;

    static final class Reference {
        final String digest;
        final long size;
        Reference(JSONObject catalog) throws Exception {
            if (catalog == null) { digest = null; size = 0; return; }
            digest = catalog.getString("sha256").toLowerCase(Locale.ROOT);
            size = catalog.getLong("size");
            if (!digest.matches("[a-f0-9]{64}") || size <= 0 || size > MAX)
                throw new IOException("Invalid catalog entry");
        }
    }

    private static String hex(byte[] bytes) {
        StringBuilder s = new StringBuilder();
        for (byte b : bytes) s.append(String.format(Locale.ROOT, "%02x", b & 255));
        return s.toString();
    }

    private static JSONObject error(String reason) throws Exception {
        return new JSONObject().put("error",reason);
    }

    static JSONObject read(Context context, Uri uri, Reference ref) throws Exception {
        if (!"content".equals(uri.getScheme()) || uri.getAuthority() == null ||
             uri.getAuthority().contains("@") || uri.getAuthority().startsWith(context.getPackageName()))
            return error("Выберите APK через системное окно Android.");
        File temp = File.createTempFile("inspect383-", ".apk", context.getCacheDir());
        try {
            MessageDigest hasher = MessageDigest.getInstance("SHA-256");
            long size = 0;
            try (InputStream in = context.getContentResolver().openInputStream(uri);
                 FileOutputStream out = new FileOutputStream(temp)) {
                if (in == null) throw new IOException();
                byte[] buffer = new byte[65536];
                for (int count; (count = in.read(buffer)) != -1;) {
                    if (count == 0 || Thread.currentThread().isInterrupted()) throw new IOException();
                    size += count;
                    if (size > MAX) return error("Выберите APK размером до 512 МиБ.");
                    if (ref.size != 0 && size > ref.size) return error("Размер APK не совпадает с каталогом.");
                    hasher.update(buffer,0,count);
                    out.write(buffer,0,count);
                }
            }
            String digest = hex(hasher.digest());
            if (ref.digest != null && (ref.size != size || !ref.digest.equals(digest)))
                return error("Размер или SHA-256 APK не совпадает с каталогом. Не устанавливайте этот файл.");
            PackageManager pm = context.getPackageManager();
            PackageInfo candidate = pm.getPackageArchiveInfo(temp.getAbsolutePath(), FLAGS);
            if (candidate == null || candidate.packageName == null || candidate.applicationInfo == null)
                return error("Android не прочитал APK. Выберите целый подписанный файл, а не архив набора.");
            PackageInfo installed = null;
            try { installed = pm.getPackageInfo(candidate.packageName, FLAGS); }
            catch (PackageManager.NameNotFoundException ignored) {
                // Android package visibility also hides some installed applications.
            }
            return new JSONObject().put("candidate",metadata(candidate))
                    .put("installed", installed == null ? JSONObject.NULL : metadata(installed))
                    .put("deviceSdk",android.os.Build.VERSION.SDK_INT)
                    .put("size",size).put("sha256",digest).put("matched",ref.digest != null);
        } finally { temp.delete(); }
    }

    private static JSONObject metadata(PackageInfo info) throws Exception {
        TreeSet<String> permissions = new TreeSet<>();
        if (info.requestedPermissions != null) for (String p : info.requestedPermissions) {
            if (p == null || p.length() > 512 || permissions.size() >= 1024) throw new IOException();
            permissions.add(p);
        }
        if (info.signingInfo == null) throw new IOException();
        Signature[] certificates = info.signingInfo.getApkContentsSigners();
        if (certificates == null || certificates.length == 0 || certificates.length > 32) throw new IOException();
        TreeSet<String> signers = new TreeSet<>();
        for (Signature signature : certificates)
            signers.add(hex(MessageDigest.getInstance("SHA-256").digest(signature.toByteArray())));
        String version = info.versionName == null ? "—" : info.versionName;
        if (version.length() > 140) version = version.substring(0,140) + "…";
        // A long version code must survive JSON without conversion to a JS floating-point number.
        return new JSONObject().put("id",info.packageName)
            .put("version",version).put("code",Long.toString(info.getLongVersionCode()))
            .put("minSdk",info.applicationInfo.minSdkVersion)
            .put("permissions",new JSONArray(permissions))
            .put("signers",new JSONArray(signers));
    }
}
