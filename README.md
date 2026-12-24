# The Collection

A private wine cellar book that runs in the browser and installs on the home screen of an iPhone, iPad, Android phone or Mac. It keeps every bottle, where it sits, what it cost and when it will be ready, with tasting notes, photos, spirits and a short guide to the styles in the cellar.

There is no app store listing, no account and no monthly cost.

## Where the data lives

Everything a person enters is saved **on their own device**, in the browser's storage (IndexedDB), and the app works with no signal. No cellar data is ever stored in this repository.

- **Sync between devices (optional):** in Settings, a device can be connected to the sync service in `src/worker.js`. Each change is then sent to a Cloudflare D1 database and appears on that person's other devices. The database also serves as an online backup, and D1 keeps a point-in-time history for restoring.
  - The **first device** joins with the invite code (the `INVITE_CODE` secret). This creates a new, separate cellar account.
  - **Other devices** join with an 8-character code shown on a connected device under **Add another device**. The code works once, for 10 minutes.
  - Each device gets its own random key. Only a hash of it is stored, and a lost device can be removed from the list of connected devices.
  - When two devices change the same bottle, the last one to sync wins.
- **Settings → Your cellar data → Make a backup** saves the whole cellar, photos included, as one `.json` file. On an iPhone or iPad, keep it in iCloud Drive.
- **Restore a backup** loads that file. On a connected device, the restored cellar is then synced to the other devices.
- **Start fresh** clears the example bottles, then asks how many cellars there are (one or more) and what each is called. The racks and name stay, so they can be changed to match the real ones.
- **Cellars & racks** in Settings adds, renames and deletes cellars. Deleting a cellar that still has bottles asks whether to move them to another cellar or delete them too. With only one cellar, the cellar filters and the combined view are hidden.

On iPhone and iPad, use the app from the home-screen icon. Apple may clear data saved by a website in an ordinary Safari tab after a few weeks without visits, but it does not do this to an app added to the home screen.

## Installing it

- **iPhone and iPad:** open the address in Safari, tap Share, then **Add to Home Screen**.
- **Android:** open the address in Chrome, then tap **Install app** (or ⋮ → Install app).
- **Mac:** in Safari, choose File → **Add to Dock**. In Chrome, use the install icon in the address bar.

## Putting it online with Cloudflare (free)

The app is plain HTML, CSS and JavaScript in `public/`, with no build step for the app itself. The server code uses one npm package (the Anthropic library), which Cloudflare installs and bundles when it deploys. `wrangler.jsonc` tells Cloudflare to serve that folder, and to send `/api/` requests to the sync service.

1. **Database:** in the Cloudflare dashboard, go to **Storage & Databases → D1 SQL Database → Create** and name it `the-collection`. Put its Database ID in `wrangler.jsonc`. The tables are created automatically on first use.
2. **Worker:** go to **Workers & Pages → Create application**, import this Git repository, and use these settings:
   - Project name: `the-collection` (it must match `name` in `wrangler.jsonc`)
   - Build command: leave empty
   - Deploy command: `npx wrangler deploy`
3. **Invite code:** go to the Worker's **Settings → Variables and Secrets** and add a **Secret** named `INVITE_CODE`. Give that code only to the people who should have a cellar.
4. **AI label reading (optional):** in the same place, add a **Secret** named `ANTHROPIC_API_KEY` holding an API key from [console.anthropic.com](https://console.anthropic.com) (**Settings → API keys**). This is the shared key, used by any cellar that hasn't added its own (see below). The key stays on the server and is never sent to a phone or browser. Without it, each cellar adds its own key in the app.

## AI label reading

When adding a wine or a spirit, the first photo is sent to `/api/label` in `src/label.js`, which asks Claude (`claude-opus-5-6`) to read the label and returns the producer, name, vintage, style, grapes, region, country, bottle size and a suggested drinking window. The form is filled in and the filled fields are marked in gold for the person to check before saving. With more than one photo (say, the back label), **Read again using all the photos** sends up to three.

- It works only on a device connected under **Sync between devices**, so nobody without an invite can use it. Each person can turn it off in **Settings → AI label reading**.
- **Whose key pays:** under **Settings → AI label reading → Your Anthropic key**, a person can paste their own key. It is checked with Anthropic, saved in the database for their cellar account (so all their devices use it), and never sent back to a device; only its last four characters are shown. Their labels are then charged to their own Anthropic account. Without their own key, the shared `ANTHROPIC_API_KEY` secret is used.
- Each label costs roughly two US cents. To guard against surprises on the shared key, each cellar account can read 100 labels a day with it. To change that, add a plain **Variable** named `LABEL_DAILY_LIMIT`. There is no daily limit on a person's own key. A monthly spend limit can be set in the Anthropic console under **Settings → Limits**.
- Anthropic keeps what is sent to this model (label photos, and the dish and bottle list for pairings) for 30 days. An Anthropic organization set to zero data retention can't use it unless Anthropic has approved that.
- With no key at all, the app works as before and the details are typed in.

## What's for dinner? (food pairing)

At the top of **Drink now**, a person types a dish (or taps one such as *Braai* or *Lamb*) and the app suggests up to four bottles from the cellar being shown, with a reason for each.

- On a connected device with a key, the dish and a short list of the bottles (name, style, grapes, region, drinking window, how many are left) go to `/api/dinner` in `src/pair.js`, which asks Claude to choose. It uses the same key as label reading, and counts against the same daily allowance on the shared key (`LABEL_DAILY_LIMIT`, 100 a day, shared by labels and pairings). A pairing costs about the same as reading a label.
- Without AI (no connection, no key, or no signal), the dish is matched against the food notes in the wine guide and the readiest bottles of those styles are shown instead.
- Each bottle's page also shows **Goes well with**, from the wine guide.

## Online back-ups

Every night at 03:00 South African time (01:00 UTC), a Cloudflare cron trigger copies each connected cellar to a separate R2 storage bucket, `the-collection-backups` (code in `src/backup.js`). This keeps working even if every device is lost, and it does not depend on any other server.

- Each back-up holds every wine, spirit, rack, cellar, box and the name, with tasting notes. Photos are copied once each (up to 40 a night per cellar, so a large first batch follows over a few nights).
- A night with no changes makes no new back-up. The latest 30 back-ups are kept, plus the first of each month for two years.
- **Settings → Online back-ups** shows the last back-up, has **Back up now**, and lists the back-ups under **Restore an online back-up**. Restoring replaces the cellar on all connected devices; the cellar as it was just before is kept on that device.
- Back-ups can also be downloaded from the Cloudflare dashboard (**R2 → the-collection-backups**). Each cellar account has its own folder.
- D1's own Time Travel (point-in-time restore of the whole database) is still there as a second line of defence.

**Setting it up (once):** in the Cloudflare dashboard, open **R2 Object Storage**, turn it on (Cloudflare asks for a card, but up to 10 GB is free), then **Create bucket** named `the-collection-backups`. This must exist before the next deploy, because `wrangler.jsonc` binds it as `BACKUPS`.

## Drink-soon reminders

Wines past the end of their drinking window, or whose window ends this year or next, count as "drink soon". The app reminds Paul in two ways, with no email and no outside service:

- **A note on the Cellar page.** When the app opens, a *Drink soon* note says how many wines are due, with **See them** (opens Drink now) and **Later** (hides it until next month).
- **A monthly phone notification.** Under **Settings → Online back-ups → Drink-soon reminders**, **Turn on reminders** asks the phone for permission. On the 1st of each month at 8 AM South African time (06:00 UTC), a second cron trigger sends each such device a notification listing the wines due, using Web Push (`src/reminders.js`, `src/push.js`). Nothing is sent when nothing is due. Tapping it opens Drink now. **Send a test** sends one straight away.
  - On iPhone and iPad this needs iOS 16.4 or later, and the app must be opened from the Home Screen icon (not a Safari tab).
  - The Worker makes its own VAPID key pair the first time it is needed and keeps it in the database, so there is no secret to add.

## Overview (at a glance)

The **Overview** tab (formerly Value) shows what the collection is made of: by style, country, region, vintage, readiness and, with more than one cellar, by cellar, plus spirits by type. A switch shows each breakdown as a number of bottles or as value at purchase price in rand.

Every change merged into `main` goes live automatically.

## The manual

**Settings → Open the manual** shows how to use the app, one page per topic, and the **?** buttons on other screens open it at the right page. It opens over the current screen, so a half-filled form is still there when it closes, and it works offline.

- The pages are in `public/help.js`. A **?** button is any button with `data-help="page id"`; `helpH()` in `index.html` puts one next to a heading.
- Pictures are WebP files in `public/help/`, 640 px wide, taken from the example cellar. A new picture must also be added to the `HELP` list in `public/sw.js` so it is kept for offline use.
- When a feature changes, update its page in the same pull request.

## Files

| File | What it is |
| --- | --- |
| `public/index.html` | The whole app: layout, styles and code |
| `public/help.js` | The manual shown inside the app, one entry per page |
| `public/help/` | The manual's pictures |
| `public/sw.js` | Keeps a copy of the app on the device so it opens offline |
| `public/manifest.webmanifest` | Name, colours and icons for installing to the home screen |
| `public/icons/` | App icons (the gold bottle with the "C" label) |
| `public/_headers` | Cloudflare settings for caching and security |
| `src/worker.js` | The sync service: accounts, device codes, records and photos |
| `src/label.js` | AI label reading, called by the sync service |
| `src/pair.js` | Food pairing ("What's for dinner?"), called by the sync service |
| `src/backup.js` | Nightly online back-ups to R2, and restoring them |
| `src/reminders.js` | The drink-soon list and the monthly phone notification |
| `src/push.js` | Sends Web Push notifications (encryption and VAPID keys), with no outside service |
| `package.json` | The Anthropic library used by the label reader (Cloudflare installs it when it builds) |
| `wrangler.jsonc` | Cloudflare settings: the app folder, the sync service, the database, the back-up bucket and the nightly schedule |

When `index.html` or the manual changes in a way that should reach installed devices promptly, raise `VERSION` in `public/sw.js`. Installed apps download the new version the next time they are opened (or brought back to the front) online, and switch to it by themselves within a few seconds. If the person is in the middle of something, such as adding a bottle, the switch waits until they are done.

## Plans

1. **Installable app that saves on the device.** Done.
2. **Keeping devices in step.** Sync between a person's iPhone, iPad and Mac, with an online backup on Cloudflare. Done.
3. **Reading labels with AI.** Done, with each cellar's own key or the shared `ANTHROPIC_API_KEY` secret.
4. **Live exchange rates.**

## Licence

MIT. See [LICENSE](LICENSE).
