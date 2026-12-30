package app.mango.bridge;

import android.database.Cursor;
import android.database.sqlite.SQLiteDatabase;
import android.database.sqlite.SQLiteDatabaseCorruptException;
import android.util.JsonReader;
import android.util.JsonToken;
import java.io.File;
import java.io.IOException;
import java.io.StringReader;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.Arrays;
import java.util.HashSet;
import java.util.Set;

/** One independent snapshot per app installation. A second activity cannot clobber newer edits. */
final class BizStore {
    static final int MAX = 12 * 1024 * 1024;
    private static final int PART = 256 * 1024; // Keep every row well below CursorWindow limits.
    static final int SUITE_MAX = 8 * 1024 * 1024;
    private final File file;
    private final boolean suite;
    private final int limit;
    private long expected = -1;
    private boolean closed;

    BizStore(File file) { this(file, false); }

    BizStore(File file, boolean suite) {
        this.file = file;
        this.suite = suite;
        this.limit = suite ? SUITE_MAX : MAX;
    }

    private SQLiteDatabase open() {
        if (file.exists() && file.length() == 0) throw new IllegalStateException("Empty database");
        SQLiteDatabase db = SQLiteDatabase.openDatabase(file.getPath(), null,
                SQLiteDatabase.CREATE_IF_NECESSARY, bad -> {
                    // Android's default recovery deletes corrupt databases. Preserve the original.
                    throw new SQLiteDatabaseCorruptException("Business storage unavailable");
                });
        try {
            db.beginTransaction();
            try {
                db.execSQL("CREATE TABLE IF NOT EXISTS snapshot(id INTEGER PRIMARY KEY CHECK(id=1), rev INTEGER NOT NULL, size INTEGER NOT NULL, hash BLOB NOT NULL)");
                db.execSQL("CREATE TABLE IF NOT EXISTS parts(n INTEGER PRIMARY KEY, data BLOB NOT NULL)");
                db.setTransactionSuccessful();
            } finally { db.endTransaction(); }
            return db;
        } catch (RuntimeException e) {
            db.close();
            throw e;
        }
    }

    private static byte[] digest(byte[] bytes) {
        try { return MessageDigest.getInstance("SHA-256").digest(bytes); }
        catch (NoSuchAlgorithmException e) { throw new IllegalStateException(e); }
    }

    // Streaming validation avoids duplicating large fields or accepting truncated JSON.
    static boolean valid(String value) {
        boolean format = false, docs = false, files = false;
        try (JsonReader r = new JsonReader(new StringReader(value))) {
            r.setLenient(false);
            r.beginObject();
            while (r.hasNext()) {
                String name = r.nextName();
                if ("format".equals(name)) {
                    if (format || !"mango-business-322".equals(r.nextString())) return false;
                    format = true;
                } else {
                    if ("docs".equals(name)) {
                        if (docs || r.peek() != JsonToken.BEGIN_ARRAY) return false;
                        docs = true;
                    } else if ("files".equals(name)) {
                        if (files || r.peek() != JsonToken.BEGIN_ARRAY) return false;
                        files = true;
                    }
                    r.skipValue();
                }
            }
            r.endObject();
            return format && docs && files && r.peek() == JsonToken.END_DOCUMENT;
        } catch (IOException | RuntimeException ex) { return false; }
    }

    // Distinct schema prevents cross-importing a document snapshot as a workspace.
    static boolean validSuite(String json) {
        Set<String> pending = new HashSet<>(Arrays.asList("sales", "studio", "docs", "browser", "projects", "tables"));
        // A 32.3 workspace has six required sections. Only 32.4 writes purchases.
        boolean format = false, ops = false;
        try (JsonReader r = new JsonReader(new StringReader(json))) {
            r.setLenient(false);
            r.beginObject();
            while (r.hasNext()) {
                String name = r.nextName();
                if ("format".equals(name)) {
                    if (format || r.peek() != JsonToken.STRING || !"mango-suite-323".equals(r.nextString())) return false;
                    format = true;
                } else {
                    if (r.peek() != JsonToken.BEGIN_OBJECT) return false;
                    if ("ops".equals(name)) {
                        if (ops) return false;
                        ops = true;
                    } else if (!pending.remove(name)) return false;
                    r.skipValue();
                }
            }
            r.endObject();
            return format && pending.isEmpty() && r.peek() == JsonToken.END_DOCUMENT;
        } catch (IOException | RuntimeException ex) { return false; }
    }

    private boolean accepts(String json) { return suite ? validSuite(json) : valid(json); }

    private static long revision(SQLiteDatabase db) {
        try (Cursor c = db.rawQuery("SELECT rev FROM snapshot WHERE id=1", null)) {
            if (!c.moveToFirst()) return 0;
            long rev = c.getLong(0);
            if (rev <= 0 || rev == Long.MAX_VALUE) throw new IllegalStateException("Invalid revision");
            return rev;
        }
    }

    synchronized String read() {
        expected = -1;
        if (closed) return null;
        try (SQLiteDatabase db = open()) {
            db.beginTransaction();
            try {
                long rev = revision(db);
                int length = 0;
                byte[] hash = null;
                if (rev != 0) {
                    try (Cursor c = db.rawQuery("SELECT size,hash FROM snapshot WHERE id=1", null)) {
                        if (!c.moveToFirst() || c.getLong(0) <= 0 || c.getLong(0) > limit) return null;
                        length = c.getInt(0);
                        hash = c.getBlob(1);
                    }
                }
                byte[] body = new byte[length];
                int offset = 0;
                try (Cursor c = db.rawQuery("SELECT n,data FROM parts ORDER BY n", null)) {
                    while (c.moveToNext()) {
                        byte[] part = c.getBlob(1);
                        if (c.getLong(0) != offset / PART || offset >= length ||
                                part.length != Math.min(PART, length - offset)) return null;
                        System.arraycopy(part, 0, body, offset, part.length);
                        offset += part.length;
                    }
                }
                if (offset != length || (rev != 0 && !Arrays.equals(hash, digest(body)))) return null;
                String json = new String(body, StandardCharsets.UTF_8);
                if (rev != 0 && !accepts(json)) return null;
                db.setTransactionSuccessful();
                expected = rev;
                return json;
            } finally { db.endTransaction(); }
        } catch (RuntimeException failure) {
            expected = -1;
            return null;
        }
    }

    synchronized boolean write(String json) {
        if (closed || expected < 0 || json == null || json.length() > limit) return false;
        byte[] body = json.getBytes(StandardCharsets.UTF_8);
        if (body.length > limit || !accepts(json)) return false;
        try (SQLiteDatabase db = open()) {
            db.beginTransaction();
            try {
                if (revision(db) != expected) {
                    expected = -1;
                    return false;
                }
                db.execSQL("DELETE FROM parts");
                for (int i = 0; i < body.length; i += PART) {
                    byte[] part = Arrays.copyOfRange(body, i, Math.min(i + PART, body.length));
                    db.execSQL("INSERT INTO parts(n,data) VALUES(?,?)", new Object[]{i / PART, part});
                }
                db.execSQL("INSERT OR REPLACE INTO snapshot(id,rev,size,hash) VALUES(1,?,?,?)",
                        new Object[]{expected + 1, body.length, digest(body)});
                db.setTransactionSuccessful();
            } finally { db.endTransaction(); }
            expected++;
            return true;
        } catch (RuntimeException failure) { return false; }
    }

    synchronized void close() { closed = true; expected = -1; }
}
