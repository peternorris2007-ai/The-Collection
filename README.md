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

The app is plain HTML, CSS and JavaScript in `public/`, with no build step. `wrangler.jsonc` tells Cloudflare to serve that folder, and to send `/api/` requests to the sync service.

1. **Database:** in the Cloudflare dashboard, go to **Storage & Databases → D1 SQL Database → Create** and name it `the-collection`. Put its Database ID in `wrangler.jsonc`. The tables are created automatically on first use.
2. **Worker:** go to **Workers & Pages → Create application**, import this Git repository, and use these settings:
   - Project name: `the-collection` (it must match `name` in `wrangler.jsonc`)
   - Build command: leave empty
   - Deploy command: `npx wrangler deploy`
3. **Invite code:** go to the Worker's **Settings → Variables and Secrets** and add a **Secret** named `INVITE_CODE`. Give that code only to the people who should have a cellar.

Every change merged into `main` goes live automatically.

## Files

| File | What it is |
| --- | --- |
| `public/index.html` | The whole app: layout, styles and code |
| `public/sw.js` | Keeps a copy of the app on the device so it opens offline |
| `public/manifest.webmanifest` | Name, colours and icons for installing to the home screen |
| `public/icons/` | App icons (the gold bottle with the "C" label) |
| `public/_headers` | Cloudflare settings for caching and security |
| `src/worker.js` | The sync service: accounts, device codes, records and photos |
| `wrangler.jsonc` | Cloudflare settings: the app folder, the sync service and the database |

When `index.html` changes in a way that should reach installed devices promptly, raise `VERSION` in `public/sw.js`. Installed apps pick up the new version the next time they are opened online, and show it the time after.

## Plans

1. **Installable app that saves on the device.** Done.
2. **Keeping devices in step.** Sync between a person's iPhone, iPad and Mac, with an online backup on Cloudflare. Done.
3. **Reading labels with AI and live exchange rates.** AI label reading uses each person's own Anthropic API key and stays off unless they turn it on.

## Licence

MIT. See [LICENSE](LICENSE).
