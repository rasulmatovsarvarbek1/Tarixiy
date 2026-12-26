export const DEFAULT_PROFILE_BACKGROUND_ID = 'default-fon1';

export const defaultProfileBackgrounds = [
  { id: 'default-fon1', title: 'Standart fon 1', src: '/profile-image/default-fon1.jpg', textTone: 'dark', isDefault: true },
  { id: 'default-fon2', title: 'Standart fon 2', src: '/profile-image/default-fon2.jpg', textTone: 'dark', isDefault: true },
  { id: 'default-fon3', title: 'Standart fon 3', src: '/profile-image/default-fon3.jpg', textTone: 'dark', isDefault: true },
];

export const profileBackgrounds = [
  ...defaultProfileBackgrounds,
  { id: 1, title: 'Oq bulutlar', src: '/profile-image/1.jpeg', textTone: 'dark' },
  { id: 3, title: 'Moviy osmon', src: '/profile-image/3.jpeg', textTone: 'dark' },
  { id: 4, title: 'Sakura shoxlari', src: '/profile-image/4.jpeg', textTone: 'dark' },
  { id: 5, title: 'Tog‘lar ostida quyosh', src: '/profile-image/5.jpeg', textTone: 'dark' },
  { id: 6, title: 'Dengiz torii', src: '/profile-image/6.jpg', textTone: 'dark' },
  { id: 7, title: 'Shimoliy yog‘du', src: '/profile-image/7.jpeg', textTone: 'light' },
  { id: 8, title: 'Pushti quyosh', src: '/profile-image/8.jpg', textTone: 'dark' },
  { id: 10, title: 'Yulduzli tog‘lar', src: '/profile-image/10.jpeg', textTone: 'light' },
  { id: 11, title: 'Yarim oy osmoni', src: '/profile-image/11.jpeg', textTone: 'light' },
  { id: 12, title: 'Eski xarita', src: '/profile-image/12.jpeg', textTone: 'dark' },
  { id: 13, title: 'Oyli dengiz', src: '/profile-image/13.jpeg', textTone: 'light' },
  { id: 14, title: 'Qutb yog‘dusi', src: '/profile-image/14.jpeg', textTone: 'dark' },
  { id: 15, title: 'Qora tuynuk', src: '/profile-image/15.jpg', textTone: 'light' },
  { id: 16, title: 'Moviy okean', src: '/profile-image/16.jpg', textTone: 'light' },
  { id: 17, title: 'Afsonaviy jang', src: '/profile-image/17.jpg', textTone: 'light' },
  { id: 18, title: 'Sirli qal’a', src: '/profile-image/18.jpg', textTone: 'dark' },
];

export function isDefaultProfileBackgroundId(id) {
  return defaultProfileBackgrounds.some((background) => background.id === id);
}

export function isPaidProfileBackgroundId(id) {
  return typeof id === 'number' && Number.isInteger(id) && id >= 10;
}

export function normalizeProfileBackgroundId(rawValue) {
  if (rawValue === null || rawValue === undefined || String(rawValue).trim() === '') {
    return DEFAULT_PROFILE_BACKGROUND_ID;
  }
  const text = String(rawValue).trim();
  if (isDefaultProfileBackgroundId(text)) {
    return text;
  }
  if (/^\d+$/.test(text)) {
    const num = Number(text);
    if (profileBackgrounds.some((background) => background.id === num)) {
      return num;
    }
  }
  return DEFAULT_PROFILE_BACKGROUND_ID;
}

export function resolveProfileBackground(rawValue) {
  const id = normalizeProfileBackgroundId(rawValue);
  return profileBackgrounds.find((background) => background.id === id)
    || defaultProfileBackgrounds[0];
}
