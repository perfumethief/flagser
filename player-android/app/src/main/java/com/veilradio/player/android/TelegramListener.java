package com.veilradio.player.android;

import android.content.ComponentName;
import android.content.Context;
import android.media.MediaMetadata;
import android.media.session.MediaController;
import android.media.session.MediaSessionManager;
import android.media.session.PlaybackState;
import android.service.notification.NotificationListenerService;
import org.json.JSONObject;

public class TelegramListener extends NotificationListenerService {
    static volatile boolean connected;
    @Override public void onListenerConnected() { super.onListenerConnected(); connected = true; }
    @Override public void onListenerDisconnected() { connected = false; super.onListenerDisconnected(); }
    static JSONObject nowPlaying(Context context) {
        JSONObject result = new JSONObject();
        try {
            result.put("connected", connected);
            if (!connected) return result;
            MediaSessionManager manager = (MediaSessionManager) context.getSystemService(Context.MEDIA_SESSION_SERVICE);
            for (MediaController c : manager.getActiveSessions(new ComponentName(context, TelegramListener.class))) {
                String pkg = c.getPackageName();
                if (!(pkg.equals("org.telegram.messenger") || pkg.startsWith("org.telegram.messenger.") || pkg.equals("org.thunderdog.challegram"))) continue;
                PlaybackState state = c.getPlaybackState();
                MediaMetadata m = c.getMetadata();
                if (state == null || state.getState() != PlaybackState.STATE_PLAYING || m == null) continue;
                result.put("title", m.getString(MediaMetadata.METADATA_KEY_TITLE));
                result.put("artist", m.getString(MediaMetadata.METADATA_KEY_ARTIST));
                break;
            }
        } catch (Exception ignored) {}
        return result;
    }
}
