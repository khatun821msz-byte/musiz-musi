package com.musizmusi.app;

import android.content.ContentResolver;
import android.content.ContentUris;
import android.content.ContentValues;
import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;
import android.webkit.JavascriptInterface;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;

/** Functions the web app can call as window.MusizAndroid.* */
final class Bridge {
    private final MainActivity act;

    Bridge(MainActivity a) { act = a; }

    @JavascriptInterface public void openBrowser(String url) { act.runOnUiThread(() -> act.openBrowser(url)); }

    @JavascriptInterface public boolean hasAudioPermission() { return act.hasMusicPermission(); }

    @JavascriptInterface public void requestAudioPermission() { act.runOnUiThread(act::requestMusicPermission); }

    /** All music on the phone, from Android's media library. */
    @JavascriptInterface
    public String scan() {
        JSONArray out = new JSONArray();
        ContentResolver cr = act.getContentResolver();
        boolean q = Build.VERSION.SDK_INT >= 29;
        String[] cols = {
                MediaStore.Audio.Media._ID, MediaStore.Audio.Media.TITLE, MediaStore.Audio.Media.ARTIST,
                MediaStore.Audio.Media.ALBUM, MediaStore.Audio.Media.DURATION, MediaStore.Audio.Media.SIZE,
                MediaStore.Audio.Media.MIME_TYPE, MediaStore.Audio.Media.DATE_ADDED, MediaStore.Audio.Media.DATE_MODIFIED,
                MediaStore.Audio.Media.DISPLAY_NAME, q ? MediaStore.Audio.Media.RELATIVE_PATH : MediaStore.Audio.Media.DATA,
        };
        String where = MediaStore.Audio.Media.IS_MUSIC + " != 0 OR " + MediaStore.Audio.Media.DURATION + " >= 60000";
        try (Cursor c = cr.query(MediaStore.Audio.Media.EXTERNAL_CONTENT_URI, cols, where, null, null)) {
            if (c == null) return "[]";
            while (c.moveToNext()) {
                JSONObject o = new JSONObject();
                String name = c.getString(9);
                String rel = c.getString(10);
                String path;
                if (q) path = (rel == null ? "" : rel) + name;
                else {
                    path = rel == null ? name : rel;
                    String root = Environment.getExternalStorageDirectory().getAbsolutePath() + "/";
                    if (path.startsWith(root)) path = path.substring(root.length());
                }
                if (path.endsWith("/")) path = path.substring(0, path.length() - 1);
                o.put("id", c.getLong(0));
                o.put("title", nz(c.getString(1)));
                o.put("artist", nz(c.getString(2)));
                o.put("album", nz(c.getString(3)));
                o.put("duration", c.getLong(4));
                o.put("size", c.getLong(5));
                o.put("mime", nz(c.getString(6)));
                o.put("added", c.getLong(7));
                o.put("modified", c.getLong(8));
                o.put("name", nz(name));
                o.put("path", path);
                out.put(o);
            }
        } catch (Exception e) {
            return "[]";
        }
        return out.toString();
    }

    private static String nz(String s) { return s == null ? "" : s; }

    /** Lock-screen / notification / Bluetooth controls follow the player state. */
    @JavascriptInterface public void updateSession(String json) { PlaybackService.update(act, json); }

    @JavascriptInterface public void stopSession() { PlaybackService.stop(act); }

    @JavascriptInterface public void keepScreenOn(boolean on) { act.setKeepScreenOn(on); }

    /** Save a file (backup, trimmed audio, playlist export) into Downloads/Musiz Musi. */
    @JavascriptInterface
    public boolean saveFile(String name, String mime, String base64) {
        try {
            byte[] data = Base64.decode(base64, Base64.DEFAULT);
            if (Build.VERSION.SDK_INT >= 29) {
                ContentValues v = new ContentValues();
                v.put(MediaStore.Downloads.DISPLAY_NAME, name);
                v.put(MediaStore.Downloads.MIME_TYPE, mime);
                v.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/Musiz Musi");
                Uri uri = act.getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, v);
                if (uri == null) return false;
                try (OutputStream os = act.getContentResolver().openOutputStream(uri)) { os.write(data); }
            } else {
                File dir = new File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS), "Musiz Musi");
                if (!dir.exists() && !dir.mkdirs()) return false;
                try (FileOutputStream os = new FileOutputStream(new File(dir, name))) { os.write(data); }
            }
            return true;
        } catch (Exception e) {
            return false;
        }
    }

    @JavascriptInterface
    public void share(String text) {
        Intent i = new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, text);
        act.runOnUiThread(() -> act.startActivity(Intent.createChooser(i, "Share song")));
    }

    @JavascriptInterface
    public void shareMedia(String id, String text) {
        Uri uri = ContentUris.withAppendedId(MediaStore.Audio.Media.EXTERNAL_CONTENT_URI, Long.parseLong(id));
        Intent i = new Intent(Intent.ACTION_SEND).setType("audio/*")
                .putExtra(Intent.EXTRA_STREAM, uri).putExtra(Intent.EXTRA_TEXT, text)
                .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        act.runOnUiThread(() -> act.startActivity(Intent.createChooser(i, "Share song")));
    }
}
