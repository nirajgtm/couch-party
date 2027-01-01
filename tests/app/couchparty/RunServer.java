package app.couchparty;

import java.nio.file.Files;
import java.nio.file.Path;

/** Runs the TV's server on a computer, for tests/play.js. */
public class RunServer {
    public static void main(String[] args) throws Exception {
        PartyServer s = new PartyServer(name -> Files.exists(Path.of(args[0], name)) ? Files.readAllBytes(Path.of(args[0], name)) : null, 0);
        s.setAddress("127.0.0.1");
        System.out.println(s.port() + " " + s.secret);
        Thread.sleep(Long.MAX_VALUE);
    }
}
