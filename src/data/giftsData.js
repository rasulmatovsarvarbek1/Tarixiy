export const giftsData = [
  // 1-guruh
  {
    id: 'toj',
    title: 'Qirollik Toji',
    category: 'Sovg\'alar',
    image: '/gifts/500.png',
    animClass: 'anim-glow',       // toj — oltin nur
    animDelay: '0s',
  },
  {
    id: 'sovga_qutisi',
    title: 'Sovg‘a Qutisi',
    category: 'Sovg\'alar',
    image: '/gifts/500 (2).png',
    animClass: 'anim-wiggle',     // sovg'a qutisi — tebranadi
    animDelay: '0.4s',
  },
  {
    id: 'raketa',
    title: 'Kosmik Raketa',
    category: 'Sovg\'alar',
    image: '/gifts/500 (3).png',
    animClass: 'anim-rocket',     // raketa — yuqoriga ko'tariladi
    animDelay: '0.8s',
  },
  {
    id: 'guldasta',
    title: 'Guldasta',
    category: 'Sovg\'alar',
    image: '/gifts/500 (4).png',
    animClass: 'anim-wiggle',     // guldasta — tebranadi
    animDelay: '1.2s',
  },
  {
    id: 'kubok',
    title: 'Zafar Kubogi',
    category: 'Sovg\'alar',
    image: '/gifts/500 (5).png',
    animClass: 'anim-glow',       // kubok — oltin nur
    animDelay: '1.6s',
  },

  // 2-guruh
  {
    id: 'qadimiy_xat',
    title: 'Qadimiy Xat',
    category: 'Tarixiy',
    image: '/gifts/800.png',
    animClass: 'anim-breathe',    // o'ram — nafas oladi
    animDelay: '0.2s',
  },
  {
    id: 'olmos',
    title: 'Olmos',
    category: 'Tarixiy',
    image: '/gifts/800 (2).png',
    animClass: 'anim-glow',       // olmos — nur taratadi
    animDelay: '0.6s',
  },
  {
    id: 'ayiqcha',
    title: 'Ayiqcha',
    category: 'Tarixiy',
    image: '/gifts/800 (3).png',
    animClass: 'anim-breathe',    // ayiqcha — nafas oladi
    animDelay: '1.0s',
  },
  {
    id: 'sakura',
    title: 'Sakura',
    category: 'Tarixiy',
    image: '/gifts/800 (4).png',
    animClass: 'anim-breathe',    // sakura — nafas oladi
    animDelay: '1.4s',
  },
  {
    id: 'feniks',
    title: 'Feniks',
    category: 'Tarixiy',
    image: '/gifts/800 (5).png',
    animClass: 'anim-float',      // feniks — suzadi
    animDelay: '1.8s',
  },

  // 3-guruh
  {
    id: 'pegas',
    title: 'Pegas',
    category: 'Afsonaviy',
    image: '/gifts/1000.png',
    animClass: 'anim-float',      // pegas — suzadi
    animDelay: '0s',
  },
  {
    id: 'sfinks',
    title: 'Sfinks',
    category: 'Afsonaviy',
    image: '/gifts/1000 (2).png',
    animClass: 'anim-breathe',    // sfinks — nafas oladi
    animDelay: '0.5s',
  },
  {
    id: 'ajdar',
    title: 'Ajdar',
    category: 'Afsonaviy',
    image: '/gifts/1000 (3).png',
    animClass: 'anim-glow',       // ajdar — oltin nur
    animDelay: '1.0s',
  },
  {
    id: 'qum_soati',
    title: 'Qum Soati',
    category: 'Afsonaviy',
    image: '/gifts/1000 (4).png',
    animClass: 'anim-glow',       // qum soati — oltin nur
    animDelay: '1.5s',
  },
  {
    id: 'qasr',
    title: 'Qasr',
    category: 'Afsonaviy',
    image: '/gifts/1000 (5).png',
    animClass: 'anim-float',      // qasr — suzadi
    animDelay: '2.0s',
  },

  // 4-guruh
  {
    id: 'oltin_tanga',
    title: 'Oltin Tanga',
    category: 'Eksklyuziv',
    image: '/gifts/15000.png',
    animClass: 'anim-spin',       // tanga — aylanadi
    animDelay: '0s',
  },
  {
    id: 'dubulga',
    title: 'Dubulga',
    category: 'Eksklyuziv',
    image: '/gifts/15000 (2).png',
    animClass: 'anim-glow',       // dubulga — oltin nur
    animDelay: '0.7s',
  },
  {
    id: 'sehrli_chiroq',
    title: 'Sehrli Chiroq',
    category: 'Eksklyuziv',
    image: '/gifts/15000 (3).png',
    animClass: 'anim-glow',       // chiroq — oltin nur
    animDelay: '1.3s',
  },
  {
    id: 'taxt',
    title: 'Oltin Taxt',
    category: 'Eksklyuziv',
    image: '/gifts/15000 (4).png',
    animClass: 'anim-glow',       // taxt — oltin nur
    animDelay: '1.9s',
  },
];

export const giftsById = Object.fromEntries(giftsData.map((gift) => [gift.id, gift]));
