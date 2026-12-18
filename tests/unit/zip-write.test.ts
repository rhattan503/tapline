import { describe, it, expect } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { crc32, makeZip } from '../../src/domain/zipWrite';

describe('writing a zip', () => {
  it('has the standard CRC-32 of 123456789', () => {
    expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xcbf43926);
  });
  it('is read back exactly by a real unzip, names and text with accents included', () => {
    const files = [{ name: 'a.csv', text: 'x,y\n1,2\n' }, { name: 'README.txt', text: 'Température °C, litres\n' }];
    const dir = mkdtempSync(join(tmpdir(), 'zw-'));
    const file = join(dir, 't.zip');
    writeFileSync(file, makeZip(files));
    const out = execFileSync('python3', ['-I', '-c', 'import sys,zipfile;z=zipfile.ZipFile(sys.argv[1]);assert z.testzip() is None;print("\\n".join(n+"="+z.read(n).decode().replace("\\n","|") for n in z.namelist()))', file]).toString().trim().split('\n');
    expect(out).toEqual(['a.csv=x,y|1,2|', 'README.txt=Température °C, litres|']);
  });
  it('gives the same bytes for the same files, and a valid empty zip for none', () => {
    expect(makeZip([{ name: 'a', text: 'b' }])).toEqual(makeZip([{ name: 'a', text: 'b' }]));
    expect(makeZip([]).length).toBe(22);
  });
});
