import { check, done } from './_check.mjs';
import { readCatalogueType, filterCatalogueType } from '../lib/catalogue-type.js';

const meetings = [
  { id: 'multi', types: ['automation', 'internal_planning'] },
  { id: 'legacy', meeting_type: 'automation' },
  { id: 'other', types: ['onboarding'] },
  { id: 'empty', types: [] },
];
check('catalogue type accepts stable keys', readCatalogueType('automation'), 'automation');
check('unknown and repeated URL parameters cannot activate a filter',
  [readCatalogueType('wrong'), readCatalogueType(['automation'])], [null, null]);
check('a type includes multi-type meetings and legacy single-type rows',
  filterCatalogueType(meetings, 'automation').map(m => m.id), ['multi', 'legacy']);
check('no type excludes typed meetings',
  filterCatalogueType(meetings, '__untyped').map(m => m.id), ['empty']);
check('clearing filter restores every meeting', filterCatalogueType(meetings, null), meetings);
check('invalid types do not empty the catalogue', filterCatalogueType(meetings, 'wrong'), meetings);
done();
