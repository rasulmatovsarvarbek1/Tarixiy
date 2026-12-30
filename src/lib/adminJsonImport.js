import { requireSupabase } from './supabase';

export const TABLE_MAP = {
  levels: 'levels',
  lessons: 'lessons',
  savollar: 'test_savollari',
};

export const FIELD_MAP = {
  levels: {
    id: 'id',
    sinf: 'sinf',
    tartib: 'tartib',
    nom: 'nom',
  },
  lessons: {
    id: 'id',
    level_id: 'level_id',
    tartib: 'tartib',
    fan: 'fan',
    sarlavha: 'sarlavha',
    muqova: 'muqova',
    bloklar: 'bloklar',
    holat: 'holat',
  },
  savollar: {
    id: 'id',
    dars_id: 'dars_id',
    matn: 'matn',
    variantlar: 'variantlar',
    togri: 'togri',
    izoh: 'izoh',
    qiyinlik: 'qiyinlik',
    faol: 'faol',
  },
};

function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isUuid(value) {
  return typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

function requireArray(value, name) {
  if (!Array.isArray(value)) {
    throw new Error(`${name} massivi bo‘lishi kerak.`);
  }
  return value;
}

function validateLevel(level, index) {
  if (!isObject(level)) throw new Error(`${index + 1}-level obyektdan iborat emas.`);
  const sinf = level.sinf ?? level.grade;
  const nom = level.nom ?? level.name ?? level.title;
  if (!Number.isInteger(Number(sinf)) || Number(sinf) < 1) {
    throw new Error(`${index + 1}-level uchun sinf musbat butun son bo‘lishi kerak.`);
  }
  if (typeof nom !== 'string' || !nom.trim()) {
    throw new Error(`${index + 1}-level uchun nom bo‘sh bo‘lmasligi kerak.`);
  }
  return {
    ...(isUuid(level.id ?? level.level_id) ? { [FIELD_MAP.levels.id]: level.id ?? level.level_id } : {}),
    [FIELD_MAP.levels.sinf]: Number(sinf),
    [FIELD_MAP.levels.tartib]: Number.isInteger(Number(level.tartib ?? level.order ?? 1))
      ? Number(level.tartib ?? level.order ?? 1)
      : 1,
    [FIELD_MAP.levels.nom]: nom.trim(),
  };
}

function validateLesson(lesson, levelId, index) {
  if (!isObject(lesson)) throw new Error(`${index + 1}-dars obyektdan iborat emas.`);
  const title = lesson.sarlavha ?? lesson.title ?? lesson.name;
  if (typeof title !== 'string' || !title.trim()) {
    throw new Error(`${index + 1}-dars uchun sarlavha bo‘sh bo‘lmasligi kerak.`);
  }
  const fan = lesson.fan ?? lesson.subject ?? 'jahon';
  if (!['jahon', 'ozbekiston'].includes(fan)) {
    throw new Error(`${index + 1}-dars fan qiymati “jahon” yoki “ozbekiston” bo‘lishi kerak.`);
  }
  const holat = lesson.holat ?? lesson.status ?? 'qoralama';
  if (!['qoralama', 'elon_qilingan'].includes(holat)) {
    throw new Error(`${index + 1}-dars holati “qoralama” yoki “elon_qilingan” bo‘lishi kerak.`);
  }
  const tartib = Number(lesson.tartib ?? lesson.order);
  if (!Number.isInteger(tartib) || tartib < 1) {
    throw new Error(`${index + 1}-darsda "tartib" yozilmagan yoki noto‘g‘ri.`);
  }

  return {
    ...(isUuid(lesson.id ?? lesson.lesson_id) ? { [FIELD_MAP.lessons.id]: lesson.id ?? lesson.lesson_id } : {}),
    [FIELD_MAP.lessons.level_id]: levelId,
    [FIELD_MAP.lessons.tartib]: tartib,
    [FIELD_MAP.lessons.fan]: fan,
    [FIELD_MAP.lessons.sarlavha]: title.trim(),
    [FIELD_MAP.lessons.muqova]: isObject(lesson.muqova ?? lesson.cover) ? (lesson.muqova ?? lesson.cover) : {},
    [FIELD_MAP.lessons.bloklar]: Array.isArray(lesson.bloklar ?? lesson.blocks) ? (lesson.bloklar ?? lesson.blocks) : [],
    [FIELD_MAP.lessons.holat]: holat,
  };
}

function validateQuestion(question, lessonIdMap, index) {
  if (!isObject(question)) throw new Error(`${index + 1}-savol obyektdan iborat emas.`);
  const sourceLessonId = question.dars_id ?? question.lesson_id ?? question.lessonId;
  if (!sourceLessonId) throw new Error(`${index + 1}-savolda dars identifikatori (lessonId) kerak.`);
  const lessonId = lessonIdMap.get(String(sourceLessonId)) ?? sourceLessonId;
  if (lessonIdMap.size > 0 && !Array.from(lessonIdMap.values()).includes(String(lessonId))) {
    throw new Error(`${index + 1}-savol uchun dars identifikatori JSONdagi darslar bilan mos emas.`);
  }
  const matn = question.matn ?? question.text;
  if (typeof matn !== 'string' || matn.trim().length < 10 || matn.trim().length > 300) {
    throw new Error(`${index + 1}-savol matni 10–300 belgi orasida bo‘lishi kerak.`);
  }
  const variantlar = question.variantlar ?? question.options ?? question.variants;
  if (!Array.isArray(variantlar) || variantlar.length !== 4) {
    throw new Error(`${index + 1}-savolda aynan 4 ta variant bo‘lishi kerak.`);
  }
  const cleanedVariants = variantlar.map((item) => typeof item === 'string' ? item.trim() : '');
  if (cleanedVariants.some((item) => !item || item.length > 120)) {
    throw new Error(`${index + 1}-savolning barcha variantlari 1–120 belgi bo‘lishi kerak.`);
  }
  if (new Set(cleanedVariants.map((item) => item.toLocaleLowerCase())).size !== 4) {
    throw new Error(`${index + 1}-savol variantlari takrorlanmasligi kerak.`);
  }
  const togri = Number(question.togri ?? question.correct_index ?? question.correctIndex);
  if (!Number.isInteger(togri) || togri < 0 || togri > 3) {
    throw new Error(`${index + 1}-savol uchun to‘g‘ri variant 0–3 butun son bo‘lishi kerak.`);
  }
  const izoh = question.izoh ?? question.explanation ?? null;
  if (izoh !== null && (typeof izoh !== 'string' || izoh.length > 300)) {
    throw new Error(`${index + 1}-savol izohi 300 belgidan oshmasligi kerak.`);
  }
  const qiyinlik = Number(question.qiyinlik ?? question.difficulty ?? 1);
  if (![1, 2, 3].includes(qiyinlik)) {
    throw new Error(`${index + 1}-savol qiyinligi 1, 2 yoki 3 bo‘lishi kerak.`);
  }

  return {
    ...(isUuid(question.id ?? question.question_id) ? { [FIELD_MAP.savollar.id]: question.id ?? question.question_id } : {}),
    [FIELD_MAP.savollar.dars_id]: lessonId,
    [FIELD_MAP.savollar.matn]: matn.trim(),
    [FIELD_MAP.savollar.variantlar]: cleanedVariants,
    [FIELD_MAP.savollar.togri]: togri,
    [FIELD_MAP.savollar.izoh]: typeof izoh === 'string' && izoh.trim() ? izoh.trim() : null,
    [FIELD_MAP.savollar.qiyinlik]: qiyinlik,
    [FIELD_MAP.savollar.faol]: question.faol ?? question.active ?? true,
  };
}

export function parseAndValidateAdminJson(jsonText) {
  let parsed;
  try {
    parsed = JSON.parse(jsonText);
  } catch (error) {
    throw new Error(`JSON formati noto‘g‘ri: ${error.message}`);
  }

  const levelInput = parsed.levels ?? (parsed.level ? [parsed.level] : null);
  if (!levelInput) throw new Error('JSONda “levels” massivi yoki “level” obyekti bo‘lishi kerak.');
  const levels = requireArray(levelInput, 'levels');
  if (levels.length === 0) throw new Error('Kamida bitta level kerak.');

  const lessonsInput = parsed.lessons ?? [];
  const lessons = requireArray(lessonsInput, 'lessons');
  const savollarInput = parsed.savollar ?? parsed.questions ?? [];
  const savollar = requireArray(savollarInput, 'savollar');

  return {
    levels: levels.map(validateLevel),
    lessons,
    savollar,
  };
}

export async function importAdminJson(jsonText) {
  const parsed = parseAndValidateAdminJson(jsonText);
  const client = requireSupabase();

  // Bazaga yozishdan oldin JSONni tekshirish
  const preMap = new Map();
  parsed.lessons.forEach((source, index) => {
    validateLesson(source, null, index);
    const sourceId = source.id ?? source.lesson_id;
    if (sourceId) preMap.set(String(sourceId), String(sourceId));
  });
  parsed.savollar.forEach((question, index) => validateQuestion(question, preMap, index));

  let levelId = null;
  for (let index = 0; index < parsed.levels.length; index += 1) {
    const level = parsed.levels[index];
    const { data, error } = await client
      .from(TABLE_MAP.levels)
      .upsert(level, { onConflict: level.id ? 'id' : 'sinf,tartib' })
      .select('id')
      .maybeSingle();
    if (error) throw new Error(`Level bazaga saqlanmadi: ${error.message}`);
    if (!data) throw new Error('Level saqlanmadi: ruxsat yo‘q yoki yozuv qaytmadi.');
    if (index === 0) levelId = data.id;
  }

  // Avval hamma darsni tekshiramiz, keyin yozamiz
  const plan = [];
  const usedOrders = new Set();
  for (let index = 0; index < parsed.lessons.length; index += 1) {
    const source = parsed.lessons[index];
    const lesson = validateLesson(source, levelId, index);
    if (usedOrders.has(lesson.tartib)) {
      throw new Error(`JSONda ${lesson.tartib}-tartib ikki marta yozilgan.`);
    }
    usedOrders.add(lesson.tartib);

    let query = client.from(TABLE_MAP.lessons).select('id, sarlavha, bloklar');
    query = lesson.id
      ? query.eq('id', lesson.id)
      : query.eq('level_id', levelId).eq('tartib', lesson.tartib);
    const { data: rows, error } = await query;
    if (error) throw new Error(`Darsni tekshirib bo‘lmadi: ${error.message}`);
    if (rows.length > 1) {
      throw new Error(`${lesson.tartib}-o‘rinda bir nechta dars bor. Avval bazani tozalang.`);
    }

    const old = rows[0];
    if (old?.bloklar?.length) {
      if (old.sarlavha.trim() !== lesson.sarlavha) {
        throw new Error(`${lesson.tartib}-o‘rinda boshqa dars bor: "${old.sarlavha}".`);
      }
      if (!lesson.bloklar.length) {
        throw new Error(`"${lesson.sarlavha}" matni bo‘sh bloklar bilan o‘chib ketadi.`);
      }
    }
    plan.push({ source, lesson: old ? { ...lesson, id: old.id } : lesson });
  }

  const lessonIdMap = new Map();
  for (const { source, lesson } of plan) {
    const request = lesson.id
      ? client.from(TABLE_MAP.lessons).upsert(lesson, { onConflict: 'id' })
      : client.from(TABLE_MAP.lessons).insert(lesson);
    const { data, error } = await request.select('id').maybeSingle();
    if (error) throw new Error(`Dars bazaga saqlanmadi: ${error.message}`);
    if (!data) throw new Error('Dars saqlanmadi: ruxsat yo‘q yoki yozuv qaytmadi.');
    lessonIdMap.set(String(data.id), String(data.id));
    const sourceId = source.id ?? source.lesson_id;
    if (sourceId) lessonIdMap.set(String(sourceId), String(data.id));
  }

  // Takroriy savollarni qo‘shmaslik
  const newQuestions = [];
  for (let index = 0; index < parsed.savollar.length; index += 1) {
    const question = validateQuestion(parsed.savollar[index], lessonIdMap, index);
    const { data, error } = await client
      .from(TABLE_MAP.savollar)
      .select('id')
      .eq('dars_id', question.dars_id)
      .eq('matn', question.matn)
      .limit(1);
    if (error) throw new Error(`Savolni tekshirib bo‘lmadi: ${error.message}`);
    if (!data.length) newQuestions.push(question);
  }
  if (newQuestions.length > 0) {
    const { error } = await client.from(TABLE_MAP.savollar).insert(newQuestions);
    if (error) throw new Error(`Savollar bazaga saqlanmadi: ${error.message}`);
  }

  return {
    levelsImported: parsed.levels.length,
    lessonsImported: plan.length,
    questionsImported: newQuestions.length,
  };
}