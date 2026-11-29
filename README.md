# The Collection

A private wine cellar book that runs in the browser and installs on the home screen of an iPhone, iPad, Android phone or Mac. It keeps every bottle, where it sits, what it cost and when it will be ready, with tasting notes, photos, spirits and a short guide to the styles in the cellar.

There is no app store listing, no account and no monthly cost.

## Where the data lives

Everything a person enters is saved **on their own device**, in the browser's storage (IndexedDB), and the app works with no signal. Nothing about anyone's cellar is stored in this repository or sent to any server.

- **Settings → Your cellar data → Make a backup** saves the whole cellar, photos included, as one `.json` file. On an iPhone or iPad, keep it in iCloud Drive.
- **Restore a backup** loads that file on the same device or a new one.
- **Start fresh** clears the example bottles but keeps the cellars, racks and name, so they can be changed to match the real ones.

On iPhone and iPad, use the app from the home-screen icon. Apple may clear data saved by a website in an ordinary Safari tab after a few weeks without visits, but it does not do this to an app added to the home screen.

## Installing it

- **iPhone and iPad:** open the address in Safari, tap Share, then **Add to Home Screen**.
- **Android:** open the address in Chrome, then tap **Install app** (or ⋮ → Install app).
- **Mac:** in Safari, choose File → **Add to Dock**. In Chrome, use the install icon in the address bar.

## Putting it online with Cloudflare Pages (free)

The app is plain HTML, CSS and JavaScript with no build step.

1. Sign in to the Cloudflare dashboard and open **Workers & Pages**.
2. Choose **Create** → **Pages** → **Connect to Git**, and pick this repository.
3. Set it up as follows:
   - Production branch: `main`
   - Framework preset: **None**
   - Build command: leave empty
   - Build output directory: `/`
4. Choose **Save and Deploy**. The app is then live at `https://<project-name>.pages.dev`.

Every change merged into `main` goes live automatically. Each pull request also gets its own preview address, so a change can be tried before it is merged.

## Files

| File | What it is |
| --- | --- |
| `index.html` | The whole app: layout, styles and code |
| `sw.js` | Keeps a copy of the app on the device so it opens offline |
| `manifest.webmanifest` | Name, colours and icons for installing to the home screen |
| `icons/` | App icons (the gold bottle with the "C" label) |
| `_headers` | Cloudflare Pages settings for caching and security |

When `index.html` changes in a way that should reach installed devices promptly, raise `VERSION` in `sw.js`. Installed apps pick up the new version the next time they are opened online, and show it the time after.

## Plans

1. **Installable app that saves on the device.** This is the current version.
2. **Keeping devices in step.** Sync between a person's iPhone, iPad and Mac, plus automatic backups, through a small free Cloudflare service.
3. **Reading labels with AI and live exchange rates.** AI label reading uses each person's own Anthropic API key and stays off unless they turn it on.

## Licence

MIT. See [LICENSE](LICENSE).
