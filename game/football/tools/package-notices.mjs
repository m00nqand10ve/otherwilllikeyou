/** Ship the EPL notice and the exact unmodified simulation source alongside each static build. */
import { copyFileSync, cpSync, mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url));
mkdirSync(root+'dist/licenses',{recursive:true});
copyFileSync(root+'vendor/open-clutch-xi/LICENSE',root+'dist/licenses/Open-Clutch-XI-EPL-2.0.txt');
copyFileSync(root+'vendor/open-clutch-xi/NOTICE.md',root+'dist/licenses/Open-Clutch-XI-NOTICE.md');
for(const area of ['core','sim'])cpSync(root+'vendor/open-clutch-xi/src/'+area,root+'dist/source/open-clutch-xi/'+area,{recursive:true});
writeFileSync(root+'dist/licenses/SOURCE.txt',
  'Open Clutch XI — Copyright (c) 2026 Christopher Guindon\n'+
  'License: EPL-2.0; no secondary licenses declared.\n'+
  'Source: https://github.com/chrisguindon/open-clutch-xi/tree/9760ac92ff9298946f8520c92ea006dfa530d2e9\n'+
  'Included unmodified modules: src/core and src/sim (also supplied in ../source/open-clutch-xi).\n'+
  'src/game/frames.ts is used for snapshots and supplied below.\n'+
  'No upstream player models, fonts, sounds, flags, stadium or renderer are used.\n'+
  'Campus changes live in the separate football/src adapter and presentation.\n');
mkdirSync(root+'dist/source/open-clutch-xi/game',{recursive:true});
copyFileSync(root+'vendor/open-clutch-xi/src/game/frames.ts',root+'dist/source/open-clutch-xi/game/frames.ts');
console.log('Packaged EPL licence, notice and exact simulation source.');
