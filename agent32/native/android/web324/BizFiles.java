package app.mango.bridge;

import java.io.*;
import java.util.Base64;
import java.util.Locale;

/** Only packaged relative paths. No percent-decoding, filesystem URLs or arbitrary origins. */
final class BizFiles {
    static final String ROOT = "https://business.mango.invalid/";
    static final String PAGE = ROOT + "index.html";
    static final int MAX = 24 * 1024 * 1024;

    static String route(String url, String method, boolean document) {
        if (!"GET".equals(method) || !url.startsWith(ROOT) || url.length() > 2048) return null;
        int q = url.indexOf('?');
        String path = url.substring(ROOT.length(), q < 0 ? url.length() : q);
        if (document) return "index.html".equals(path) ? path : null;
        if (path.isEmpty() || path.length() > 380) return null;
        for (String segment : path.split("/", -1))
            if (!segment.matches("[A-Za-z0-9_][-A-Za-z0-9._+]{0,139}")) return null;
        return "text/html".equals(mime(path)) ? null : path;
    }

    static String mime(String name) {
        int dot = name.lastIndexOf('.');
        String ext = dot >= 0 ? name.substring(dot+1).toLowerCase(Locale.ROOT) : "";
        switch (ext) {
            case "html": case "htm": return "text/html";
            case "mjs": case "js": return "text/javascript";
            case "css": return "text/css";
            case "json": return "application/json";
            case "xml": return "application/xml";
            case "txt": return "text/plain";
            case "md": return "text/markdown";
            case "csv": return "text/csv";
            case "wasm": return "application/wasm";
            case "jpg": case "jpeg": return "image/jpeg";
            case "png": return "image/png";
            case "webp": return "image/webp";
            case "webm": return "video/webm";
            case "mp4": return "video/mp4";
            case "svg": return "image/svg+xml";
            case "ttf": return "font/ttf";
            case "woff": return "font/woff";
            case "woff2": return "font/woff2";
            case "zip": return "application/zip";
            case "pdf": return "application/pdf";
            case "docx": return "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
            case "xlsx": return "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
            case "pptx": return "application/vnd.openxmlformats-officedocument.presentationml.presentation";
            default: return "application/octet-stream";
        }
    }

    static String name(String raw) {
        if (raw == null || raw.isEmpty()) return "Mango-document.bin";
        String safe = raw.replaceAll("[^\\p{L}\\p{N} _().-]", "_").trim();
        String ext = safe.contains(".") ? safe.substring(safe.lastIndexOf('.')+1).toLowerCase(Locale.ROOT) : "";
        if (!ext.matches("json|xml|csv|txt|md|pdf|xlsx|docx|pptx|zip|png|jpe?g|webp|webm|mp4|html")) return "Mango-document.bin";
        String prefix = safe.substring(0, safe.lastIndexOf('.')).replaceAll("^[. ]+", "");
        if (prefix.isEmpty() || prefix.length() > 75) prefix = "Mango-document";
        return prefix + "." + ext;
    }

    // A single extra decoded copy of a 24 MiB file would put older devices under pressure.
    static void decode(String encoded, OutputStream out) throws IOException {
        if (encoded == null || encoded.isEmpty() || encoded.length() > MAX / 3 * 4 || encoded.length() % 4 != 0)
            throw new IOException("Invalid length");
        int pad = encoded.indexOf('=');
        if (pad >= 0 && pad < encoded.length()-2) throw new IOException("Invalid padding");
        Base64.Decoder decoder = Base64.getDecoder();
        for (int i = 0; i < encoded.length(); i += 65536)
            out.write(decoder.decode(encoded.substring(i, Math.min(i + 65536, encoded.length()))));
    }
}
