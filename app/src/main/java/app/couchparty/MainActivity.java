package app.couchparty;

import android.app.Activity;
import android.graphics.Color;
import android.net.ConnectivityManager;
import android.net.LinkAddress;
import android.net.LinkProperties;
import android.net.Network;
import android.os.Bundle;
import android.view.KeyEvent;
import android.view.WindowManager;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.Inet4Address;

/** The games are tv.html, shown here; phones join through PartyServer. */
public class MainActivity extends Activity {
    private PartyServer server;
    private WebView page;
    private ConnectivityManager network;

    private final ConnectivityManager.NetworkCallback watcher = new ConnectivityManager.NetworkCallback() {
        @Override public void onLinkPropertiesChanged(Network n, LinkProperties p) {
            for (LinkAddress a : p.getLinkAddresses()) {
                if (a.getAddress() instanceof Inet4Address && !a.getAddress().isLoopbackAddress()) { server.setAddress(a.getAddress().getHostAddress()); return; }
            }
        }

        @Override public void onLost(Network n) { server.setAddress(""); }
    };

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        try {
            server = new PartyServer(this::file, 8765);
        } catch (IOException e) {
            Toast.makeText(this, "Couldn't start the games. Restart the TV and try again.", Toast.LENGTH_LONG).show();
            finish();
            return;
        }
        network = getSystemService(ConnectivityManager.class);
        network.registerDefaultNetworkCallback(watcher);
        open();
    }

    private void open() {
        String home = "http://127.0.0.1:" + server.port() + "/";
        page = new WebView(this);
        page.setBackgroundColor(Color.BLACK);
        WebSettings s = page.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setMediaPlaybackRequiresUserGesture(false);
        page.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) { return !r.getUrl().toString().startsWith(home); }

            @Override public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) {
                v.post(() -> { if (!isDestroyed() && v == page) { v.destroy(); open(); } });
                return true;
            }
        });
        setContentView(page);
        page.loadUrl(home + "tv?k=" + server.secret);
        page.requestFocus();
    }

    @Override public boolean dispatchKeyEvent(KeyEvent e) {
        if (e.getKeyCode() != KeyEvent.KEYCODE_BACK || page == null) return super.dispatchKeyEvent(e);
        if (e.getAction() == KeyEvent.ACTION_UP && !e.isCanceled()) {
            page.evaluateJavascript("window.back?back():'exit'", answer -> { if (!"\"stay\"".equals(answer)) finish(); });
        }
        return true;
    }

    @Override protected void onResume() { super.onResume(); if (page != null) page.onResume(); }

    @Override protected void onStop() { if (page != null) page.onPause(); super.onStop(); }

    @Override protected void onDestroy() {
        if (network != null) network.unregisterNetworkCallback(watcher);
        if (page != null) page.destroy();
        if (server != null) server.close();
        super.onDestroy();
    }

    private byte[] file(String name) {
        try (InputStream in = getAssets().open(name)) {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buffer = new byte[16384];
            for (int n; (n = in.read(buffer)) > 0; ) out.write(buffer, 0, n);
            return out.toByteArray();
        } catch (IOException e) {
            return null;
        }
    }
}
