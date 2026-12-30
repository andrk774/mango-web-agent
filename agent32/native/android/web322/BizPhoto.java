package app.mango.bridge;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.content.Context;
import android.database.Cursor;
import android.database.MatrixCursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;
import java.io.File;
import java.io.FileNotFoundException;
import java.io.IOException;
import java.util.UUID;

/** A temporary camera output. No directory paths or access to other app files. */
public final class BizPhoto extends ContentProvider {
    private static final String BASE = "content://app.mango.bridge.businessphotos/";
    private static final String NAME = "[a-f0-9]{32}\\.jpg";

    static File directory(Context ctx) { return new File(ctx.getCacheDir(), "biz322-photo"); }

    static void expire(Context ctx) {
        File[] list = directory(ctx).listFiles();
        if (list != null) for (File f : list)
            if (f.isFile() && f.getName().matches(NAME) && f.lastModified() < System.currentTimeMillis() - 86400000L) f.delete();
    }

    static File create(Context ctx) throws IOException {
        File dir = directory(ctx);
        if (!dir.isDirectory() && !dir.mkdirs()) throw new IOException();
        File file = new File(dir, UUID.randomUUID().toString().replace("-", "") + ".jpg");
        if (!file.createNewFile()) throw new IOException();
        return file;
    }

    static Uri uri(File file) { return Uri.parse(BASE + file.getName()); }

    private File locate(Uri uri) {
        String url = uri.toString();
        if (!url.startsWith(BASE)) return null;
        String name = url.substring(BASE.length());
        if (!name.matches(NAME)) return null;
        File file = new File(directory(getContext()), name);
        try { return file.isFile() && file.getAbsoluteFile().equals(file.getCanonicalFile()) ? file : null; }
        catch (IOException e) { return null; }
    }

    @Override public boolean onCreate() { return true; }
    @Override public String getType(Uri uri) { return locate(uri) == null ? null : "image/jpeg"; }
    @Override public ParcelFileDescriptor openFile(Uri uri, String mode) throws FileNotFoundException {
        File file = locate(uri);
        if (file == null || !("r".equals(mode) || "w".equals(mode) || "wt".equals(mode)
                || "rw".equals(mode) || "rwt".equals(mode))) throw new FileNotFoundException();
        int flags = ParcelFileDescriptor.parseMode(mode) & ~ParcelFileDescriptor.MODE_CREATE;
        return ParcelFileDescriptor.open(file, flags);
    }
    @Override public Cursor query(Uri uri, String[] projection, String sel, String[] args, String sort) {
        File file = locate(uri);
        if (file == null) return null;
        if (projection == null) projection = new String[]{OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE};
        MatrixCursor cursor = new MatrixCursor(projection, 1);
        MatrixCursor.RowBuilder row = cursor.newRow();
        for (String col : projection) {
            if (OpenableColumns.DISPLAY_NAME.equals(col)) row.add(file.getName());
            else if (OpenableColumns.SIZE.equals(col)) row.add(file.length());
            else row.add(null);
        }
        return cursor;
    }
    @Override public int delete(Uri uri, String sel, String[] args) { return 0; }
    @Override public Uri insert(Uri uri, ContentValues values) { throw new UnsupportedOperationException(); }
    @Override public int update(Uri uri, ContentValues values, String sel, String[] args) { return 0; }
}
