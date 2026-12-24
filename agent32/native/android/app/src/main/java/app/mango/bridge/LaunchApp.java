package app.mango.bridge;
import org.mango.controldeck.R;

/** Only fixed identifiers cross the bridge. Android package names are chosen locally. */
enum LaunchApp {
    YOUTUBE("youtube", "YouTube", "com.google.android.youtube"),
    YTMUSIC("ytmusic", "YouTube Music", "com.google.android.apps.youtube.music"),
    TELEGRAM("telegram", "Telegram", "org.telegram.messenger"),
    WHATSAPP("whatsapp", "WhatsApp", "com.whatsapp"),
    PHOTOS("photos", "Google Фото", "com.google.android.apps.photos"),
    MAPS("maps", "Google Карты", "com.google.android.apps.maps"),
    CHROME("chrome", "Chrome", "com.android.chrome"),
    FIREFOX("firefox", "Firefox", "org.mozilla.firefox"),
    GMAIL("gmail", "Gmail", "com.google.android.gm"),
    SPOTIFY("spotify", "Spotify", "com.spotify.music"),
    VLC("vlc", "VLC", "org.videolan.vlc"),
    PLAYSTORE("playstore", "Google Play", "com.android.vending");

    final String id, title, packageName;
    LaunchApp(String id, String title, String packageName) {
        this.id=id;
        this.title=title;
        this.packageName=packageName;
    }

    static LaunchApp find(String id) {
        for (LaunchApp app : values()) if (app.id.equals(id)) return app;
        return null;
    }
}
