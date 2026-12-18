import { MissionDef, PlayerProgress, ZoneMeta } from './types';

export const ZONES: ZoneMeta[] = [
  {
    id: 'home',
    name: 'المنزل',
    subtitle: 'بداية الرحلة',
    center: [0, 14],
    radius: 7.5,
    color: '#c98856',
    accent: '#f5b942',
    signIds: ['l_alif', 'l_meem', 'l_sheen'],
    missionId: 'm_home',
  },
  {
    id: 'school',
    name: 'المدرسة',
    subtitle: 'عالم الحروف',
    center: [-16, 4],
    radius: 8,
    color: '#b47b4a',
    accent: '#e8a84a',
    signIds: ['l_baa', 'l_taa', 'l_thaa', 'l_seen', 'l_sheen'],
    missionId: 'm_school',
  },
  {
    id: 'garden',
    name: 'الحديقة',
    subtitle: 'أرقام الطبيعة',
    center: [16, 4],
    radius: 8,
    color: '#6f9b5e',
    accent: '#f2bd4e',
    signIds: ['n_1', 'n_2', 'n_3', 'n_4', 'n_5'],
    missionId: 'm_garden',
  },
  {
    id: 'library',
    name: 'المكتبة',
    subtitle: 'كنوز الكلمات',
    center: [-14, -14],
    radius: 7.5,
    color: '#7f5234',
    accent: '#f5b942',
    signIds: ['l_kaf', 'l_lam', 'l_waw', 'l_yaa'],
    missionId: 'm_library',
  },
  {
    id: 'shop',
    name: 'المتجر',
    subtitle: 'حساب وعدّ',
    center: [14, -14],
    radius: 7.5,
    color: '#d98a5f',
    accent: '#f5b942',
    signIds: ['n_0', 'n_6', 'n_7', 'n_8', 'n_9', 'n_10'],
    missionId: 'm_shop',
  },
  {
    id: 'playground',
    name: 'ساحة الألعاب',
    subtitle: 'تحدي المرح',
    center: [0, -18],
    radius: 7.5,
    color: '#e59d54',
    accent: '#ffcf66',
    signIds: ['l_jeem', 'l_haa', 'l_khaa', 'l_dal', 'l_raa'],
    missionId: 'm_playground',
  },
];

export const MISSIONS: MissionDef[] = [
  {
    id: 'm_home',
    zoneId: 'home',
    title: 'ترحيب المنزل',
    npcName: 'لوحة المنزل',
    npcRole: 'محطة البداية',
    greeting:
      'مرحبًا بك في عالم «مُشار»! شاهد شخصيتك تؤدي حروف اسم مُشار: الألف والميم والشين.',
    targetSigns: ['l_alif', 'l_meem', 'l_sheen'],
    rewardStars: 3,
    rewardCoins: 15,
    badgeId: 'b_home',
    badgeName: 'نجم البداية',
    questionPrompt: 'أي حرف يبدأ به اسم كلمة «مُشار»؟',
    correctWord: 'ميم',
    options: [
      { word: 'ميم (م)', signId: 'l_meem', isCorrect: true },
      { word: 'شين (ش)', signId: 'l_sheen', isCorrect: false },
      { word: 'ألف (أ)', signId: 'l_alif', isCorrect: false },
    ],
  },
  {
    id: 'm_school',
    zoneId: 'school',
    title: 'حروف المدرسة',
    npcName: 'الأستاذة نورة',
    npcRole: 'معلمة لغة الإشارة',
    greeting:
      'أهلًا ببطلنا الصغير! تعلّم معي اليوم إشارات الباء والتاء والثاء والسين.',
    targetSigns: ['l_baa', 'l_taa', 'l_thaa', 'l_seen'],
    rewardStars: 4,
    rewardCoins: 20,
    badgeId: 'b_school',
    badgeName: 'بطل الحروف',
    questionPrompt: 'أي حرف نستخدمه لنبدأ كلمة «بيت»؟',
    correctWord: 'باء',
    options: [
      { word: 'باء (ب)', signId: 'l_baa', isCorrect: true },
      { word: 'تاء (ت)', signId: 'l_taa', isCorrect: false },
      { word: 'سين (س)', signId: 'l_seen', isCorrect: false },
    ],
  },
  {
    id: 'm_garden',
    zoneId: 'garden',
    title: 'عدّ النجوم في الحديقة',
    npcName: 'العم سالم',
    npcRole: 'صديق الحديقة',
    greeting:
      'أشجار الحديقة مليئة بالفرح! لنتعلم الأرقام من ١ إلى ٥ بلغة الإشارة.',
    targetSigns: ['n_1', 'n_2', 'n_3', 'n_4', 'n_5'],
    rewardStars: 4,
    rewardCoins: 25,
    badgeId: 'b_garden',
    badgeName: 'مستكشف الأرقام',
    questionPrompt: 'عندما نرفع أصابع اليد الخمسة كلها، ما هو الرقم؟',
    correctWord: '٥',
    options: [
      { word: 'ثلاثة (٣)', signId: 'n_3', isCorrect: false },
      { word: 'أربعة (٤)', signId: 'n_4', isCorrect: false },
      { word: 'خمسة (٥)', signId: 'n_5', isCorrect: true },
    ],
  },
  {
    id: 'm_library',
    zoneId: 'library',
    title: 'كنوز المكتبة',
    npcName: 'الأمينة ليلى',
    npcRole: 'مكتبة مُشار',
    greeting:
      'في المكتبة حكايات جميلة! شاهد حروف كاف، لام، واو، وياء يؤديها بطلك.',
    targetSigns: ['l_kaf', 'l_lam', 'l_waw', 'l_yaa'],
    rewardStars: 5,
    rewardCoins: 25,
    badgeId: 'b_library',
    badgeName: 'قارئ الإشارات',
    questionPrompt: 'بأي حرف تبدأ كلمة «كتاب»؟',
    correctWord: 'كاف',
    options: [
      { word: 'لام (ل)', signId: 'l_lam', isCorrect: false },
      { word: 'كاف (ك)', signId: 'l_kaf', isCorrect: true },
      { word: 'ياء (ي)', signId: 'l_yaa', isCorrect: false },
    ],
  },
  {
    id: 'm_shop',
    zoneId: 'shop',
    title: 'مساعدة البائع',
    npcName: 'البائع خالد',
    npcRole: 'متجر الحي',
    greeting:
      'مرحبًا يا صديقي! ساعدني في معرفة أرقام الصفر والستة حتى العشرة.',
    targetSigns: ['n_0', 'n_6', 'n_7', 'n_8', 'n_9', 'n_10'],
    rewardStars: 5,
    rewardCoins: 30,
    badgeId: 'b_shop',
    badgeName: 'مساعد المتجر',
    questionPrompt: 'أي إشارة تمثّل الرقم سبعة (٧)؟',
    correctWord: '٧',
    options: [
      { word: 'سبعة (٧)', signId: 'n_7', isCorrect: true },
      { word: 'ستة (٦)', signId: 'n_6', isCorrect: false },
      { word: 'صفر (٠)', signId: 'n_0', isCorrect: false },
    ],
  },
  {
    id: 'm_playground',
    zoneId: 'playground',
    title: 'مهرجان الألعاب',
    npcName: 'الكابتن فهد',
    npcRole: 'مشرف الساحة',
    greeting:
      'أحسنت في الوصول إلى الساحة! لنتقن حروف ج، ح، خ، د، ر ونحتفل معًا!',
    targetSigns: ['l_jeem', 'l_haa', 'l_khaa', 'l_dal', 'l_raa'],
    rewardStars: 6,
    rewardCoins: 35,
    badgeId: 'b_playground',
    badgeName: 'سفير مُشار',
    questionPrompt: 'أي حرف يحتوي على حركة اهتزاز خفيفة بالرسغ؟',
    correctWord: 'راء',
    options: [
      { word: 'دال (د)', signId: 'l_dal', isCorrect: false },
      { word: 'راء (ر)', signId: 'l_raa', isCorrect: true },
      { word: 'جيم (ج)', signId: 'l_jeem', isCorrect: false },
    ],
  },
];

export const DEFAULT_PROGRESS: PlayerProgress = {
  gender: null,
  stars: 0,
  coins: 0,
  learnedSigns: [],
  practicedSigns: [],
  completedMissions: [],
  collectedIds: [],
  badges: [],
  unlockedZones: [
    'home',
    'school',
    'garden',
    'library',
    'shop',
    'playground',
  ],
};

const STORAGE_KEY = 'mushar_saudi_sign_game_v1';

export function loadProgress(): PlayerProgress {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_PROGRESS };
    const parsed = JSON.parse(raw) as Partial<PlayerProgress>;
    return {
      ...DEFAULT_PROGRESS,
      ...parsed,
      learnedSigns: Array.isArray(parsed.learnedSigns)
        ? parsed.learnedSigns
        : [],
      practicedSigns: Array.isArray(parsed.practicedSigns)
        ? parsed.practicedSigns
        : [],
      completedMissions: Array.isArray(parsed.completedMissions)
        ? parsed.completedMissions
        : [],
      collectedIds: Array.isArray(parsed.collectedIds)
        ? parsed.collectedIds
        : [],
      badges: Array.isArray(parsed.badges) ? parsed.badges : [],
      unlockedZones:
        Array.isArray(parsed.unlockedZones) && parsed.unlockedZones.length > 0
          ? parsed.unlockedZones
          : DEFAULT_PROGRESS.unlockedZones,
    };
  } catch {
    return { ...DEFAULT_PROGRESS };
  }
}

export function saveProgress(progress: PlayerProgress): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // Ignore storage quota or sandbox errors
  }
}
