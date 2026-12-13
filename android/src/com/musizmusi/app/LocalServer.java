package com.musizmusi.app;

import android.content.ContentResolver;
import android.content.ContentUris;
import android.content.Context;
import android.content.res.AssetFileDescriptor;
import android.net.Uri;
import android.provider.MediaStore;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;

import java.io.ByteArrayInputStream;
import java.io.FileInputStream;
import java.io.FilterInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.HashMap;
import java.util.Map;

/**
 * Serves the app from assets/www and the phone's songs from MediaStore at
 * https://appassets.androidplatform.net/ so the page and the audio share one origin
 * (needed for the equalizer / visualizer, which use Web Audio).
 */
final class LocalServer {
    private LocalServer() { }

    static WebResourceResponse handle(Context ctx, WebResourceRequest req) {
        Uri u = req.getUrl();
        if (!MainActivity.HOST.equals(u.getHost())) return null;
        String path = u.getPath();
        if (path == null || path.equals("/") || path.isEmpty()) path = "/index.html";
        try {
            if (path.startsWith("/media/")) {
                long id = Long.parseLong(path.substring(7));
                return media(ctx, id, req.getRequestHeaders());
            }
            InputStream in = ctx.getAssets().open("www" + path);
            Map<String, String> h = new HashMap<>();
            h.put("Cache-Control", "no-cache");
            return new WebResourceResponse(mime(path), null, 200, "OK", h, in);
        } catch (Exception e) {
            return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", new HashMap<>(),
                    new ByteArrayInputStream(new byte[0]));
        }
    }

    private static WebResourceResponse media(Context ctx, long id, Map<String, String> headers) throws IOException {
        ContentResolver cr = ctx.getContentResolver();
        Uri uri = ContentUris.withAppendedId(MediaStore.Audio.Media.EXTERNAL_CONTENT_URI, id);
        AssetFileDescriptor afd = cr.openAssetFileDescriptor(uri, "r");
        if (afd == null) throw new IOException("not found");
        long size = afd.getLength();
        if (size < 0) size = afd.getParcelFileDescriptor().getStatSize();
        String mime = cr.getType(uri);
        if (mime == null) mime = "audio/mpeg";

        String range = null;
        if (headers != null) for (Map.Entry<String, String> e : headers.entrySet())
            if ("range".equalsIgnoreCase(e.getKey())) range = e.getValue();

        Map<String, String> h = new HashMap<>();
        h.put("Accept-Ranges", "bytes");
        h.put("Cache-Control", "no-store");
        h.put("Access-Control-Allow-Origin", "*");

        FileInputStream in = afd.createInputStream();
        if (range != null && range.startsWith("bytes=") && size > 0) {
            String[] p = range.substring(6).split(",")[0].trim().split("-", -1);
            long start, end;
            if (p[0].isEmpty()) { // suffix range: last N bytes
                long n = Long.parseLong(p[1]);
                start = Math.max(0, size - n); end = size - 1;
            } else {
                start = Long.parseLong(p[0]);
                end = (p.length > 1 && !p[1].isEmpty()) ? Long.parseLong(p[1]) : size - 1;
            }
            end = Math.min(end, size - 1);
            if (start > end || start >= size) {
                in.close();
                h.put("Content-Range", "bytes */" + size);
                return new WebResourceResponse(mime, null, 416, "Range Not Satisfiable", h, new ByteArrayInputStream(new byte[0]));
            }
            in.getChannel().position(afd.getStartOffset() + start);
            long len = end - start + 1;
            h.put("Content-Range", "bytes " + start + "-" + end + "/" + size);
            h.put("Content-Length", String.valueOf(len));
            return new WebResourceResponse(mime, null, 206, "Partial Content", h, new Limited(in, len));
        }
        if (afd.getStartOffset() > 0) in.getChannel().position(afd.getStartOffset());
        if (size > 0) h.put("Content-Length", String.valueOf(size));
        return new WebResourceResponse(mime, null, 200, "OK", h, size > 0 ? new Limited(in, size) : in);
    }

    /** InputStream that stops after a fixed number of bytes. */
    private static final class Limited extends FilterInputStream {
        private long left;
        Limited(InputStream in, long n) { super(in); left = n; }
        @Override public int read() throws IOException {
            if (left <= 0) return -1;
            int b = super.read();
            if (b >= 0) left--;
            return b;
        }
        @Override public int read(byte[] b, int off, int len) throws IOException {
            if (left <= 0) return -1;
            int n = super.read(b, off, (int) Math.min(len, left));
            if (n > 0) left -= n;
            return n;
        }
        @Override public int available() throws IOException { return (int) Math.min(super.available(), left); }
    }

    private static String mime(String path) {
        String p = path.toLowerCase();
        if (p.endsWith(".html")) return "text/html";
        if (p.endsWith(".js")) return "text/javascript";
        if (p.endsWith(".css")) return "text/css";
        if (p.endsWith(".svg")) return "image/svg+xml";
        if (p.endsWith(".png")) return "image/png";
        if (p.endsWith(".json") || p.endsWith(".webmanifest")) return "application/json";
        return "application/octet-stream";
    }
}
