// Entry forms for the things that need a number, words or a second yes. Guarantee: pure string output,
// everything escaped, plain words, and every form can be cancelled. Copyright (c) Brass & Ember.
import type { Line } from '../../domain/types';
import { lead, type IconName } from '../icons';
import { volUnit, volUnitCap, widthUnit } from '../../domain/units';

export const MAX_NOTE = 2000;

export type Entry =
  | { target: 'tree'; action: 'remove' | 'note' | 'problem' | 'measure'; treeId: string }
  | { target: 'tank'; action: 'collect' | 'boil' | 'bottle' | 'problem'; tankId: string }
  | { target: 'flow' };

const esc = (s: string): string =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

const CANCEL = '<button type="button" class="btn btn-quiet" data-action="entry-cancel">Cancel</button>';

/** A form label with a small picture before its words; the words alone still say what the field is. */
const lbl = (pic: IconName, text: string): string => `<span class="lbl">${lead(pic)}${text}</span>`;

const note = (label: string): string =>
  `<label>${lbl('note', label)}<textarea name="note" rows="3" maxlength="${MAX_NOTE}"></textarea></label>`
  + `<button type="button" class="btn btn-quiet" data-voice="note" hidden>${lead('mic')}Speak the note</button>`;

const brixField = `<label>${lbl('flask', 'Brix, sugar reading (optional)')}<input name="brix" inputmode="decimal" autocomplete="off"></label>`;

/** What research teams ask for about a tapped tree. All optional. */
const detailFields =
  `<label>${lbl('gallons', `Sap from this tree, ${volUnit()} (optional)`)}<input name="sapGal" inputmode="decimal" autocomplete="off"></label>` +
  `<label>${lbl('pin', 'Tap holes in this tree (optional)')}<input name="holes" inputmode="numeric" autocomplete="off"></label>` +
  `<label>${lbl('pin', `Tap height above the ground, ${widthUnit()} (optional)`)}<input name="heightIn" inputmode="decimal" autocomplete="off"></label>` +
  `<label>${lbl('drop', 'How the sap is collected (optional)')}<select name="system"><option value="">Not saying</option><option value="gravity">Gravity (bucket or tubing)</option><option value="vacuum">Vacuum</option></select></label>`;

const photoField = (photo?: string): string => photo
  ? `<p class="photo-chosen">Photo ready: ${esc(photo)}</p><button type="button" class="btn btn-quiet" data-action="photo-clear">Use a different photo</button>`
  : `<label>${lbl('camera', 'Add a photo (optional)')}<input type="file" name="photo" data-photo accept="image/*"></label>`;

const TITLES: Record<string, [title: string, save: string]> = {
  'tree-remove': ['Remove this tap?', 'Yes, remove the tap'],
  'tree-note': ['Add a note', 'Save the note'],
  'tree-problem': ['Report a problem', 'Save the problem'],
  'tree-measure': ['Record a measurement', 'Save the measurement'],
  'tank-collect': ['Log a collection', 'Save the collection'],
  'tank-boil': ['Log a boil', 'Save the boil'],
  'tank-bottle': ['Log bottling', 'Save the bottling'],
  'tank-problem': ['Report a problem', 'Save the problem'],
};

/** `photo` is the name of a picture already chosen for this entry, if any. */
export function renderEntry(entry: Entry, lines: Line[] = [], error = '', photo?: string): string {
  if (entry.target === 'flow') {
    const picks = Array.from({ length: 11 }, (_, n) =>
      `<button type="button" class="btn btn-field" data-action="flow-pick" data-value="${n}">${n}</button>`).join('');
    return `<section class="entry"><h3>How did the sap run, 0 to 10?</h3>` +
      `<p class="soft">0 is nothing, 10 is pouring.</p><div class="flow-picks">${picks}</div>${CANCEL}</section>`;
  }
  const [title, save] = TITLES[`${entry.target}-${entry.action}`]!;
  let fields = '';
  if (entry.action === 'remove') fields = '<p>This cannot be undone this season.</p>';
  else if (entry.action === 'note') fields = note('What did you see? (or add a photo)');
  else if (entry.action === 'measure') fields = brixField + detailFields + note('Anything else you measured? Include the unit.');
  else if (entry.action === 'problem') fields = note('What is wrong? (optional)');
  else if (entry.target === 'tank' && entry.action === 'boil') {
    fields = `<label>${lbl('gallons', `Sap boiled, ${volUnit()}`)}<input name="gallons" inputmode="decimal" autocomplete="off"></label>` +
      `<label>${lbl('drop', `Syrup made, ${volUnit()}`)}<input name="syrup" inputmode="decimal" autocomplete="off"></label>` + note('Notes (optional)');
  } else if (entry.target === 'tank' && entry.action === 'bottle') {
    fields = `<label>${lbl('gallons', `Syrup bottled, ${volUnit()}`)}<input name="gallons" inputmode="decimal" autocomplete="off"></label>` + note('Jars, sizes, grade (optional)');
  } else if (entry.target === 'tank') {
    const mine = lines.filter((l) => l.tankId === entry.tankId);
    fields = `<label>${lbl('gallons', volUnitCap())}<input name="gallons" inputmode="decimal" autocomplete="off"></label>` + brixField +
      (mine.length
        ? `<label>${lbl('pin', 'Line (optional)')}<select name="lineId"><option value="">Whole tank</option>${mine
            .map((l) => `<option value="${esc(l.id)}">${esc(l.name)}</option>`).join('')}</select></label>`
        : '');
  }
  if (entry.target === 'tree' && entry.action !== 'remove') fields += photoField(photo);
  const problem = error ? `<p class="flag" role="alert">${esc(error)}</p>` : '';
  return `<form class="entry" data-form="entry" novalidate><h3>${title}</h3>${fields}${problem}` +
    `<button type="submit" class="btn btn-field">${save}</button>${CANCEL}</form>`;
}
