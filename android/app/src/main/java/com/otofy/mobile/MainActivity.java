package com.otofy.mobile;

import android.os.Bundle;
import android.webkit.WebSettings;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    public static final String VISION_PRO_UA =
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.6 Safari/605.1.15 (Apple Vision Pro; visionOS 1.2)";

    @Override
    public void onCreate(Bundle savedInstanceState) {
        // Force JVM-level HTTP requests (HttpURLConnection / CapacitorHttp) to identify as Apple Vision Pro
        System.setProperty("http.agent", VISION_PRO_UA);

        super.onCreate(savedInstanceState);

        // Force Android WebView to identify as Apple Vision Pro and allow media playback without gesture
        if (bridge != null && bridge.getWebView() != null) {
            WebSettings settings = bridge.getWebView().getSettings();
            settings.setUserAgentString(VISION_PRO_UA);
            settings.setMediaPlaybackRequiresUserGesture(false);
            settings.setDomStorageEnabled(true);
            settings.setDatabaseEnabled(true);
        }
    }
}
