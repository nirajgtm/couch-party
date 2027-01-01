package app.couchparty;

import java.io.BufferedInputStream;
import java.io.ByteArrayOutputStream;
import java.io.DataInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.util.Base64;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.BlockingQueue;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicInteger;

/**
 * The TV's own small web server. It gives phones their page and passes messages between them and the game,
 * which runs in the TV's page; it knows nothing of the games. Only the TV's page has the secret that makes it
 * the host. Anyone on the home network may join as a phone; the rest of the internet, and other websites, may not. No Android in here, so that it can be tested on a computer.
 */
final class PartyServer {
    /** Gives a file of the app, or null. */
    interface Files { byte[] read(String name) throws IOException; }

    private static final int MAX_MESSAGE = 64 * 1024, MAX_PHONES = 24, MAX_OPEN = 80;

    final String secret;
    private final Files files;
    private final ServerSocket socket = new ServerSocket();
    private final Map<Integer, Peer> phones = new ConcurrentHashMap<>();
    private final AtomicInteger lastId = new AtomicInteger(), open = new AtomicInteger();
    private volatile Peer host;
    private volatile String address = "";

    PartyServer(Files files, int port) throws IOException {
        this.files = files;
        SecureRandom random = new SecureRandom();
        byte[] key = new byte[18];
        random.nextBytes(key);
        secret = Base64.getUrlEncoder().withoutPadding().encodeToString(key);
        socket.setReuseAddress(true);
        try {
            socket.bind(new InetSocketAddress(port));
        } catch (IOException taken) {
            socket.bind(new InetSocketAddress(0));
        }
        start("party-accept", () -> {
            while (!socket.isClosed()) {
                try {
                    Socket s = socket.accept();
                    if (open.get() >= MAX_OPEN) { s.close(); continue; }
                    open.incrementAndGet();
                    start("party-peer", () -> { try { serve(s); } finally { open.decrementAndGet(); } });
                } catch (IOException e) {
                    // Closed, or a connection that didn't last.
                }
            }
        });
    }

    int port() { return socket.getLocalPort(); }

    /** The TV's address in the home network, or "" while it has none. */
    void setAddress(String ip) {
        address = ip == null ? "" : ip;
        Peer h = host;
        if (h != null) h.send(hello());
    }

    private String link() { return "http://" + address + ":" + port() + "/"; }

    private String hello() {
        return "{\"t\":\"hello\",\"address\":\"" + (address.isEmpty() ? "" : address + ":" + port()) + "\"}";
    }

    void close() {
        try { socket.close(); } catch (IOException ignored) { /* closing anyway */ }
        Peer h = host;
        if (h != null) h.close();
        for (Peer p : phones.values()) p.close();
    }

    private static void start(String name, Runnable work) {
        Thread t = new Thread(work, name);
        t.setDaemon(true);
        t.start();
    }

    // HTTP

    private void serve(Socket s) {
        try (s) {
            s.setTcpNoDelay(true);
            s.setSoTimeout(15_000);
            InputStream in = new BufferedInputStream(s.getInputStream());
            String[] first = line(in).split(" ");
            Map<String, String> headers = new HashMap<>();
            for (String l; !(l = line(in)).isEmpty() && headers.size() < 60; ) {
                int colon = l.indexOf(':');
                if (colon > 0) headers.put(l.substring(0, colon).trim().toLowerCase(Locale.ROOT), l.substring(colon + 1).trim());
            }
            if (first.length < 2 || !first[0].equals("GET")) { reply(s, 405, "text/plain", new byte[0]); return; }
            int mark = first[1].indexOf('?');
            String path = mark < 0 ? first[1] : first[1].substring(0, mark), query = mark < 0 ? "" : first[1].substring(mark + 1);
            boolean trusted = ("&" + query + "&").contains("&k=" + secret + "&");
            if ("websocket".equalsIgnoreCase(headers.get("upgrade"))) {
                // Only pages of this server may connect, not some website open in a phone's browser.
                boolean own = ("http://" + headers.get("host")).equalsIgnoreCase(headers.get("origin"));
                boolean asHost = path.equals("/host") && trusted;
                boolean asPhone = path.equals("/play") && nearby(s.getInetAddress()) && String.valueOf(headers.get("host")).matches("[0-9.]+(:[0-9]+)?");
                if (!own || headers.get("sec-websocket-key") == null || !(asHost || asPhone)) { reply(s, 403, "text/plain", new byte[0]); return; }
                talk(s, in, headers.get("sec-websocket-key"), asHost);
                return;
            }
            String name = path.equals("/") ? "phone.html" : path.equals("/tv") ? "tv.html" : path.substring(1);
            if (path.equals("/qr.svg") && trusted) { reply(s, 200, "image/svg+xml", Qr.svg(link()).getBytes(StandardCharsets.UTF_8)); return; }
            byte[] file = name.matches("[a-z0-9_]+\\.(html|js|css|ttf)") && (!path.equals("/tv") || trusted) ? files.read(name) : null;
            if (file == null) { reply(s, 404, "text/plain", "Not here".getBytes(StandardCharsets.UTF_8)); return; }
            reply(s, 200, name.endsWith("html") ? "text/html; charset=utf-8" : name.endsWith("js") ? "text/javascript; charset=utf-8"
                : name.endsWith("css") ? "text/css; charset=utf-8" : "font/ttf", file);
        } catch (IOException | RuntimeException e) {
            // That connection is over; the others go on.
        }
    }

    /** On the same network. The address in the Host header is checked to be a number as well, so that no website can pose as this one. */
    private static boolean nearby(InetAddress a) { return a.isSiteLocalAddress() || a.isLoopbackAddress() || a.isLinkLocalAddress(); }

    private static String line(InputStream in) throws IOException {
        StringBuilder b = new StringBuilder();
        for (int c; (c = in.read()) != '\n'; ) {
            if (c < 0 || b.length() > 8192) throw new IOException();
            if (c != '\r') b.append((char) c);
        }
        return b.toString();
    }

    private static void reply(Socket s, int status, String type, byte[] body) throws IOException {
        OutputStream out = s.getOutputStream();
        out.write(("HTTP/1.1 " + status + " " + (status == 200 ? "OK" : "No") + "\r\nContent-Type: " + type + "\r\nContent-Length: " + body.length
            + "\r\nCache-Control: " + (type.equals("font/ttf") ? "max-age=86400" : "no-store")
            + "\r\nX-Content-Type-Options: nosniff\r\nReferrer-Policy: no-referrer\r\nConnection: close\r\n\r\n").getBytes(StandardCharsets.US_ASCII));
        out.write(body);
        out.flush();
    }

    // WebSocket

    private final class Peer {
        final Socket socket;
        private final BlockingQueue<byte[]> queue = new ArrayBlockingQueue<>(400);

        Peer(Socket s) {
            socket = s;
            // A thread of its own, so that one slow phone never holds up the rest.
            start("party-writer", () -> {
                try {
                    OutputStream out = s.getOutputStream();
                    while (!s.isClosed()) { out.write(queue.take()); out.flush(); }
                } catch (IOException | InterruptedException e) {
                    close();
                }
            });
        }

        void send(String text) { frame(1, text.getBytes(StandardCharsets.UTF_8)); }

        void frame(int kind, byte[] data) {
            int n = data.length, head = n < 126 ? 2 : n < 65536 ? 4 : 10;
            byte[] f = new byte[head + n];
            f[0] = (byte) (0x80 | kind);
            f[1] = (byte) (head == 2 ? n : head == 4 ? 126 : 127);
            for (int i = 2; i < head; i++) f[i] = (byte) ((long) n >> (8 * (head - 1 - i)));
            System.arraycopy(data, 0, f, head, n);
            if (!queue.offer(f)) close();
        }

        void close() {
            try { socket.close(); } catch (IOException ignored) { /* closing anyway */ }
            // Wakes the writer, which then ends.
            queue.clear();
            queue.offer(new byte[0]);
        }
    }

    private void talk(Socket s, InputStream in, String key, boolean asHost) throws IOException {
        if (!asHost && phones.size() >= MAX_PHONES) { reply(s, 503, "text/plain", new byte[0]); return; }
        String accept;
        try {
            accept = Base64.getEncoder().encodeToString(MessageDigest.getInstance("SHA-1")
                .digest((key + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11").getBytes(StandardCharsets.US_ASCII)));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
        s.getOutputStream().write(("HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: " + accept + "\r\n\r\n")
            .getBytes(StandardCharsets.US_ASCII));
        // Pages say something every few seconds; one that is silent for longer is gone.
        s.setSoTimeout(asHost ? 0 : 20_000);
        Peer me = new Peer(s);
        int id = lastId.incrementAndGet();
        if (asHost) {
            Peer old = host;
            host = me;
            if (old != null) old.close();
            me.send(hello());
            // A new TV page knows nobody: the phones come back by themselves and say who they are.
            for (Peer p : phones.values()) p.close();
        } else {
            phones.put(id, me);
            toHost("{\"t\":\"open\",\"c\":" + id + "}");
        }
        try {
            DataInputStream data = new DataInputStream(in);
            ByteArrayOutputStream whole = new ByteArrayOutputStream();
            while (true) {
                int b0 = data.readUnsignedByte(), b1 = data.readUnsignedByte(), kind = b0 & 15;
                long n = b1 & 127;
                if (n == 126) n = data.readUnsignedShort(); else if (n == 127) n = data.readLong();
                // A browser always masks what it sends.
                if ((b1 & 128) == 0 || n < 0 || n + whole.size() > MAX_MESSAGE) return;
                byte[] mask = new byte[4], body = new byte[(int) n];
                data.readFully(mask);
                data.readFully(body);
                for (int i = 0; i < body.length; i++) body[i] ^= mask[i & 3];
                if (kind == 8) return;
                if (kind == 9) { me.frame(10, body); continue; }
                if (kind == 10) continue;
                whole.write(body);
                if ((b0 & 128) == 0) continue;
                String text = whole.toString("UTF-8");
                whole.reset();
                if (asHost) fromHost(text); else if (!text.equals("-")) toHost(id + " " + text);
            }
        } finally {
            me.close();
            if (asHost) { if (host == me) host = null; } else {
                phones.remove(id);
                toHost("{\"t\":\"close\",\"c\":" + id + "}");
            }
        }
    }

    private void toHost(String text) {
        Peer h = host;
        if (h != null) h.send(text);
    }

    /** "12 {…}" goes to phone 12. */
    private void fromHost(String text) {
        int space = text.indexOf(' ');
        if (space < 1) return;
        try {
            Peer p = phones.get(Integer.parseInt(text.substring(0, space)));
            if (p != null) p.send(text.substring(space + 1));
        } catch (NumberFormatException e) {
            // Not addressed to a phone.
        }
    }
}
