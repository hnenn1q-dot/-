export type CharacterGender = 'boy' | 'girl';

export type ScreenMode = 'start' | 'select' | 'play';

export type ZoneId =
  | 'home'
  | 'school'
  | 'garden'
  | 'library'
  | 'shop'
  | 'playground';

export interface FingerPose {
  mcp: number; // Base knuckle curl (radians, + = curl toward palm)
  pip: number; // Middle joint curl
  dip: number; // Tip joint curl
  splay: number; // Side spread (+ = toward pinky, - = toward thumb)
}

export interface ThumbPose {
  baseX: number;
  baseY: number;
  baseZ: number; // Negative = extended out to side, positive = tucked across palm
  prox: number;
  dist: number;
}

export interface ArmWristPose {
  shoulderX: number;
  shoulderY: number;
  shoulderZ: number;
  elbowX: number;
  elbowY: number;
  elbowZ: number;
  wristX: number;
  wristY: number;
  wristZ: number;
}

export type DynamicSignKind = 'none' | 'wave_ra' | 'flick_ten';

export interface SignPose {
  arm: ArmWristPose;
  thumb: ThumbPose;
  index: FingerPose;
  middle: FingerPose;
  ring: FingerPose;
  pinky: FingerPose;
  dynamic?: DynamicSignKind;
}

export interface SignEntry {
  id: string;
  symbol: string;
  name: string;
  category: 'letter' | 'number';
  status: 'verified' | 'needs_reference';
  tip: string;
  exampleWord?: string;
  pose?: SignPose;
}

export interface ZoneMeta {
  id: ZoneId;
  name: string;
  subtitle: string;
  center: [number, number];
  radius: number;
  color: string;
  accent: string;
  signIds: string[];
  missionId: string;
}

export interface MissionDef {
  id: string;
  zoneId: ZoneId;
  title: string;
  npcName: string;
  npcRole: string;
  greeting: string;
  targetSigns: string[];
  rewardStars: number;
  rewardCoins: number;
  badgeId: string;
  badgeName: string;
  questionPrompt: string;
  correctWord: string;
  options: { word: string; signId: string; isCorrect: boolean }[];
}

export type LearningStage = 'learn' | 'practice' | 'challenge' | 'reward';

export interface PlayerProgress {
  gender: CharacterGender | null;
  stars: number;
  coins: number;
  learnedSigns: string[];
  practicedSigns: string[];
  completedMissions: string[];
  collectedIds: string[];
  badges: string[];
  unlockedZones: ZoneId[];
}

export interface NearbyPrompt {
  id: string;
  label: string;
  zoneId: ZoneId;
  kind: 'npc' | 'signboard';
}
