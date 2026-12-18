// The user guide. Guarantee: pure; fixed text, no data from anywhere; every section has an anchor in the contents list.
// Each statement here describes what the app does today: change this page in the same change as the feature.
// Copyright (c) Brass & Ember.
import { icon } from './icons';
import { glassSvg } from './field/glass';

/** A screen drawn from sample data (scripts/shots): the phone and the desktop view side by side. */
export interface Shot { name: string; caption: string }
interface Section { id: string; title: string; body: string; shots?: Shot[] }

const SHOT_SIZE = { phone: [390, 760], desk: [1280, 800] } as const;
const shotFig = (s: Shot): string => `<figure class="guide-shot"><div class="gs-row">`
  + `<img src="/guide/${s.name}-phone.jpg" width="${SHOT_SIZE.phone[0]}" height="${SHOT_SIZE.phone[1]}" loading="lazy" alt="${s.caption}, on a phone">`
  + `<img src="/guide/${s.name}-desk.jpg" width="${SHOT_SIZE.desk[0]}" height="${SHOT_SIZE.desk[1]}" loading="lazy" alt="${s.caption}, on a computer"></div>`
  + `<figcaption>${s.caption}. Sample trees and numbers.</figcaption></figure>`;

const figHead = (): string => '<div class="guide-fig" role="group" aria-label="The top of every screen">'
  + '<figure><img src="/icons/favicon-64.png" alt="" width="40" height="40"><figcaption>Maple leaf: home</figcaption></figure>'
  + `<figure><span class="gf-icon">${icon('compass')}</span><figcaption>Compass</figcaption></figure>`
  + `<figure><span class="gf-icon">${icon('calc')}</span><figcaption>Calculators</figcaption></figure>`
  + '<figure><span class="gf-avatar" aria-hidden="true">AB</span><figcaption>Your picture: account menu</figcaption></figure></div>';
const figTabs = (): string => '<div class="guide-fig" role="group" aria-label="The five tabs at the bottom"><div class="gf-tabs">'
  + ([['home', 'Today'], ['map', 'Map'], ['tank', 'Tank'], ['sun', 'Outlook'], ['chart', 'Numbers']] as const).map(([i, l]) => `<span>${icon(i)}${l}</span>`).join('') + '</div></div>';
const figGlass = (): string => '<div class="guide-fig gf-glass" role="group" aria-label="The sap glass, from empty to full">'
  + ([[0, 'No flow'], [3, 'Low'], [6, 'Moderate'], [9, 'Strong']] as const).map(([n, l]) => `<figure>${glassSvg(n, `g${n}`)}<figcaption>${l}</figcaption></figure>`).join('') + '</div>';
const figMap = (): string => '<div class="guide-fig" role="group" aria-label="What the map marks mean">'
  + '<figure class="gf-mark"><svg width="32" height="32" viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="8" fill="#fff" stroke="currentColor" stroke-width="3"/></svg><figcaption>A tree</figcaption></figure>'
  + '<figure class="gf-mark"><svg width="32" height="32" viewBox="0 0 32 32" aria-hidden="true"><rect x="7" y="7" width="18" height="18" rx="3" fill="currentColor"/></svg><figcaption>The tank</figcaption></figure>'
  + '<figure><svg width="32" height="32" viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="10" fill="#4a8cff" fill-opacity=".3"/><circle cx="16" cy="16" r="6" fill="#4a8cff" stroke="#fff" stroke-width="2"/></svg><figcaption>You</figcaption></figure></div>';

const SECTIONS: Section[] = [
  { id: 'start', title: 'Getting started', shots: [{ name: 'menu', caption: 'The account menu' }], body:
    figHead() + '<ol><li>Open the app address and choose <b>Sign in with Google</b>, or use the email link. Only people the owner has invited can get in.</li>'
    + '<li>Your role decides what you see: <b>operator</b> logs taps and sap, <b>expert</b> views and adds notes and measurements, <b>owner</b> sees everything.</li>'
    + '<li>Install it: after you sign in, Tapline offers to install. You can also use <b>Install Tapline</b> in the account menu (your picture, top right). On iPhone, tap Share, then Add to Home Screen.</li></ol>' },
  { id: 'today', title: 'Today', shots: [{ name: 'home', caption: 'Today' }], body:
    figGlass() + '<p>The first screen. It says what needs you now: trees left to tap, sap to collect, problems waiting. Below that are the sap days ahead.</p>'
    + '<ul><li><b>Sap days ahead</b> judges each day: Good run, Weak or No freeze. Sap runs when a night near or below freezing is followed by a thaw.</li>'
    + '<li>Under the list, one bar a day: tall for a good run, short for none. Hover over a bar, or tap it, to see that day\'s date, night low and day high, verdict and confidence. With a keyboard, Tab to a bar.</li>'
    + '<li><b>Quick actions</b> stay in one order, so each button is always where you left it: Add a point, Find a tree, Log a boil, Map, Tank. Add a point opens the map ready to place one.</li>'
    + '<li><b>Confidence</b> is how far to trust the forecast: high for about two days, medium for four, low after that.</li>'
    + '<li>The source of the temperatures is linked under the list. It is the National Weather Service forecast for the grid square at the tank, not a weather station reading.</li></ul>' },
  { id: 'map', title: 'Map and trees', shots: [{ name: 'trees', caption: 'The tree list' }], body:
    figMap() + '<ul><li><b>Map</b> shows every tree. Tap a tree for its sheet. The blue dot is you, and it works with no signal.</li>'
    + '<li>Switch the background between <b>Street</b>, <b>Topo</b> and <b>Satellite</b>. Save an area for offline use before you go out of signal.</li>'
    + '<li><b>Trees</b> is the same list in words: search it, filter by status, and see what is left to tap.</li>'
    + '<li>Trees are grouped by property (such as House and Barn). The owner names each patch of woods under Properties on the Owner dashboard.</li>'
    + '<li>On <b>Trees</b>, owners and operators can pick several trees and mark them Tapped, Paused or Resume together.</li></ul>' },
  { id: 'tools', title: 'Compass and calculators', body:
    '<ul><li><b>Compass</b> and <b>Calculators</b> have icons at the top, beside your picture. <b>Compass</b>: a heading dial. Choose a tree or the tank, search the list by name, and it points the way and says how far.</li>'
    + '<li><b>Weather calendar</b> is at the top of Outlook: every day of the month with its low, high and sap outlook.</li>'
    + '<li>The calculators, listed A to Z: season estimate, sap to syrup, taps for a tree, when syrup is done, reverse osmosis and conversions, set up for bigleaf maple. Nothing in them is saved.</li></ul>' },
  { id: 'boil', title: 'Tank, boiling and bottling', shots: [{ name: 'tank', caption: 'The Tank screen' }], body:
    '<ul><li>On the Tank screen: <b>Log a boil</b> (sap boiled and syrup made) and <b>Log bottling</b> (gallons or litres bottled, with jars and grade in the note).</li>'
    + '<li>Numbers shows Syrup made, Sap to syrup, Syrup bottled and a table of every season.</li>'
    + '<li>The owner can download the whole season log as a spreadsheet file from the Owner dashboard.</li>'
    + '<li>A tree\'s page has its trunk width in inches. Owners and operators can set it; it says how many taps the tree holds.</li>'
    + '<li>The <b>Speak the note</b> button appears on phones that can turn speech into text. Tapline keeps only the words.</li></ul>' },
  { id: 'log', title: 'Logging work', body:
    '<ol><li>Open a tree, then choose what happened: tap, check, pause, resume, remove, note, problem or measure.</li>'
    + '<li>Add a few words or a photo if it helps. A Brix reading goes on a measure.</li>'
    + '<li>Save. It is kept on the phone first, so it works with no signal and goes to the shared record when you are back in range.</li></ol>'
    + '<p>When you save, a short message pops up at the bottom of the screen ("Saved", or a warning if it did not work) and goes away by itself; Close ends it sooner. Photo uploads show a bar with how many photos are done. Tap a tree photo to see it full screen; tap again, press Close or Escape to go back.</p>'
    + '<p>At the tank, log a <b>collect</b> with the gallons or litres, a <b>boil</b> with the syrup made, or a <b>problem</b>. On Outlook, tell Tapline whether the forecast was <b>Spot on</b> or <b>Not so much</b>.</p>' },
  { id: 'outlook', title: 'Outlook and Numbers', shots: [{ name: 'outlook', caption: 'Outlook' }, { name: 'metrics', caption: 'Numbers' }], body:
    '<ul><li><b>Outlook</b> is the forecast with each sap day judged, and a weather calendar for the month at the top. The chart shows each day\'s low and high against freezing.</li>'
    + '<li><b>Numbers</b> shows the season so far: gallons or litres, syrup made, syrup bottled and a table of every season. Under each chart, Show the numbers opens the same figures as a table. Calculators are at the top of every screen, not here.</li></ul>' },
  { id: 'owner', title: 'For the owner', shots: [{ name: 'dashboard', caption: 'The owner dashboard' }], body:
    '<ul><li><b>Numbers</b> and the <b>Tank</b> screen show gallons or litres, the season timeline and the best days.</li>'
    + '<li><b>Owner dashboard</b> in the account menu holds people, imports and exports.</li>'
    + '<li><b>People:</b> invite someone by email and pick their role. Tapline sends no email; tell them the app address and they sign in with that email.</li>'
    + '<li><b>Gaia:</b> import a GPX file to add or update trees, or attach geotagged photos to the nearest tree within 25 m. Export a GPX file back for Gaia. Gaia puts an imported file in a new folder, so delete the old one.</li>'
    + '<li><b>Properties:</b> name each patch of woods, and give the whole sugarbush one project name. The dashboard rolls the properties up to it. Gallons are counted for the whole project, because there is one tank.</li>'
    + '<li><b>Tidy:</b> finds trees imported twice and removes the repeat only after you say yes. Logged events are never deleted.</li>'
    + '<li><b>Season log:</b> download every collection, boil and bottling as a spreadsheet file.</li>'
    + '<li><b>Latest updates:</b> the owner can edit the Coming soon list.</li>'
    + '<li><b>Research files:</b> make anonymous files for Oregon State. They come as one zip with the spreadsheet files and a README inside. They hold no names, notes or photos. A Units choice sets US units or Metric.</li></ul>' },
  { id: 'desktop', title: 'On a computer', body:
    '<ul><li>Settings has a <b>View</b> choice: Auto, Mobile, Tablet or Desktop. Desktop puts the tabs in a side rail and gives lists and tables more room.</li>'
    + '<li>The owner pages (Numbers, Dashboard, tree table) are laid out for a wide screen: click a column heading to sort.</li>'
    + '<li>Importing photos and GPX files is easiest from a computer, because a phone\'s photo picker can remove the position from a photo.</li></ul>' },
  { id: 'mobile', title: 'On a phone', body:
    figTabs() + '<ul><li>The five tabs are at the bottom: Today, Map, Tank, Outlook, Numbers. Badges count jobs that need you.</li>'
    + '<li>Use <b>Find me</b> on the map to start the blue dot. If it is off, turn Location on for Tapline in the phone settings.</li>'
    + '<li>On the map, one finger scrolls the page and two move the map. Open the map full screen to drag with one finger.</li>'
    + '<li>Keep the app installed and save the map area while you have signal; the woods often have none.</li></ul>' },
  { id: 'offline', title: 'With no signal', body:
    '<p>Logging, the map you saved, the blue dot and the last forecast all work. Owner tasks like imports and invites need signal and say so. A forecast older than a day is marked.</p>' },
  { id: 'look', title: 'Look and colors', body:
    '<p>Settings (account menu) has Light, Dark and Auto, kept on this device. The <b>Latest updates</b> page lists what changed and what is coming.</p>' },
  { id: 'help', title: 'Help', body:
    '<p>Something wrong? Tell the owner what you were doing and what the screen said. The accessibility statement is linked from Settings.</p>' },
];

/** The guide as plain blocks for the PDF: headings, paragraphs and bullets, with the pictures left out. */
export function guideBlocks(): { kind: 'h' | 'p' | 'img'; text: string }[] {
  const out: { kind: 'h' | 'p' | 'img'; text: string }[] = [{ kind: 'h', text: 'Contents' }, ...SECTIONS.map((s, i) => ({ kind: 'p' as const, text: `${i + 1}. ${s.title}` }))];
  const plain = (h: string): string => h.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, ' ').trim();
  for (const s of SECTIONS) {
    out.push({ kind: 'h', text: s.title });
    for (const sh of s.shots ?? []) out.push({ kind: 'img', text: `${sh.name}|${sh.caption}` });
    const body = s.body.replace(/<div class="guide-fig"[\s\S]*?<\/div>(?=<|$)/, '');
    let n = 0;
    for (const m of body.matchAll(/<(li|p)>([\s\S]*?)<\/\1>|<ol>|<ul>/g)) {
      if (m[0] === '<ol>' || m[0] === '<ul>') { n = 0; continue; }
      const t = plain(m[2] ?? '');
      if (!t) continue;
      if (m[1] === 'li') { n++; out.push({ kind: 'p', text: `- ${t}` }); } else out.push({ kind: 'p', text: t });
    }
  }
  return out;
}

export function renderGuide(): string {
  const toc = SECTIONS.map((s) => `<li><a href="#/guide" data-jump="${s.id}">${s.title}</a></li>`).join('');
  const body = SECTIONS.map((s) => `<section class="guide-sec" id="guide-${s.id}"><h2>${s.title}</h2>${(s.shots ?? []).map(shotFig).join('')}${s.body}</section>`).join('');
  return `<section class="guide"><div class="guide-head"><h1>User guide</h1><button type="button" class="btn btn-quiet" data-action="download-guide">Download as PDF</button></div>`
    + `<nav class="guide-contents" aria-label="In this guide"><h2 class="eyebrow">Contents</h2><ol class="guide-toc">${toc}</ol></nav>${body}</section>`;
}

export const GUIDE_IDS = SECTIONS.map((s) => s.id);
