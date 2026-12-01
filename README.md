# Cellar Book

Cellar Book is a weekly stock book for a pub, bar or hotel. A manager counts the shelves once a week, brings in the till’s product sales file, and sees where the stock does not match the paperwork. The owner can look across venues and back through previous weeks.

Money is in pounds. Dates are written day/month/year. Weeks end on a Sunday.

## Try the demo

On a Mac with Node.js 22 and nothing else, follow [START.md](START.md): `npm ci`, then `npm start`.

```bash
npm install
npm run dev
```

Open http://127.0.0.1:3847 and sign in. The password for every demo account is `cellar`.

| Who | Email | What they see |
| --- | --- | --- |
| Eleanor Hart, owner | eleanor@thecrown.example | All venues |
| Dan Okonkwo, manager | dan@thecrown.example | The Crown & Anchor |
| Priya Shah, manager | priya@theharbour.example | The Harbour Rooms |
| Michael Scott, manager | michael@lunasprings.example | Luna Springs Demo (10 fake weeks, real product names) |

The Crown already has eight submitted weeks. They are invented, but the gaps are deliberate:

- Gordon’s gin is short by about 8% every week (long pours).
- Grey Goose is short every week by more than pouring explains.
- House Picpoul is over by the same share every week, because the recipe says 250 ml and the bar pours 175 ml.
- Peroni is short one week by exactly the case that was booked in.
- Famous Grouse is over one week because a delivery was counted and never entered.
- House Malbec is short one week and over by the same amount the next week (a miscount).
- Camden Hells and Guinness swap 18 pints in one week (the wrong till button).
- Ribeye is short on the weeks wastage was not written down.
- Prosecco sales climb through the autumn, and the gap widens on the busiest week.
- Coca-Cola balances.

The week ending 22/11/2026 is still open. Opening stock and some deliveries are already there. To finish it:

1. Open **Count**.
2. Either type the closing counts, or upload `public/samples/crown-counts.csv`.
3. Open **Till report** and upload `public/samples/product-sales-cru2-09.xlsx` (or the CSV next to it). Confirm the columns. Import.
4. Open **Variance**. The same kinds of gaps should appear.

The sample spreadsheet is laid out like a till export called “Product Sales”: a title, a site code (`CRU2`), a week number, then the column headings. Cellar Book skips those title rows and asks you to confirm which column is the product and which is the quantity, so another till’s file can be used the same way.

## Luna Springs Demo seed (public-safe)

**Luna Springs Demo** ships with ~180 **real product line names** from the venue’s Stock Holding catalogue, but **all quantities, costs and variances are invented**. There are **10 weeks** ending 22/11/2026 (nine submitted + one open draft). Sign in as `michael@lunasprings.example` / `cellar`.

The simulator (`lib/luna-demo.ts` + `lib/luna-catalogue.json`) builds opening → theo usage → purchases → closing with a few deliberate demo patterns (e.g. Madri / Tito’s short, Spumante busy week, Red Bull miscount pair).

## Import Stock Holding weeks

Stock Holding workbooks (xlsx) and Accepted/Not Accepted PDFs are supported. Demo samples in `public/samples/` use the same product names with **fake figures** only:

| File | Week ending |
| --- | --- |
| `luna-springs-stock-holding-we-1st.xlsx` | 01/11/2026 |
| `luna-springs-stock-holding-we-8th.xlsx` | 08/11/2026 |
| `luna-springs-stock-holding-we-15.xlsx` | 15/11/2026 |
| `luna-springs-stock-holding-we-22.xlsx` | 22/11/2026 |

Importer maps: Purchase Name → product; Opening / Purchase / Wastage / Closing; Theo Reduction → `Theo · …` usage. Wet Result (Week 41 style) remains a secondary format. Not Accepted PDFs stay draft and open the recount checklist; Accepted PDFs replace the same week ending and submit.

## What a manager does each week

1. Start the week. Opening stock is last week’s count.
2. Enter deliveries and any wastage, on screen or from a CSV.
3. Upload the till’s product sales file and map any new buttons to a stock item and a portion size.
4. Enter the count.
5. Read the variance. Anything outside the tolerance (5% or £10, unless you change it) has a short explanation.
6. Submit the week and print or save the report.

Expected stock is:

**opening + deliveries − till usage − wastage written down**

Till usage comes from recipes. If a button has no recipe, those sales do not move the theoretical stock until you map them.

If the count is lower than expected, the item is **short**. If it is higher, it is **over**. The report shows both, because a tidy net figure can hide a shortage in one product and a surplus in another.

## How the reasons are chosen

No account or API key is required. For each flagged item, Cellar Book compares this week with the earlier weeks and with similar products:

- a steady small shortage on spirits, wine or draught (over-pouring)
- food or beer short, with little wastage written down
- a surplus the size of a delivery, and no delivery entered
- a shortage the size of the delivery that was entered
- two products in the same category, one short and one over by a similar amount
- a shortage that comes back as a surplus the next week
- the same percentage gap every week (the recipe portion)
- a wider gap on a much busier week
- a valuable item short most weeks, by more than pouring explains, with the paperwork in order (described as unexplained loss, not as an accusation)

If `OPENAI_API_KEY` is set on the server, the weekly report’s summary is rewritten in the same facts. The item-by-item reasons stay rule-based. Optional: `OPENAI_MODEL` (defaults to `gpt-4o-mini`).

## Where the data lives

Everything is in `data/cellar.sqlite` on the machine running the app. The first time the app starts, that file is created and filled with the demo. Delete the file and start again to restore the demo. Back the file up if you put real counts in it.

Set `SESSION_SECRET` to a long random string before you use this anywhere but your own computer. Hosted deployments require it; there is no built-in signing key.

## Open it on a phone

Cellar Book is a website. Nobody installs an app. The owner and the managers open the address in Safari or Chrome, the same way they open any other page. The layout is built for a phone: large type, a count card per product, and a bar along the bottom for Today, Count, Variance, Report and Trends.

The computer running Cellar Book has to stay on. Two ways to reach it:

**On the venue Wi-Fi.** Start the app (the commands are below). On the server, find its address (`hostname -I` on Linux, or the Wi-Fi details on a Mac). On the phone, join the same Wi-Fi and open `http://` that address, then `:3847`. Example: `http://192.168.1.20:3847`. Bookmark it. Leave `COOKIE_SECURE` unset for this, because the address is plain `http`.

**From anywhere, including a manager’s phone on mobile data.** Give the site a real name and HTTPS, for example `https://stock.thecrown.example`. Point that name at the server and put Caddy or nginx in front so it serves HTTPS and forwards to port 3847. Then start the app with `COOKIE_SECURE=true`. Phones will keep the sign-in. Do not turn on `COOKIE_SECURE` if people are still using an `http://` address, or the sign-in will not stick.

Set `SESSION_SECRET` to a long random string before anyone but you uses it. The database file is `data/cellar.sqlite`. Back that file up. Delete it and start again only if you want the original demo back.

On a Linux machine with Node.js 22:

```bash
npm ci
npm run build
SESSION_SECRET="replace-this-with-a-long-random-string" npm start
```

The app listens on port 3847 on all network interfaces, so a phone on the same network can connect. For the public HTTPS setup:

```bash
COOKIE_SECURE=true SESSION_SECRET="replace-this-with-a-long-random-string" npm start
```

Docker does the same job and keeps the database in a volume:

```bash
docker build -t cellar-book .
docker run -p 3847:3847 -e SESSION_SECRET="replace-this" -v cellar-data:/app/data cellar-book
```

Add `-e COOKIE_SECURE=true` when the phone will use `https://`.

## Tests

```bash
npm test
```

That checks the stock formula, the demo patterns, till Product Sales mapping, and the Luna Springs Stock Holding / Wet Result importers.
