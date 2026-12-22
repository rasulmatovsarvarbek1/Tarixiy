import assert from 'node:assert/strict';
import test from 'node:test';
import { syllabify } from './uzbekSyllabify.js';

const softHyphen = '\u00AD';

test('bo‘g‘inlarni o‘zbekcha undosh qoidalari bilan ajratadi', () => {
  assert.equal(syllabify('qurollar'), `qu${softHyphen}rol${softHyphen}lar`);
  assert.equal(
    syllabify('ajdodlarimizning'),
    `aj${softHyphen}dod${softHyphen}la${softHyphen}ri${softHyphen}miz${softHyphen}ning`,
  );
  assert.equal(syllabify('o‘zlashtirish'), `o‘z${softHyphen}lash${softHyphen}ti${softHyphen}rish`);
  assert.equal(
    syllabify('hunarmandchilikni'),
    `hu${softHyphen}nar${softHyphen}mand${softHyphen}chi${softHyphen}lik${softHyphen}ni`,
  );
});

test('qisqa, raqamli, katta harfli va lotincha bo‘lmagan so‘zlarni o‘zgartirmaydi', () => {
  assert.equal(syllabify('shahar'), 'shahar');
  assert.equal(syllabify('TARIXIY'), 'TARIXIY');
  assert.equal(syllabify('tarix2026'), 'tarix2026');
  assert.equal(syllabify('тарихшунослик'), 'тарихшунослик');
});

test('tutuq belgisini oldingi harf bilan birga qoldiradi', () => {
  const word = 'ma’lumotnoma';
  const result = syllabify(word);
  assert.equal(result.includes(`ma’${softHyphen}`), false);
  assert.equal(result.replaceAll(softHyphen, '').toLowerCase(), word);
});

test('tirelarni tinish belgilaridan tashqariga chiqarmaydi', () => {
  assert.equal(syllabify('(qurollar),'), `(qu${softHyphen}rol${softHyphen}lar),`);
});
