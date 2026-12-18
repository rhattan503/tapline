// Latest updates: what changed in Tapline, in plain words, newest first. Guarantee: pure; the badge on the account
// button shows only while the newest entry has not been opened on this device. Copyright (c) Brass & Ember.
export interface Update { id: string; date: string; time: string; title: string; points: string[] }

export const SEEN_KEY = 'tapline.updatesSeen';

/** Newest first. Add the new entry at the top; its id is what "seen" remembers. */
export const UPDATES: Update[] = [
  { id: 'dot-and-pins', date: 'December 18, 2026', time: '7:00 AM', title: 'Which way you face, and photos on the map', points: [
    'The blue dot now has a small arrow showing which way you face. It follows your walking direction when you move, and the phone compass when you stand still. The line under the map says it in words, like "Facing north-east."',
    'On an iPhone, tapping Find me may ask to use the compass. If you say no, or the phone has none, the arrow just stays away.',
    'Trees that have a photo show a small camera next to the dot.',
    'Tap a tree on the map and its newest photo shows in the card. Tap the photo to open the tree.',
  ] },
  { id: 'review-fixes', date: 'December 18, 2026', time: '6:30 AM', title: 'Fixes to lines and the outline', points: [
    'Importing a Gaia file again keeps the names you gave your lines, and a line you deleted stays deleted.',
    'A very detailed sugarbush outline is thinned to fit instead of being refused.',
    'The map opens as soon as the trees, lines and tank load, without waiting for the outline.',
    'A half-open Rename or Delete on a line is dropped when you leave the Map or someone else removes that line.',
  ] },
  { id: 'people-self', date: 'December 18, 2026', time: '5:10 AM', title: 'Edit your own name; tidier People list', points: [
    'On Owner, People, you now have an Edit button on your own row, so you can add your name. Your role stays as it is.',
    'The People columns now line up from row to row.',
  ] },
  { id: 'toast-steady', date: 'December 18, 2026', time: '5:00 AM', title: 'Steadier popups', points: [
    'The popup and its progress bar no longer flicker while photos are attached.',
  ] },
  { id: 'sugarbush-outline', date: 'December 18, 2026', time: '5:30 AM', title: 'The sugarbush outline on the map', points: [
    'When a Gaia file has the sugarbush boundary as a closed track, importing it now keeps it. The outline is drawn on the map as a dashed yellow line.',
    'The Outline button above the map turns it on and off. It stays the way you left it on that phone.',
    'Under the map, the outline shows how much ground it holds, in acres or hectares to match Units.',
    'The outline is not in the Gaia export, the data export or the research files.',
  ] },
  { id: 'edit-lines', date: 'December 18, 2026', time: '5:00 AM', title: 'Rename, delete and save a line', points: [
    'Under Hose lines on the Map, each line now has Rename and Delete. Delete asks first. Trees and past logs are not touched.',
    'Each line can also be saved on its own as a GPX file for Gaia.',
    'Owners and operators can do these. They save on the phone first and send when there is signal.',
  ] },
  { id: 'import-report', date: 'December 18, 2026', time: '3:20 AM', title: 'A plain count after attaching photos', points: [
    'After Attach Gaia photos, the message now gives every count: how many photos were attached and to how many trees, how many were skipped and why, and how many could not be read or saved.',
    'Skips are named: no GPS position, not within 25 m of a tree, already attached, not a JPEG photo, or over 40 MB.',
  ] },
  { id: 'insights-guide', date: 'December 18, 2026', time: '4:10 AM', title: 'Details on each sap day, and a guide with real pictures', points: [
    'On Today, hover over a bar under Sap days ahead, or tap it, to see that day\'s date, night low, day high, verdict and confidence. It works with the keyboard too.',
    'Numbers no longer has a Calculators button of its own. Calculators are the icon at the top of every screen.',
    'The Outlook and Numbers pictures in the User guide now show a forecast and a season, not an empty screen.',
    'The User guide now covers popups, full-screen photos, the fixed quick actions, the A to Z calculators and the research zip.',
  ] },
  { id: 'owner-settings-tidy', date: 'December 18, 2026', time: '3:45 AM', title: 'A shorter Owner dashboard and Settings', points: [
    'The Owner dashboard is in four groups: This season, Trees and land, Copies and sharing, and People. Sections inside each group are in alphabetical order.',
    'Sections start closed so you scroll less. The project rollup stays open, and Open problems opens by itself when there are any.',
    'Settings has folded sections: On this device, Account and Oregon State University. Nothing was removed.',
    'Sign out and the Accessibility statement sit side by side.',
  ] },
  { id: 'popups-and-tidy', date: 'December 18, 2026', time: '3:20 AM', title: 'Popups, progress bars and tidier screens', points: [
    'Messages such as "Saved" or "That did not work" now pop up at the bottom of the screen, with a check or a warning, and go by themselves. Close ends one sooner.',
    'Photo uploads show a bar with how many photos are done out of how many.',
    'Tap a tree photo to see it full screen. Tap again, press Close or Escape to go back.',
    'Quick actions stay in one order: Add a point, Find a tree, Log a boil, Map, Tank. Add a point opens the map ready to place one.',
    'Calculators are in alphabetical order, and charts no longer grow taller than the screen.',
    'Tree buttons sit side by side instead of one to a line.',
  ] },
  { id: 'research-fix', date: 'December 18, 2026', time: '2:50 AM', title: 'Research files arrive as one zip, and results stay in view', points: [
    'Make research files now saves one zip with the spreadsheet files and a README inside, so a browser no longer blocks it as several downloads.',
    'A message such as "Saved" or "That did not work" now stays at the top of the screen as you scroll, so you see it after pressing a button far down the page.',
    'Downloads work in Firefox and on phones that ignore links the page does not show.',
  ] },
  { id: 'walk-kept', date: 'December 18, 2026', time: '1:30 AM', title: 'A walked line survives a reload', points: [
    'If the page reloads or the phone sleeps while you walk a line, your points come back. Press Walk a line to carry on from where you are.',
    'Hide me during a walk now hides your dot too, and the walk keeps recording.',
    'A bad first GPS point no longer freezes the walk: two fixes that agree on a new place are trusted.',
    'The research report and the research files now have a Units choice: US units or Metric (litres, °C, centimetres).',
  ] },
  { id: 'units-everywhere', date: 'December 17, 2026', time: '8:05 PM', title: 'Metric and fluid ounces, all the way through', points: [
    'In Metric, the tank and tap forms now check what you type in litres and say so in litres, instead of gallons. Tap height is in centimetres.',
    'The calculators follow Units too, and Conversions now includes fluid ounces (US) both ways.',
    'On the map, tapping a tree or the tank while Measure is on measures from it instead of opening it. The Walk a line button stays even with no trees yet.',
    'Walking a line is steadier: a bounced GPS jump is ignored, Hide me no longer stops the walk, and if the GPS drops your points are kept so you can carry on.',
  ] },
  { id: 'gaia-tools', date: 'December 17, 2026', time: '7:20 PM', title: 'Slope, measure, walk a line, and metric', points: [
    'Settings now has Units: Imperial (the default) or Metric. Distances, heights, temperatures and volumes follow it. What is saved does not change.',
    'The map has a Slope button. It shades the ground by steepness, with a key that names each band, so you can see where a hose will run well. It needs signal.',
    'Each hose line has Check the downhill. It shows the line\'s ground profile, says whether sap will run all the way to the tank or where the line climbs, and reminds you the heights are a model good to a few metres.',
    'Measure: tap two places on the map to see the distance and how much higher or lower one is.',
    'Walk a line: tap it, walk the hose with your phone, and save it as a line. Points are kept only when the GPS is steady.',
    'A tree\'s photos now say where they were taken (the tree\'s spot) and link to the map.',
    'Sap and syrup volumes follow Units too: gallons or litres. Forms ask in the unit you chose and save the same amount as before.',
  ] },
  { id: 'research-report', date: 'December 17, 2026', time: '6:30 PM', title: 'A research report you can choose the parts of', points: [
    'Share with researchers now makes a PDF report as well as spreadsheet files. Tick the sections you want, add who it is for, and tap Make the report.',
    'It has the season in numbers, charts of tapping, sap and temperature, sugar by trunk size, each boil, and how complete the data is.',
    'It also sets out what Oregon State and the University of Washington measure on bigleaf maple, with their published figures, and says which of those things Tapline records and which it does not yet.',
    '"Record a measurement" on a tree now also takes sap from that tree, how many tap holes it has, tap height and whether it is gravity or vacuum. All are optional, and they go into the report and the files.',
    'Sugar readings taken at a tree and the trunk width you typed are in the spreadsheet files too. Names, notes and photos are never in either.',
  ] },
  { id: 'photos-zip', date: 'December 17, 2026', time: '6:00 PM', title: 'Photos from a zip, and a height check', points: [
    'Attach Gaia photos now takes one zip of photos as well as separate pictures.',
    'Photos are shrunk to about 150 KB at the best quality that fits, and the camera data, such as where you were standing, is removed.',
    'When you add a point, its GPS height is compared with the trees beside it. If it is far off, you are told before it saves, and can keep it or type the elevation.',
  ] },
  { id: 'add-point-here', date: 'December 17, 2026', time: '5:30 PM', title: 'Add a point where you stand', points: [
    'On the Map, "Add a point here" saves a new tree at your spot, with a name, species, tap plan, trunk width, notes and elevation like the others.',
    'It takes many GPS readings while you stand there and keeps the steadiest ones, so the spot and the height are as exact as the phone can make them. Stand still about 20 seconds.',
    'The height comes from the GPS. If you know the real elevation, type it in feet and it is used instead.',
    'Owners and operators can add points. It works with no signal and sends when you are back in range.',
  ] },
  { id: 'easier-access-3', date: 'December 17, 2026', time: '5:00 PM', title: 'Easier to read and to hear, part three', points: [
    'When a question opens in place, such as "Remove the repeat?", focus moves to it, and goes back to the button if you say No.',
    'After you press a form button, focus stays on it instead of jumping away.',
    'An invite problem now shows beside the email box.',
    'Picking a tree on the wide table is read out.',
    'The accessibility page now lists what was checked, what was not, and the known problems.',
  ] },
  { id: 'easier-access-2', date: 'December 17, 2026', time: '4:30 PM', title: 'Easier to read and to hear, part two', points: [
    'Messages such as "Saved" and "Working on it" are now spoken by screen readers.',
    'Download as PDF says it is working, says when it is saved, and says if it failed.',
    'The People list, the project rollup and the trees table have proper headers, and the rollup scrolls sideways on a small screen.',
    'People buttons say whose they are, and a sign-in error is tied to the email box.',
    'Guide pictures, links and the sign-in text are easier to see in both light and dark.',
  ] },
  { id: 'easier-access', date: 'December 17, 2026', time: '3:45 PM', title: 'Easier to see and to use with a keyboard', points: [
    'Focus stays on the button you used, so picking many trees by keyboard no longer jumps to the top.',
    'Each screen has its own title and moves focus to its heading.',
    'The focus ring, the Today weather line, selected buttons and a few labels are easier to read.',
    'While the map is full screen, Tab no longer reaches the bars hidden under it.',
  ] },
  { id: 'invites-once', date: 'December 17, 2026', time: '3:10 PM', title: 'Invites and copies, tidied', points: [
    'Opening People now closes the old invites of everyone already signed in. Someone who tries an invite twice is told it was already used.',
    'The full copy sends photos a few at a time, so it stays light on a phone.',
  ] },
  { id: 'safer-invites', date: 'December 17, 2026', time: '2:30 PM', title: 'Safer invites, lighter copies', points: [
    'An invite now works once. If someone is taken off and their old invite is still there, it cannot bring their account back.',
    'Saving a full copy sends the photos in several smaller files, so a big photo library no longer fills the phone\'s memory.',
    'The guide PDF no longer waits long on a weak connection: it leaves out pictures that are slow to load.',
  ] },
  { id: 'guide-pics', date: 'December 17, 2026', time: '3:30 PM', title: 'Guide with pictures, calculator icon', points: [
    'The User guide has a numbered contents list and pictures of the phone and computer screens, in the page and in the PDF.',
    'The calculator icon now looks like a calculator, and the account menu labels line up on the left.',
  ] },
  { id: 'guide-pdf', date: 'December 17, 2026', time: '3:00 PM', title: 'User guide as a PDF', points: [
    'The User guide has a Download as PDF button. The file carries the guide name, the version and release date, and page numbers.',
    'The guide now covers properties, the project rollup, Tidy, the season log and Coming soon editing.',
  ] },
  { id: 'tidy', date: 'December 17, 2026', time: '2:40 PM', title: 'Tidy, and many small fixes', points: [
    'The owner dashboard has a Tidy section. It finds trees imported twice and offers to remove the repeat, only after you say yes.',
    'Photos retry less often when the signal is poor, and the compass and map use less battery.',
    'Calculators keep what you typed, and the tree list shows distance whenever you are walking.',
  ] },
  { id: 'log-more', date: 'December 17, 2026', time: '2:10 PM', title: 'Bottling, trunk width, speaking notes, rollup', points: [
    'Log bottling at the tank: gallons of syrup bottled and a note for jars and grade. Numbers shows Syrup bottled and a table of every season.',
    'The owner can download the season log as a spreadsheet file: every collection, boil and bottling.',
    'Each tree can have its trunk width in inches, and the tree page says how many taps it holds.',
    'On phones that support it, a Speak the note button turns your voice into text. Only the words are saved.',
    'The owner dashboard has a rollup: both properties under one project name, with trees tapped and left to tap. Name the project under Properties.',
    'On Outlook, Did the sap match this? is one line, and the freeze and thaw graphic sits right below it.',
  ] },
  { id: 'properties', date: 'December 17, 2026', time: '1:10 PM', title: 'Trees grouped by property', points: [
    'The tree list now groups trees under the name of their property, such as House and Barn, instead of Patch A and Patch B.',
    'Compass and Calculators have icons at the top of every page, beside your picture.',
    'The owner names each patch once under Owner, Properties. Everyone sees the names.',
  ] },
  { id: 'one-line', date: 'December 17, 2026', time: '1:00 PM', title: 'One line each', points: [
    'On a computer every tree in Find a tree is one line, and Tap plan is a small list beside the Tapped and Paused buttons. Height above sea is now called Elevation.',
    'On Today, Last collected is on one line.',
    'Sap outlook: when the daily low is under 32° but no single hour is, the note now says "May dip below 32°". The two forecasts can differ by a degree or two.',
    'On a computer the side menu\'s pictures and words line up, counts sit at the right, and pages start under the maple leaf.',
  ] },
  { id: 'tidy-screens', date: 'December 17, 2026', time: '12:25 PM', title: 'Less scrolling, tidier menu, pictures in the guide', points: [
    'The "All sent" line is gone from every page. Tapline only speaks up when something is waiting to send.',
    'Outlook, Tank and Numbers use less height. The weather calendar link is at the top of Outlook and Calculators are under Numbers.',
    'The account menu is short enough to see on a phone without scrolling.',
    'In Compass you can search the list of points by name.',
    'The user guide has pictures: the top bar, the tabs, the sap glass and the map marks, and a new page on the compass, calculators and weather calendar.',
  ] },
  { id: 'soon-edit', date: 'December 17, 2026', time: '12:30 PM', title: 'Edit Coming soon', points: [
    'The owner can add, edit and delete entries in Coming soon on this page. Deleting asks first. Everyone can read the list.',
  ] },
  { id: 'one-address', date: 'December 17, 2026', time: '12:05 PM', title: 'One address', points: [
    'Tapline now lives only at tapline.brassandember.com. The old web.app address sends you there, keeping your place in the app.',
  ] },
  { id: 'menu-groups', date: 'December 17, 2026', time: '11:40 AM', title: 'Tidier menu, version numbers', points: [
    'The account menu is now in groups: Tools, Help and Account, with Owner or Operator pages in their own group. Weather calendar is in Tools.',
    'Every update now has a version number (shown on Latest updates and at the bottom of the menu), and Coming soon lists what is planned.',
  ] },
  { id: 'calculators', date: 'December 17, 2026', time: '11:25 AM', title: 'Calculators and a freeze chart', points: [
    'New Calculators page, set up for Pacific Northwest bigleaf maple (account menu, and the Tools row on Numbers): season estimate, sap to syrup, taps for a tree, when syrup is done, reverse osmosis and conversions. Type and the answer changes. Nothing is saved.',
    'The Sap outlook now has a Freeze and thaw chart for the week, with the 32° line.',
    'Numbers has a Tools row: Calculators, Weather calendar, Compass.',
  ] },
  { id: 'compass', date: 'December 17, 2026', time: '10:52 AM', title: 'Compass, logo home button, freeze note fix', points: [
    'New Compass (the compass icon at the top, and in the account menu): a heading dial that works with no signal, true or magnetic north, and your position. Pick a tree or the tank to see how far it is and which way to turn. On a tree in the map, press Compass.',
    'The maple leaf next to the Tapline name on every page takes you home.',
    'The hours below freezing no longer says "No hours" beside a low under 32°. When the hourly forecast and the daily low disagree it says "Brief dip below 32°".',
  ] },
  { id: 'operator-gaia', date: 'December 17, 2026', time: '10:45 AM', title: 'Gaia and research for operators', points: [
    'Operators now have a Gaia and research page in the account menu: import Gaia points, attach Gaia photos, export a GPX file for Gaia and make the research files.',
    'Operators can add and edit trees, lines and tanks that way. Only the owner can delete them, manage people, or save a copy of everything.',
  ] },
  { id: 'weather-calendar', date: 'December 17, 2026', time: '10:55 AM', title: 'Weather calendar', points: [
    'The Sap outlook has a Month calendar: every day with its low and high, how good a sap day it is or was forecast to be, and the gallons collected. Use the arrows for other months.',
    'Days ahead come from the forecast. Past days show the last forecast Tapline saved for that day, and only days the app was opened on have one.',
  ] },
  { id: 'people-edit', date: 'December 17, 2026', time: '10:40 AM', title: 'Edit people, cleaner owner dashboard', points: [
    'In People, press Edit on a row to change a name or role, remove an unused invite, or turn someone off.',
    'Every section on the owner dashboard now looks the same: one heading size, one fold, same spacing.',
  ] },
  { id: 'freeze-hours', date: 'December 17, 2026', time: '10:30 AM', title: 'Hours below freezing', points: [
    'The Sap outlook now shows how many hours each night is forecast below 32°F. It is for comparing with what your tanks give; it does not change the score yet.',
  ] },
  { id: 'update-times', date: 'December 17, 2026', time: '10:17 AM', title: 'Updates show the time', points: [
    'Each entry on Latest updates now shows the date and the time it was made, in Pacific time.',
  ] },
  { id: 'last-visit', date: 'December 17, 2026', time: '10:11 AM', title: 'Last visit is a real visit', points: [
    'Adding a photo or a note to a tree no longer counts as visiting it. Last visit moves only when someone taps, checks, pauses, resumes, removes, measures or reports a problem.',
  ] },
  { id: 'import-safe', date: 'December 17, 2026', time: '8:29 AM', title: 'Safer Gaia re-imports', points: [
    'A point renamed or nudged less than 1 m in Gaia stays the same tree. A new point next to an old one is added, never swapped in.',
  ] },
  { id: 'owner-tidy', date: 'December 17, 2026', time: '8:04 AM', title: 'Shorter owner dashboard, one-line people', points: [
    'The owner dashboard shows two number cards across, and the trees, problems and forecast lists fold away.',
    'People shows one line each: name, role, email and status. Add a name when you invite someone.',
    'Importing a Gaia file again no longer doubles a tree that was renamed or moved less than 3 m. The Tank screen\'s 7 days now count back from today.',
  ] },
  { id: 'field-polish', date: 'December 17, 2026', time: '7:56 AM', title: 'Easier to scan in the field', points: [
    'A red "N need you" bar floats above the tabs on every screen but Today, and takes you back to Today.',
    'The quick action tiles are bigger, and Tap trees shows how many trees are left.',
    'Every tree in the list says Tapped, Paused or Not tapped yet next to its dot.',
    'On the owner account, the Tank screen shows the last 7 days of gallons at the top.',
    'On a phone the tab bar is rounded and floats just above the edge. The install prompt now shows the Tapline icon.',
  ] },
  { id: 'osu-links', date: 'December 17, 2026', time: '7:47 AM', title: 'Oregon State links', points: [
    'Settings now links Oregon State\'s bigleaf maple guide, its farm direct marketing rules and its research program.',
  ] },
  { id: 'photos-install', date: 'December 17, 2026', time: '7:34 AM', title: 'Gaia photos, install prompt, tidier day lists', points: [
    'Owners: Owner > Attach Gaia photos to trees puts each geotagged photo on the nearest tree within 25 m.',
    'After you sign in, Tapline offers to install itself on your home screen. Not now hides it for 30 days.',
    'The sap days list and the Outlook rows now line up the same way on a phone, with the temperatures on one line.',
  ] },
  { id: 'tank-timeline', date: 'December 17, 2026', time: '5:47 AM', title: 'The season on the Tank screen', points: [
    'Owners see a strip of gallons per day, plus first taps, most trees tapped, best day and last collection.',
    'The maple leaf is now the Tapline icon in browser tabs and on the home screen.',
  ] },
  { id: 'tab-counts', date: 'December 17, 2026', time: '5:30 AM', title: 'Counts on the tabs', points: [
    'Today shows how many jobs need you, and the Map shows how many trees are still to tap.',
    'On a computer the side menu is grouped into Field and Season.',
  ] },
  { id: 'compact-numbers', date: 'December 17, 2026', time: '5:22 AM', title: 'Tighter Numbers', points: [
    'The number tiles on Numbers are smaller, so more fit on one screen.',
    'Sap-day bars are labelled with the weekday.',
  ] },
  { id: 'sap-bars', date: 'December 17, 2026', time: '5:17 AM', title: 'Sap days at a glance', points: [
    'A row of bars above the Sap days list: tall for a good run, short for none.',
    'Days past the first three are paler, because they are a guess.',
  ] },
  { id: 'season-mode', date: 'December 17, 2026', time: '5:04 AM', title: 'Season mode', points: [
    'A switch under the top card: Auto, Tapping, Collecting or Boiling.',
    'It puts the job of the moment first in Quick actions. Boiling adds a Log a boil button.',
    'Auto follows your trees: Tapping while any are left, Collecting after. Your pick is kept on this device.',
  ] },
  { id: 'needs-you', date: 'December 17, 2026', time: '4:39 AM', title: 'Today says what needs you', points: [
    'Today opens with a greeting and one line: how many things need you, or that nothing does.',
    'A Needs you card lists them: sap to collect, trees left to tap, and a good sap day coming tomorrow.',
    'Tap a row to go straight there. Fold the card away when you do not need it.',
  ] },
  { id: 'sap-confidence', date: 'December 16, 2026', time: '10:39 PM', title: 'Sap days: how far to trust them', points: [
    'Each day now says High, Medium or Low confidence: forecasts are sound for about two days, fair for four, then a guess.',
    'The first three days are the plan. Later days say Maybe, and are counted apart.',
    'A night within a few degrees of freezing lowers the confidence, because a small miss flips the day.',
  ] },
  { id: 'pictures', date: 'December 16, 2026', time: '10:25 PM', title: 'Pictures beside the words', points: [
    'Form fields, tree details, buttons and the owner pages now have a small picture beside their words.',
    'They are only a guide for the eye. Every label still says what it is in words.',
  ] },
  { id: 'account-menu', date: 'December 16, 2026', time: '10:12 PM', title: 'Account menu', points: [
    'Your picture (or your initials) is at the top right of every screen.',
    'It opens Colours (Auto, Light or Dark), Settings, Latest updates and Sign out in one place.',
    'Colours and Layout moved off the bottom of Today into the menu and Settings.',
  ] },
  { id: 'find-tree', date: 'December 16, 2026', time: '10:12 PM', title: 'Tap trees opens the search', points: [
    'The Tap trees tile on Today now opens the Trees list with the search box ready to type in.',
  ] },
  { id: 'patches', date: 'December 2026', time: '10:12 PM', title: 'Patches', points: [
    'The Trees list groups trees into lettered patches (Patch A, Patch B…) by how close they stand, biggest first.',
  ] },
  { id: 'boil-brix', date: 'December 2026', time: '10:12 PM', title: 'Boil log and Brix', points: [
    'Tank has a Log a boil button.',
    'Collections take an optional Brix (sugar) reading, and you can record a measurement on a tree.',
  ] },
  { id: 'sap-days', date: 'December 2026', time: '10:12 PM', title: 'Sap days ahead', points: [
    'Today lists the next seven days, each judged for sap from the forecast: a freezing night followed by a thaw is what you want.',
  ] },
  { id: 'map', date: 'December 2026', time: '10:12 PM', title: 'Map', points: [
    'Satellite, Street and Topo layers, a blue dot for where you are, and an offline copy of the map for the sugarbush.',
  ] },
];

export const latestUpdateId = (): string => UPDATES[0]!.id;
/** True when the newest entry has not been opened here yet. */
export const hasUnseenUpdate = (seen: string | null | undefined): boolean => seen !== latestUpdateId();

const esc = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export interface SoonRow { id: string; title: string; about: string; at: number }
/** Planned, not built. The owner edits the list on Latest updates; this is what shows until the first change. */
export const COMING_SOON: SoonRow[] = [
  { id: 'tidy', at: 1, title: 'Tidy cleanup on the Owner dashboard', about: 'Find and fix duplicate trees from repeat imports, orphan photos, stale invites and old weather snapshots, always asking before anything changes.' },
  { id: 'station', at: 2, title: 'Weather from the nearest station', about: 'A reading from the closest weather station next to the forecast, so you can see how the forecast did.' },
  { id: 'sugarbush', at: 3, title: 'More than one sugarbush', about: 'Add other properties, each with its own trees, tank and lines. The forecast and sap-day numbers will come from the weather at that property, not from the first one.' },
];

/** The saved list when the owner has made one, oldest first; otherwise the built-in one. */
/** The marker the owner's first change leaves, so an emptied list stays empty instead of bringing the built-in one back. */
export const SOON_MARK = '_custom';
export const soonList = (stored: SoonRow[] | null | undefined): SoonRow[] => {
  if (stored?.some((r) => r.id === SOON_MARK)) return stored.filter((r) => r.id !== SOON_MARK).sort((a, b) => a.at - b.at);
  return stored && stored.length ? [...stored].sort((a, b) => a.at - b.at) : COMING_SOON;
};

export interface SoonView { stored?: SoonRow[] | null; owner?: boolean; editing?: string; confirm?: string }

function soonForm(row: SoonRow | undefined): string {
  return `<li class="soon-edit"><form data-form="soon" data-ask="${row ? 'soon-edit' : 'soon-add'}|${esc(row?.id ?? '')}" novalidate>`
    + `<label><span class="lbl">Title</span><input type="text" name="title" value="${esc(row?.title ?? '')}" maxlength="80" autocomplete="off"></label>`
    + `<label><span class="lbl">What it is</span><textarea name="about" rows="3" maxlength="400">${esc(row?.about ?? '')}</textarea></label>`
    + `<div class="people-actions"><button type="submit" class="btn">Save</button><button type="button" class="btn btn-quiet" data-action="soon-cancel">Cancel</button></div></form></li>`;
}

function soonSection(v: SoonView): string {
  const rows = soonList(v.stored);
  const items = rows.map((c) => {
    if (v.owner && v.editing === c.id) return soonForm(c);
    const tools = !v.owner ? '' : v.confirm === c.id
      ? `<span class="soon-confirm" data-ask="soon-delete|${esc(c.id)}" tabindex="-1" role="group" aria-label="Confirm deleting ${esc(c.title)}">Delete this entry for good? <button type="button" class="btn" data-action="soon-delete-yes" data-id="${esc(c.id)}">Yes, delete</button> <button type="button" class="btn btn-quiet" data-action="soon-cancel">Keep it</button></span>`
      : `<span class="people-buttons"><button type="button" class="btn btn-quiet" data-action="soon-edit" data-id="${esc(c.id)}" aria-label="Edit ${esc(c.title)}">Edit</button><button type="button" class="btn btn-quiet" data-action="soon-delete" data-id="${esc(c.id)}" aria-label="Delete ${esc(c.title)}">Delete</button></span>`;
    return `<li><b>${esc(c.title)}.</b> ${esc(c.about)} ${tools}</li>`;
  });
  const add = v.owner ? (v.editing === 'new' ? soonForm(undefined) : '') : '';
  const addBtn = v.owner && v.editing !== 'new' ? '<p><button type="button" class="btn btn-quiet" data-action="soon-add">Add an entry</button></p>' : '';
  return `<article class="update"><h2 class="eyebrow">Coming soon</h2><ul class="soon-list">${add}${items.join('')}</ul>${addBtn}</article>`;
}

/** The release number: one per entry, counted from the oldest, so it goes up by itself with every new entry. */
export const versionOf = (index: number): string => `1.${UPDATES.length - index}`;
export const APP_VERSION = (): string => versionOf(0);

export function renderUpdates(view: SoonView = {}): string {
  const items = UPDATES.map((u, i) =>
    `<article class="update"><p class="eyebrow">v${versionOf(i)} · ${esc(u.date)}${u.time ? ` · ${esc(u.time)} Pacific` : ''}</p><h2>${esc(u.title)}</h2><ul>${u.points.map((p) => `<li>${esc(p)}</li>`).join('')}</ul></article>`).join('');
  const soon = soonSection(view);
  const top = UPDATES[0]!;
  const now = `<p class="soft app-version">Tapline v${APP_VERSION()} · updated ${esc(top.date)}${top.time ? `, ${esc(top.time)} Pacific` : ''}</p>`;
  return `<section class="updates"><h1>Latest updates</h1>${now}${soon}${items}</section>`;
}
