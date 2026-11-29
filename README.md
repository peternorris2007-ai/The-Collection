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

## Putting it online with Cloudflare (free)

The app is plain HTML, CSS and JavaScript in `public/`, with no build step. `wrangler.jsonc` tells Cloudflare to serve that folder.

1. In the Cloudflare dashboard, open **Workers & Pages** and choose **Create application**.
2. Choose to import a Git repository and pick this repository.
3. Use these settings:
   - Project name: `the-collection` (it must match `name` in `wrangler.jsonc`)
   - Build command: leave empty
   - Deploy command: `npx wrangler deploy`
4. Choose **Deploy**. The app is then live at `https://the-collection.<your-subdomain>.workers.dev`.

Every change merged into `main` goes live automatically. With preview builds turned on, each branch also gets its own preview address.

## Files

| File | What it is |
| --- | --- |
| `public/index.html` | The whole app: layout, styles and code |
| `public/sw.js` | Keeps a copy of the app on the device so it opens offline |
| `public/manifest.webmanifest` | Name, colours and icons for installing to the home screen |
| `public/icons/` | App icons (the gold bottle with the "C" label) |
| `public/_headers` | Cloudflare settings for caching and security |
| `wrangler.jsonc` | Tells Cloudflare to serve the `public/` folder |

When `index.html` changes in a way that should reach installed devices promptly, raise `VERSION` in `public/sw.js`. Installed apps pick up the new version the next time they are opened online, and show it the time after.

## Plans

1. **Installable app that saves on the device.** This is the current version.
2. **Keeping devices in step.** Sync between a person's iPhone, iPad and Mac, plus automatic backups, through a small free Cloudflare service.
3. **Reading labels with AI and live exchange rates.** AI label reading uses each person's own Anthropic API key and stays off unless they turn it on.

## Licence

MIT. See [LICENSE](LICENSE).
