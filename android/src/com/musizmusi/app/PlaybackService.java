package com.musizmusi.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.ServiceInfo;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.drawable.Icon;
import android.media.AudioAttributes;
import android.media.AudioFocusRequest;
import android.media.AudioManager;
import android.media.MediaMetadata;
import android.media.session.MediaSession;
import android.media.session.PlaybackState;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.util.Base64;

import org.json.JSONObject;

/**
 * Keeps Musiz Musi alive in the background and drives the media notification,
 * lock-screen controls, headphone / Bluetooth buttons and audio focus.
 * The actual audio plays in the app's WebView.
 */
public class PlaybackService extends Service {
    private static final String CH = "playback";
    private static final int NID = 7;
    private static PlaybackService inst;
    private static final Handler main = new Handler(Looper.getMainLooper());

    private MediaSession session;
    private AudioManager audio;
    private AudioFocusRequest focusReq;
    private PowerManager.WakeLock wake;
    private boolean playing, hasFocus, pausedByFocus, noisyRegistered, foreground;
    private String title = "Musiz Musi", artist = "", sub = "", artKey = "";
    private Bitmap art;

    /* ---------- called from the web app ---------- */
    static void update(Context c, String json) {
        main.post(() -> {
            if (inst != null) { inst.apply(json); return; }
            try {
                boolean play = new JSONObject(json).optBoolean("playing");
                if (!play) return; // nothing to show until music actually plays
                Intent i = new Intent(c, PlaybackService.class).putExtra("json", json);
                if (Build.VERSION.SDK_INT >= 26) c.startForegroundService(i); else c.startService(i);
            } catch (Exception ignored) { }
        });
    }

    static void stop(Context c) {
        main.post(() -> { if (inst != null) inst.shutdown(); });
    }

    /* ---------- lifecycle ---------- */
    @Override
    public void onCreate() {
        super.onCreate();
        inst = this;
        audio = (AudioManager) getSystemService(AUDIO_SERVICE);
        NotificationManager nm = getSystemService(NotificationManager.class);
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationChannel ch = new NotificationChannel(CH, "Music playback", NotificationManager.IMPORTANCE_LOW);
            ch.setShowBadge(false);
            ch.setDescription("Player controls while music plays");
            nm.createNotificationChannel(ch);
        }
        session = new MediaSession(this, "MusizMusi");
        session.setCallback(new MediaSession.Callback() {
            @Override public void onPlay() { MainActivity.sendAction("play", 0); }
            @Override public void onPause() { MainActivity.sendAction("pause", 0); }
            @Override public void onSkipToNext() { MainActivity.sendAction("next", 0); }
            @Override public void onSkipToPrevious() { MainActivity.sendAction("prev", 0); }
            @Override public void onSeekTo(long pos) { MainActivity.sendAction("seek", pos); }
            @Override public void onStop() { MainActivity.sendAction("pause", 0); }
        });
        session.setActive(true);
        PowerManager pm = (PowerManager) getSystemService(POWER_SERVICE);
        wake = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "MusizMusi:playback");
        wake.setReferenceCounted(false);
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        String a = intent == null ? null : intent.getAction();
        if (a == null) {
            String json = intent == null ? null : intent.getStringExtra("json");
            // must call startForeground quickly after startForegroundService
            goForeground(buildNotification());
            if (json != null) apply(json);
        } else if (a.equals("PREV")) MainActivity.sendAction("prev", 0);
        else if (a.equals("TOGGLE")) MainActivity.sendAction("toggle", 0);
        else if (a.equals("NEXT")) MainActivity.sendAction("next", 0);
        else if (a.equals("CLOSE")) { MainActivity.sendAction("pause", 0); shutdown(); }
        return START_NOT_STICKY;
    }

    @Override public IBinder onBind(Intent intent) { return null; }

    @Override
    public void onDestroy() {
        releaseFocus();
        if (noisyRegistered) { try { unregisterReceiver(noisy); } catch (Exception ignored) { } noisyRegistered = false; }
        if (wake.isHeld()) wake.release();
        session.setActive(false);
        session.release();
        if (inst == this) inst = null;
        super.onDestroy();
    }

    private void shutdown() {
        if (Build.VERSION.SDK_INT >= 24) stopForeground(STOP_FOREGROUND_REMOVE);
        getSystemService(NotificationManager.class).cancel(NID);
        stopSelf();
    }

    /* ---------- state from the web app ---------- */
    private void apply(String json) {
        try {
            JSONObject o = new JSONObject(json);
            boolean wasPlaying = playing;
            playing = o.optBoolean("playing");
            title = o.optString("title", "Musiz Musi");
            artist = o.optString("artist", "");
            sub = o.optString("sub", "");
            long pos = o.optLong("pos"), dur = o.optLong("dur");
            float speed = (float) o.optDouble("speed", 1);
            String key = o.optString("artKey", "");
            if (!key.equals(artKey)) {
                artKey = key;
                art = null;
                String data = o.optString("art", "");
                int comma = data.indexOf(',');
                if (comma > 0) {
                    byte[] b = Base64.decode(data.substring(comma + 1), Base64.DEFAULT);
                    art = BitmapFactory.decodeByteArray(b, 0, b.length);
                }
                if (art == null) art = BitmapFactory.decodeResource(getResources(), R.mipmap.ic_launcher);
            }
            MediaMetadata.Builder m = new MediaMetadata.Builder()
                    .putString(MediaMetadata.METADATA_KEY_TITLE, title)
                    .putString(MediaMetadata.METADATA_KEY_ARTIST, artist)
                    .putString(MediaMetadata.METADATA_KEY_ALBUM, o.optString("album", ""))
                    .putLong(MediaMetadata.METADATA_KEY_DURATION, dur);
            if (art != null) m.putBitmap(MediaMetadata.METADATA_KEY_ALBUM_ART, art);
            session.setMetadata(m.build());
            session.setPlaybackState(new PlaybackState.Builder()
                    .setActions(PlaybackState.ACTION_PLAY | PlaybackState.ACTION_PAUSE | PlaybackState.ACTION_PLAY_PAUSE
                            | PlaybackState.ACTION_SKIP_TO_NEXT | PlaybackState.ACTION_SKIP_TO_PREVIOUS
                            | PlaybackState.ACTION_SEEK_TO | PlaybackState.ACTION_STOP)
                    .setState(playing ? PlaybackState.STATE_PLAYING : PlaybackState.STATE_PAUSED, pos, playing ? speed : 0f)
                    .build());

            if (playing) {
                if (!hasFocus) requestFocus();
                pausedByFocus = false;
                if (!wake.isHeld()) wake.acquire();
                if (!noisyRegistered) {
                    registerReceiver(noisy, new IntentFilter(AudioManager.ACTION_AUDIO_BECOMING_NOISY));
                    noisyRegistered = true;
                }
            } else {
                if (wake.isHeld()) wake.release();
            }
            Notification n = buildNotification();
            if (playing) goForeground(n);
            else {
                if (foreground && Build.VERSION.SDK_INT >= 24) { stopForeground(STOP_FOREGROUND_DETACH); foreground = false; }
                getSystemService(NotificationManager.class).notify(NID, n);
            }
            if (wasPlaying != playing && !playing && !pausedByFocus) { /* user paused; keep focus so we resume cleanly */ }
        } catch (Exception ignored) { }
    }

    private void goForeground(Notification n) {
        if (Build.VERSION.SDK_INT >= 29) startForeground(NID, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
        else startForeground(NID, n);
        foreground = true;
    }

    private PendingIntent action(String a, int code) {
        Intent i = new Intent(this, PlaybackService.class).setAction(a);
        return PendingIntent.getService(this, code, i, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    private Notification buildNotification() {
        Notification.Builder b = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(this, CH) : new Notification.Builder(this);
        Intent open = new Intent(this, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP);
        b.setSmallIcon(R.drawable.ic_notif)
                .setContentTitle(title)
                .setContentText(artist)
                .setSubText(sub)
                .setLargeIcon(art)
                .setContentIntent(PendingIntent.getActivity(this, 0, open, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT))
                .setDeleteIntent(action("CLOSE", 4))
                .setVisibility(Notification.VISIBILITY_PUBLIC)
                .setShowWhen(false)
                .setOngoing(playing)
                .setColor(0xFFA855F7)
                .addAction(new Notification.Action.Builder(Icon.createWithResource(this, R.drawable.ic_prev), "Previous", action("PREV", 1)).build())
                .addAction(new Notification.Action.Builder(Icon.createWithResource(this, playing ? R.drawable.ic_pause : R.drawable.ic_play), playing ? "Pause" : "Play", action("TOGGLE", 2)).build())
                .addAction(new Notification.Action.Builder(Icon.createWithResource(this, R.drawable.ic_next), "Next", action("NEXT", 3)).build())
                .setStyle(new Notification.MediaStyle().setMediaSession(session.getSessionToken()).setShowActionsInCompactView(0, 1, 2));
        if (Build.VERSION.SDK_INT >= 31) b.setForegroundServiceBehavior(Notification.FOREGROUND_SERVICE_IMMEDIATE);
        return b.build();
    }

    /* ---------- audio focus & headphones ---------- */
    private final AudioManager.OnAudioFocusChangeListener focusListener = change -> {
        if (change == AudioManager.AUDIOFOCUS_LOSS) {
            hasFocus = false;
            MainActivity.sendAction("pause", 0);
        } else if (change == AudioManager.AUDIOFOCUS_LOSS_TRANSIENT) {
            if (playing) { pausedByFocus = true; MainActivity.sendAction("pause", 0); }
        } else if (change == AudioManager.AUDIOFOCUS_GAIN) {
            hasFocus = true;
            if (pausedByFocus) { pausedByFocus = false; MainActivity.sendAction("play", 0); }
        }
    };

    private void requestFocus() {
        int r;
        if (Build.VERSION.SDK_INT >= 26) {
            focusReq = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN)
                    .setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA).setContentType(AudioAttributes.CONTENT_TYPE_MUSIC).build())
                    .setOnAudioFocusChangeListener(focusListener)
                    .setWillPauseWhenDucked(false)
                    .build();
            r = audio.requestAudioFocus(focusReq);
        } else {
            r = audio.requestAudioFocus(focusListener, AudioManager.STREAM_MUSIC, AudioManager.AUDIOFOCUS_GAIN);
        }
        hasFocus = r == AudioManager.AUDIOFOCUS_REQUEST_GRANTED;
    }

    private void releaseFocus() {
        if (Build.VERSION.SDK_INT >= 26) { if (focusReq != null) audio.abandonAudioFocusRequest(focusReq); }
        else audio.abandonAudioFocus(focusListener);
        hasFocus = false;
    }

    /** Headphones unplugged / Bluetooth disconnected: pause. */
    private final BroadcastReceiver noisy = new BroadcastReceiver() {
        @Override public void onReceive(Context c, Intent i) {
            if (AudioManager.ACTION_AUDIO_BECOMING_NOISY.equals(i.getAction())) MainActivity.sendAction("pause", 0);
        }
    };
}
