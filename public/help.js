// The manual, shown inside the app (Settings → Open the manual, and the "?" buttons).
// One entry per page, in the order they are listed. `id` is what a "?" button points at (data-help="id"),
// `group` starts a new heading in the contents, and `body` is plain HTML. Inside a body, link to another
// page with go('id','text'). Pictures live in public/help/ and are listed in sw.js so they work offline.
(() => {
const steps = (...li) => `<ol class="hsteps">${li.map(x => `<li><div>${x}</div></li>`).join('')}</ol>`;
const tip = html => `<div class="htip">${html}</div>`;
const pic = (name, alt, cap = '', cls = '') => `<figure class="hpic ${cls}"><img src="help/${name}.webp" alt="${alt}">${cap ? `<figcaption>${cap}</figcaption>` : ''}</figure>`;
const pics = (...p) => `<div class="hpics">${p.join('')}</div>`;
const pics2 = (...p) => `<div class="hpics pair2">${p.join('')}</div>`; // small pictures, two across even on a phone
const go = (id, text) => `<button type="button" class="linkbtn" data-help="${id}">${text}</button>`;

window.TC_HELP = [
{ id: 'install', group: 'Setting up', title: 'Put the app on your devices',
  lede: 'Do this on each device. Afterwards, The Collection has its own icon and opens full screen like any other app. It also works in the cellar with no signal.',
  body: `
  <h3>iPhone and iPad</h3>
  ${steps('Open <b>Safari</b> and go to <b>the-collection.<wbr>peternorris2007.<wbr>workers.dev</b>.',
    'Tap the <b>Share</b> button (at the bottom on iPhone, at the top on iPad). On newer iPhones, tap <b>•••</b> by the address first.',
    'Scroll down and tap <b>Add to Home Screen</b>, then <b>Add</b>.',
    'From now on, open The Collection from its gold bottle icon.')}
  <h3>Mac</h3>
  ${steps('Open the address in <b>Safari</b>.', 'In the menu bar, choose <b>File</b>, then <b>Add to Dock</b>.', 'Open it from the Dock, like any other app.')}
  <h3>Android phone or tablet</h3>
  ${steps('Open the address in <b>Chrome</b>.', 'Tap <b>Install app</b>, or the <b>⋮</b> menu and then <b>Install app</b>.')}
  ${tip(`<b>Always use the icon, not a Safari tab.</b> If you don’t open a website for about a week, your iPhone or iPad can clear what it saved in an ordinary Safari tab. It leaves an app on your Home Screen alone. Been using a Safari tab already? ${go('icon', 'Move your cellar across safely')}.`)}` },

{ id: 'connect', title: 'Connect your first device',
  lede: 'Once connected, anything you add or change on one device appears on the others. A copy of your cellar is also kept safe online.',
  body: `
  ${steps('Tap <b>Settings</b> (the cog, top right on a phone).',
    'Under <b>Sync between devices</b>, type your <b>invite code</b> from Peter.',
    'Check the device name, for example “Paul’s iPhone”, and tap <b>Connect this device</b>.')}
  ${pics(pic('sync-off', 'The Sync between devices panel, with boxes for a code and a device name'))}
  ${tip(`<b>Use the invite code once, on your very first device.</b> Typing it on a second device starts a separate, new cellar. For every other device, use ${go('devices', 'a device code')} instead.`)}
  ${tip('Connecting your first device clears the made-up example bottles for you.')}` },

{ id: 'devices', title: 'Add your other devices',
  lede: 'Each extra iPhone, iPad or Mac joins with a short code from a device that is already connected.',
  body: `
  ${steps('On the device that’s <b>already connected</b>, go to <b>Settings</b> and tap <b>Add another device</b>. An 8-letter code appears.',
    'On the <b>new</b> device, open the app, go to <b>Settings</b> and type that code under <b>Sync between devices</b>.',
    'Tap <b>Connect this device</b>. Your whole cellar downloads to it.')}
  ${pics(pic('sync-code', 'The Sync panel showing an 8-letter code for the other device'))}
  ${tip('<b>Each code works once, for 10 minutes.</b> If it runs out, tap <b>Add another device</b> again for a fresh one.')}
  ${tip('<b>The new device takes on the cellar it joins.</b> Bottles saved only on the new device are replaced, so make a backup there first if it has any of its own.')}` },

{ id: 'icon', title: 'From a Safari tab to the icon',
  lede: 'If you open The Collection in a Safari tab, your iPhone may tidy away what it saved after about a week without opening it. Opening it from its own icon, and connecting it to sync, stops that for good.',
  body: `
  <h3>First, a ten-second check</h3>
  <p>Open The Collection the way you usually do, and look at the bottom of the screen.</p>
  ${pics(pic('mock-safari', 'The app in Safari, with a web address at the bottom', '<b>A web address at the bottom:</b> it’s a Safari tab. This is the one to move.', 'bare'),
    pic('mock-icon', 'The app full screen, with no web address', '<b>Full screen, no address:</b> it’s the icon.', 'bare'))}
  ${tip('<b>Opened from the icon?</b> Tap <b>Settings</b>. If <b>Sync between devices</b> says “This device is connected”, you’re safe and there’s nothing to do.')}
  ${tip('<b>Already connected your iPad or Mac?</b> Then don’t type the invite code on the iPhone: it starts a separate cellar. If the iPad already has all the bottles that are on the iPhone, go straight to step 4, then on the iPad tap <b>Settings</b>, <b>Add another device</b>, and use that code in step 5. If the iPhone has bottles the iPad doesn’t, ask Peter before you connect it, because joining replaces what’s on the phone.')}
  <h3>Part one: still in Safari</h3>
  <p>Do these in the Safari tab you’ve been using, where your bottles are now. Nothing is deleted.</p>
  ${steps('<b>Make a backup.</b> In Settings, scroll down to <b>Your cellar data</b> and tap <b>Make a backup</b>. If your iPhone asks, tap <b>Download</b>. The file goes into the Files app, under Downloads.',
    '<b>Connect it to sync.</b> At the top of Settings, type the <b>invite code</b> from Peter, name it <b>Paul’s iPhone (Safari)</b> and tap <b>Connect this device</b>. Already says “This device is connected”? Go to step 3.',
    '<b>Get a code for the icon.</b> Still in Settings, tap <b>Add another device</b> and write down the 8-letter code. It works once, for 10 minutes.')}
  <h3>Part two: the icon</h3>
  <ol class="hsteps" start="4" style="counter-reset:h 3"><li><div><b>Add it to your Home Screen.</b> Tap <b>Share</b>, scroll down and tap <b>Add to Home Screen</b>. On newer iPhones, tap <b>•••</b> by the address first. Leave <b>Open as Web App</b> switched on and tap <b>Add</b>.</div></li></ol>
  ${pics(pic('mock-share', 'The Safari share list with Add to Home Screen', '', 'bare'), pic('mock-add', 'The Add to Home Screen page with Open as Web App switched on', '', 'bare'), pic('mock-home', 'The gold bottle icon on the Home Screen', '', 'bare'))}
  <ol class="hsteps" start="5" style="counter-reset:h 4"><li><div><b>Open it from the new icon.</b> It starts with its own fresh copy, so you’ll see the example cellar. That’s normal. Tap <b>Settings</b>, type the 8-letter code from step 3, name it <b>Paul’s iPhone</b> and tap <b>Connect this device</b>.</div></li>
  <li><div><b>Check your bottles.</b> You’ll see “Connected. Your cellar is on this device.” Tap <b>Cellar</b> and check they are all there. You can now close the Safari tab.</div></li></ol>` },

{ id: 'racks', title: 'Set up your racks',
  lede: 'Do this once, before your first bottles go in, so the app can show where every bottle sits and suggest empty spots.',
  body: `
  ${steps('Go to <b>Settings</b>, then <b>Cellars &amp; racks</b>. Tap <b>Edit</b> next to a rack, or <b>+ Add a rack</b> under the right cellar.',
    'Give it a name you’ll recognise, for example “Left wall, reds”.',
    'Count the <b>rows</b> from the top, the <b>bottles per row</b>, and how many <b>deep</b> each slot is. The picture updates as you type.',
    'For a diamond bin or open shelf, choose <b>Bin or wine wall</b> and enter how many bottles it holds.',
    'Tick what the rack is for (reds, whites, bubbles), then tap <b>Save changes</b>.')}
  ${pics(pic('rack-edit', 'The Edit rack page, with rows, bottles per row and a picture of the rack'))}
  ${tip('<b>Nothing gets lost.</b> If you make a rack smaller or delete it, the bottles that no longer fit move to a holding box. The app then helps you find them a new spot.')}
  ${tip('<b>Your cellars.</b> Tap <b>Rename or delete</b> next to a cellar to change its name, or <b>+ Add a cellar</b> for another place you keep wine.')}` },

{ id: 'add', group: 'Every day', title: 'Adding bottles',
  lede: 'Tap the gold + in the menu. Adding a bottle takes three short steps. Bought a case? Enter it once and set how many bottles.',
  body: `
  ${steps('<b>Photograph.</b> Take a photo of the label, or choose one from your library. You can also skip the photo.',
    '<b>Check the details.</b> Producer, wine, vintage, grapes, region, how many bottles, the price and the drinking window.',
    '<b>Place it.</b> Choose the cellar. The app suggests an empty spot next to similar wines. Tap <b>Use this spot</b>, or pick a box. Then tap <b>Add to the cellar</b>.')}
  ${pics(pic('add-1', 'Step 1: photograph the label', '1 · Photograph'), pic('add-2', 'Step 2: check the details', '2 · Check the details'), pic('add-3', 'Step 3: choose where it goes', '3 · Place it'))}
  ${tip('<b>Bought overseas?</b> Choose the currency (euro, pound or dollar) and enter the price you paid. The app shows the value in rand as well.')}
  ${tip('<b>Use Vivino?</b> Download your data from Vivino, then on the first step open <b>Import from Vivino</b> and choose the file. Your wines go into a holding box, and the tidy-up check helps you place them.')}
  <p>The app can also fill in the details for you: see ${go('ai', 'Reading labels with AI')}.</p>` },

{ id: 'drink', title: 'Drinking and tasting notes',
  lede: 'Tap any bottle to open its page. Everything about it is there: where it is, what you paid, its drinking window, photos and your notes.',
  body: `
  ${pics(pic('bottle', 'A bottle’s page', 'A bottle’s page'), pic('drink-list', 'The Ready to drink list', '<b>Drink now</b> lists what’s ready, with the bottles closest to the end of their window first.'))}
  <h3>Drink one</h3><p>Tap it when you open a bottle. The count goes down by one, and the note form opens. When the last one is gone, the wine moves to the <b>Finished</b> filter with its notes and photos.</p>
  <h3>Add a tasting note</h3><p>Add the date, who you shared it with, a score out of 100, your thoughts, and a photo of the table or the cork.</p>
  <h3>Find a bottle</h3><p>Search by producer, grape, region or vintage on the <b>Cellar</b> page. On <b>Racks</b>, tap any bottle to see what it is.</p>
  <h3>Tidy-up check</h3><p>On <b>Racks</b>, the app points out bottles in the wrong rack and boxes that now fit in the racks, most with a one-tap fix.</p>` },

{ id: 'edit', title: 'Changing or removing a bottle',
  lede: 'Made a typing mistake, or moved some bottles? Everything can be changed, and your other devices update too.',
  body: `
  ${steps('Open the bottle and tap <b>Edit details</b>.',
    'Change what you need. To move bottles, choose another cellar, rack, row and slot, or a box.',
    'To remove a photo, tap the <b>×</b> on it. To add one, tap <b>Take photo</b>.',
    'Tap <b>Save changes</b>.')}
  ${pics(pic('edit-1', 'The Edit wine page: name, vintage and grapes', 'The wine'), pic('edit-2', 'The Edit wine page: where it is, photos and Save', 'Where it is, and saving'))}
  ${tip('<b>To delete a wine,</b> tap <b>Delete this wine</b> at the bottom, then tap again to confirm. It’s removed from all your devices.')}
  ${tip('If the bottles won’t fit where you’ve placed them, the app tells you how many are left over before saving.')}` },

{ id: 'spirits', title: 'Cognac, whisky and port',
  lede: 'Spirits have their own tab next to Wine on the Cellar page. They don’t change once bottled, so there’s no drinking window. Instead, the app keeps track of open bottles and how full each one is.',
  body: `
  ${pics(pic('spirits', 'The Spirits tab, with open bottles and how full they are', 'Open bottles, lowest first.'))}
  <h3>Adding a spirit</h3><p>Tap <b>Add a spirit</b> on the Spirits tab. Choose the type, then add the house, name, age, cask, strength and the shelf or cabinet it’s kept in.</p>
  <h3>Open and pour</h3><p>Open the spirit’s page and tap <b>Open a bottle</b> when you start one. Then set how full it is (full, ¾, ½, ¼, or finished) whenever you pour.</p>` },

{ id: 'dinner', title: 'What’s for dinner?',
  lede: 'Tell the app what you’re eating and it suggests bottles you already have, with a short reason for each. It favours wines that are ready now, and ones near the end of their window.',
  body: `
  ${steps('Tap <b>Drink now</b>. <b>What’s for dinner?</b> is at the top.',
    'Type the dish, like <b>lamb on the braai</b>, <b>Cape Malay curry</b> or <b>sole with lemon butter</b>. Or tap one of the quick choices underneath.',
    'Tap <b>Suggest a bottle</b>. After a few seconds you’ll see up to four bottles, best first.',
    'Tap a bottle to open its page and see exactly where it is.')}
  ${pics(pic('dinner', 'Lamb shanks, with suggested bottles and a reason for each'))}
  ${tip('<b>Which cellar?</b> The suggestions come from the cellar picked at the top of the screen. Choose <b>All cellars</b> to look through all of them, or one cellar to keep to the bottles you have to hand.')}
  ${tip(`<b>Uses your AI key.</b> The suggestions come from the same Anthropic key as ${go('ai', 'label reading')}, and each one costs about the same as reading a label. Without a key or a signal, the app still suggests bottles, using the food notes in the wine Guide.`)}
  <p>Every bottle’s page also shows <b>Goes well with</b>, from the Guide, under its drinking window.</p>` },

{ id: 'overview', title: 'Your cellar at a glance',
  lede: 'The Overview tab shows what the collection is made of: how much is red or white, which countries and regions, which vintages, and what’s ready to drink.',
  body: `
  ${steps('Tap <b>Overview</b> in the menu.',
    'The four figures at the top are your bottles of wine, how many different wines, the average price per bottle and the total value, spirits included.',
    'Tap <b>Bottles</b> or <b>Value in rand</b> to switch every breakdown between counting bottles and adding up what they cost.',
    'Scroll down for country, region, vintage and <b>Ready to drink?</b>')}
  ${pics(pic('overview', 'The Overview page, counting bottles', '<b>Bottles:</b> counting every bottle.'), pic('overview-value', 'Countries and regions by value in rand', '<b>Value in rand:</b> the same, by what you paid.'))}
  ${tip('<b>All cellars, or one.</b> With <b>All cellars</b> picked at the top, there’s also a breakdown by cellar. Pick one cellar to see just that one.')}
  ${tip('Spirits have their own breakdown by type at the bottom of the page. The values are what you paid, converted to rand.')}` },

{ id: 'move', group: 'Racks', title: 'Moving bottles in a rack',
  lede: 'Several bottles of the same wine go side by side along the row. To match your real rack, move each bottle to the slot it sits in. Rows count down from the top, slots across from the left.',
  body: `
  ${steps('On the <b>Racks</b> page, tap <b>Move bottles</b> at the top. A gold box then tells you what to do next.',
    'Tap a bottle. A gold ring shows it’s picked up.',
    'Tap the <b>empty slot</b> where it goes. It moves there.',
    'Do the same for each bottle. When they’re all in place, tap <b>Done</b>.')}
  ${pics2(pic('move-1', 'A red bottle picked up, with a gold ring', 'The red is picked up.'), pic('move-2', 'The red bottle in its new slot', 'It moves to row 5, on the far right.'), pic('move-3', 'A white bottle picked up', 'Next, a white from row 2.'), pic('move-4', 'All five bottles down the right-hand side', 'All in place.'))}
  ${tip('<b>Swap two bottles.</b> Pick one up, then tap another bottle instead of an empty slot.')}
  ${tip('<b>Changed your mind?</b> Tap <b>Put it back</b> in the gold box, or <b>Undo</b> after a move.')}
  <p>It saves as you go, and your other devices catch up when they sync.</p>` },

{ id: 'move-rack', title: 'Moving to another rack',
  lede: 'Move bottles works across racks, and between your cellars too. Pick a bottle up in one rack and put it down in any other.',
  body: `
  ${steps('On <b>Racks</b>, tap <b>Move bottles</b>, then tap the bottle. The gold box says where it came from.',
    'Scroll down to the rack it should go in. The gold box stays at the top so you don’t lose track.',
    'Tap the empty slot. The bottle moves there. Tap <b>Undo</b> if it went to the wrong place.',
    'When everything is where you want it, tap <b>Done</b>.')}
  ${pics(pic('across-1', 'A bottle picked up in Rack A', '1 · Pick it up'), pic('across-2', 'Scrolled down to Rack D in the other cellar', '2 · Find the other rack'), pic('across-3', 'The bottle in Rack D, with an Undo button', '3 · Put it down'))}
  ${tip('<b>Only one cellar showing?</b> Tap <b>Show all cellars</b> in the gold box to reach the racks in your other cellar.')}
  ${tip('<b>Moved some of a wine, not all?</b> It now shows twice in your cellar list, once for each rack, with the same notes and photos.')}
  ${tip(`<b>Prefer typing it in?</b> Open the wine, tap <b>Edit details</b> and choose the cellar, rack, row and slot. See ${go('edit', 'Changing a bottle')}.`)}` },

{ id: 'safe', group: 'Looking after it', title: 'Keeping your cellar safe',
  lede: 'Your cellar is saved on each of your devices, kept in step online through sync, and backed up every night. There’s nothing you need to do, but it’s good to know where to look.',
  body: `
  <h3>Backed up every night</h3>
  <p>Every night at 3 AM, the app copies your whole cellar, with your notes and label photos, to separate, safe storage. The last 30 back-ups are kept, plus one from each month for two years.</p>
  ${steps('To see them, tap <b>Settings</b> and scroll to <b>Online back-ups</b>. It shows when the last one was made.',
    '<b>Back up now</b> makes one straight away, for example after a big delivery.',
    'To go back to an earlier day, tap <b>Restore an online back-up</b>, find the day, tap <b>Restore</b> and tap again to confirm. All your devices follow.')}
  ${pics(pic('backups', 'The Online back-ups panel, showing the last back-up'))}
  ${tip(`<b>Only restore if something has gone wrong.</b> It replaces today’s cellar, so anything added since that day goes. If unsure, ask Peter first. Online back-ups need the device ${go('connect', 'connected to sync')}.`)}
  <h3>Your own copy, now and then</h3>
  <p>Go to <b>Settings</b>, then <b>Your cellar data</b>, then <b>Make a backup</b>. On iPhone or iPad, save the file to iCloud Drive or Files. It includes every bottle, note and photo. To use it, choose the saved file with <b>Restore a backup</b>. On a connected device, the restored cellar also goes to your other devices.</p>
  ${pics(pic('own-backup', 'The Your cellar data panel, with Make a backup and Restore a backup'))}
  <h3>A lost or replaced phone</h3>
  <p>On another device, go to <b>Settings</b>, then <b>Connected devices</b>, and tap <b>Remove</b> next to the lost one. It can no longer see your cellar. Connect the new phone with ${go('devices', 'a device code')}.</p>
  <h3>No signal in the cellar?</h3>
  <p>Carry on as normal. Everything is saved on the device, and it syncs when you’re back in signal. This manual works without a signal too.</p>` },

{ id: 'reminders', title: 'Drink-soon reminders',
  lede: 'When wines are past their best, or should be opened by the end of next year, the app tells you in two ways.',
  body: `
  <h3>When you open the app</h3>
  <p>A <b>Drink soon</b> note appears on the Cellar page, saying how many wines are due. <b>See them</b> opens Drink now, with the most urgent bottles first. <b>Later</b> hides the note until next month.</p>
  ${pics(pic('soon-note', 'The Drink soon note on the Cellar page'))}
  <h3>A notification on the 1st of each month</h3>
  <p>At 8 AM on the 1st, your phone shows a notification listing the wines that are due. It only comes when something is due. Turn it on once, on each device you’d like it on:</p>
  ${steps('Open The Collection from its icon, tap <b>Settings</b> and scroll to <b>Drink-soon reminders</b>.',
    'Tap <b>Turn on reminders</b>.', 'When your phone asks to send notifications, tap <b>Allow</b>.',
    'The panel now says “On for this device.” Tap <b>Send a test</b> to see one straight away.')}
  ${pics(pic('remind-off', 'The reminders panel with a Turn on reminders button', 'Before'), pic('remind-on', 'The reminders panel, on for this device', 'After'))}
  ${tip(`<b>Only from the icon.</b> On iPhone and iPad, notifications only work when the app is opened from the Home Screen icon. See ${go('icon', 'From a Safari tab to the icon')}.`)}
  ${tip('<b>Tapped Don’t Allow?</b> Open your iPhone’s <b>Settings</b>, then <b>Notifications</b>, then <b>The Collection</b>, and switch on <b>Allow Notifications</b>. <b>Turn off</b> in the app stops them again.')}` },

{ id: 'ai', title: 'Reading labels with AI',
  lede: 'Take a photo of a label and the app fills in the wine for you. It uses an Anthropic account in your own name, which you set up once. Each label costs about 2 US cents, well under R1.',
  body: `
  <h3>Get your key</h3>
  ${steps('On your Mac or iPad, go to <b>console.anthropic.com</b> and sign up.',
    'Open <b>Billing</b> and add credit. US$5 is plenty to start, which is about 250 labels. Leave auto-reload off so you’re never charged more than you add.',
    'Open <b>API keys</b>, tap <b>Create key</b> and call it “The Collection”.',
    'Copy the key straight away. It starts with <b>sk-ant-</b> and is only shown once.')}
  <h3>Add it to the app</h3>
  ${steps('Go to <b>Settings</b>, then <b>AI label reading</b>, and paste the key into the <b>API key</b> box.',
    'Tap <b>Check and save key</b>. The app checks the key with Anthropic first.',
    'Make sure the switch next to <b>AI label reading</b> is gold, which means it’s on.')}
  ${pics(pic('key-before', 'The key pasted into the API key box', 'Before: paste the key, then save it.'), pic('key-after', 'A gold tick and Key saved', 'After: the gold tick shows it’s saved.'))}
  ${tip('<b>The box goes blank after you save. That’s normal.</b> Your key is kept on the app’s server and never shown again. Look for the gold tick: “Key saved, ending ••” and the last four characters. All your connected devices use the same key.')}
  <h3>Let it read the label</h3>
  ${steps('Tap the gold <b>+</b> and take a photo of the front label, filling the frame.',
    'After a few seconds the app moves to <b>Check the details</b>. Every field it filled in has a gold edge.',
    'Check them, especially the <b>vintage</b>. If something isn’t right, type over it.',
    'Add how many bottles and the price, then place them as usual.')}
  ${pics(pic('ai-filled', 'The details filled in from the label, marked in gold'))}
  ${tip('<b>Front label says little?</b> On Check the details, tap <b>Photograph the back label</b>. The app reads both photos together. Anything you’ve already typed stays as you typed it.')}
  ${tip('<b>Switch greyed out?</b> Tap it and the app tells you what’s missing: connect this device under Sync, or add your key.')}
  ${tip('<b>Keep your key private.</b> Don’t share it or send it in a message. If you think someone has it, delete it at console.anthropic.com under API keys, make a new one and add it in Settings.')}
  <p><b>Spirits too.</b> On the Spirits tab, <b>Add a spirit</b> works the same way.</p>` },

{ id: 'questions', title: 'Questions and help', lede: '',
  body: [
  ['I changed something, but it isn’t on my iPad yet.', 'Open the app on the iPad, or bring it back to the front. It syncs when it opens and every minute while open. You can also tap <b>Sync now</b> in Settings.'],
  ['Two of us changed the same bottle.', 'The change saved last is the one kept.'],
  ['The code says it isn’t right.', 'Device codes last 10 minutes and work once. Tap <b>Add another device</b> for a fresh one. The invite code must be typed exactly as Peter gave it.'],
  ['How do I know my cellar is safe?', 'Open the app from the icon and tap <b>Settings</b>. Under <b>Sync between devices</b> it says “This device is connected”, and <b>Online back-ups</b> shows the last nightly copy.'],
  ['Can I change the name at the top?', 'Yes. Go to <b>Settings</b>, then <b>Name &amp; logo</b>. You can change the name, the line under it, and the letter on the bottle label.'],
  ['The label was read wrongly.', 'Type over anything that’s wrong before you continue. Blurry or curved labels are harder: try again with the label flat and filling the frame.'],
  ['Label reading says I’m out of credit.', 'Add more at console.anthropic.com under <b>Billing</b>. Until then, you can still type the details in yourself.'],
  ['What does the AI cost?', 'About 2 US cents for each label read or dinner suggestion, charged to your own Anthropic account. You can see what you’ve spent under Billing, and you only pay for the credit you add.'],
  ['I didn’t get a reminder this month.', 'It only comes when wines are due. To check it’s on, open the app from the icon and look under <b>Drink-soon reminders</b> in Settings, then tap <b>Send a test</b>.'],
  ['Exchange rates?', 'For now, the rand values use fixed rates. Live rates are coming in a later update.'],
  ['Is my cellar private?', 'Yes. Only devices you’ve connected can see it. Nothing about your cellar is stored with the app’s code. Label photos are sent to Anthropic to be read. For What’s for dinner?, the dish and a list of your bottles are sent. Nothing else is.'],
  ['Peter added something new, but I can’t see it.', 'The app updates itself in the background. Close it completely and open it again, and the new version appears.'],
  ['Anything else?', 'Don’t delete anything. Ask Peter, who looks after the app and can help with setting up, changes or new ideas.'],
  ].map(([q, a]) => `<details class="hqa"><summary>${q}</summary><p>${a}</p></details>`).join('') },
];
})();
