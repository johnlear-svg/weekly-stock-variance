# Starting Cellar Book on this Mac

You need Node.js 22, already installed. You do not need Xcode, Homebrew, Git or Docker.

1. Unpack the folder. A sensible place is your Desktop, so you end up with a folder called `cellar-book`.
2. Open Terminal (search for Terminal in Spotlight).
3. Go into the folder. If it is on the Desktop:

```
cd ~/Desktop/cellar-book
```

4. Install the pieces, once. This needs the internet and takes a few minutes:

```
npm ci
```

5. Start Cellar Book:

```
npm start
```

The first start prepares the app, which takes about a minute. After that it is quicker. Leave the Terminal window open while you use it. Press Control-C in that window when you want to stop.

6. On this Mac, open Safari or Chrome at:

http://127.0.0.1:3847

The first time anyone opens it locally, the demo pubs are filled in. Public demo mode is on by default — open http://127.0.0.1:3847 with no login (Luna Springs Demo, browse-only on the shared sample).

Optional password accounts (local only, password `cellar`) still exist if you turn demo mode off with `PUBLIC_DEMO=0`:

- Eleanor Hart, owner: eleanor@thecrown.example
- Dan at the Crown: dan@thecrown.example
- Priya at the Harbour Rooms: priya@theharbour.example
- Michael at Luna Springs Demo: michael@lunasprings.example (10 fake weeks, real product names)

To use it from a phone, the phone must be on the same Wi-Fi as the Mac. When you run `npm start`, Terminal prints an address like `http://192.168.1.20:3847`. Type that into the phone’s browser. If the Mac asks whether to allow incoming connections, choose Allow.

Local data uses in-memory PGlite unless you set `DATABASE_URL`. For a shared host you must set `SESSION_SECRET`.
