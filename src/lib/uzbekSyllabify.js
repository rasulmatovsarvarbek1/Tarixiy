const APOSTROPHES = new Set(["'", '‘', '’', 'ʻ', 'ʼ']);
const LATIN_UZBEK_WORD = /^[A-Za-z'‘’ʻʼ]+$/;
const WORD_WITH_PUNCTUATION = /^([^\p{L}\p{N}]*)([\p{L}\p{N}][\p{L}\p{N}'‘’ʻʼ]*)([^\p{L}\p{N}]*)$/u;
const SOFT_HYPHEN = '\u00AD';

function tokenize(word) {
  const characters = Array.from(word);
  const units = [];

  for (let index = 0; index < characters.length; index += 1) {
    const character = characters[index];
    if (!/[a-z]/i.test(character)) return null;

    const lowerCharacter = character.toLowerCase();
    const next = characters[index + 1] || '';
    const lowerNext = next.toLowerCase();

    if (APOSTROPHES.has(next) && ['o', 'g'].includes(lowerCharacter)) {
      units.push({ text: character + next, vowel: lowerCharacter === 'o', tutuq: false });
      index += 1;
      continue;
    }

    if (['s', 'c', 'n'].includes(lowerCharacter)
      && ((lowerCharacter === 's' && lowerNext === 'h')
        || (lowerCharacter === 'c' && lowerNext === 'h')
        || (lowerCharacter === 'n' && lowerNext === 'g'))) {
      units.push({ text: character + next, vowel: false, tutuq: false });
      index += 1;
      continue;
    }

    let text = character;
    const tutuq = APOSTROPHES.has(next);
    if (tutuq) {
      text += next;
      index += 1;
    }
    units.push({
      text,
      vowel: ['a', 'e', 'i', 'o', 'u'].includes(lowerCharacter),
      tutuq,
    });
  }

  return units;
}

export function syllabify(word) {
  if (typeof word !== 'string' || !word) return word;

  const match = word.match(WORD_WITH_PUNCTUATION);
  if (!match) return word;

  const [, prefix, core, suffix] = match;
  if (!LATIN_UZBEK_WORD.test(core)) return word;

  const letters = core.replace(/[’‘ʻʼ']/g, '');
  if (!/[a-z]/i.test(letters) || letters === letters.toUpperCase()) return word;

  const units = tokenize(core);
  if (!units || units.length < 7) return word;

  const vowels = units.reduce((indices, unit, index) => {
    if (unit.vowel) indices.push(index);
    return indices;
  }, []);
  const breaks = new Set();

  for (let index = 0; index < vowels.length - 1; index += 1) {
    const leftVowel = vowels[index];
    const rightVowel = vowels[index + 1];
    const consonantCount = rightVowel - leftVowel - 1;
    if (consonantCount === 0) continue;

    const finalConsonant = units[rightVowel - 1].text.toLowerCase();
    const boundary = consonantCount === 1
      ? leftVowel + 1
      : ['ch', 'sh', 'ng'].includes(finalConsonant)
        ? rightVowel - 1
        : leftVowel + 2;
    const remaining = units.length - boundary;
    const finalNi = units.slice(boundary).map((unit) => unit.text.toLowerCase()).join('') === 'ni';
    if (boundary < 2 || (remaining < 3 && !(remaining === 2 && finalNi))) continue;
    if (units[boundary - 1]?.tutuq) continue;

    breaks.add(boundary);
  }

  if (!breaks.size) return word;

  const syllables = [];
  let syllable = '';
  units.forEach((unit, index) => {
    if (breaks.has(index)) {
      syllables.push(syllable);
      syllable = '';
    }
    syllable += unit.text;
  });
  syllables.push(syllable);

  return `${prefix}${syllables.join(SOFT_HYPHEN)}${suffix}`;
}
