# Couch Party

Party games for an Android TV. Everyone scans a QR code, and their phone's browser becomes the controller: nothing to install on the phones.

**14 party games, plus Kids Games:** six simple games played with just the TV remote, no phone needed (Rocket Dodge, Sky Hop, Snake Snacks, Brick Bounce, Memory Match, Stack Tower).

**Party games:** Sketch It, Bluff, Quiz Rush, Light Trails, Bad Answers (adults only), Pressure Cooker, Teen Patti (play chips only), Colour Clash, Higher or Lower, Bank It, Tambola, Emoji Films, Same Brain and Odd One Out.

## How it works

- `app/src/main/java`: a small web server on the TV (port 8765) that serves the pages and passes messages between the TV and the phones. Only phones on the local network can join.
- `app/src/main/assets`: `tv.html`, `tv.js`, `games.js` and `kids.js` (the remote-only kids games) are what the TV shows, and hold the rules. `phone.html` and `phone.js` are the controller.
- `questions`: the questions, facts, words and cards. `node questions/build.js` puts them together into `app/src/main/assets/content.js`.
- `tests`: simulated phones that play every game to the end, and a check of the phone layouts.

## Build

Needs JDK 21 and the Android SDK.

    ./gradlew assembleDebug
    adb install -r app/build/outputs/apk/debug/app-debug.apk
