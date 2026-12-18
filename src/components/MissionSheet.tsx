import React, { useMemo, useState } from 'react';
import {
  Award,
  CheckCircle2,
  Coins,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  RotateCw,
  Star,
  Turtle,
  X,
  ArrowLeft,
  Lock,
} from 'lucide-react';
import { getSignById } from '../game/signLanguage';
import { CharacterGender, LearningStage, MissionDef } from '../game/types';
import { sound } from '../game/sound';
import { CharacterPortrait } from './CharacterPortrait';
import { SignDemoCanvas } from './SignDemoCanvas';

interface MissionSheetProps {
  mission: MissionDef;
  gender: CharacterGender;
  learnedSigns: string[];
  practicedSigns: string[];
  alreadyCompleted: boolean;
  onMarkLearned: (signId: string) => void;
  onMarkPracticed: (signId: string) => void;
  onComplete: (mission: MissionDef) => void;
  onClose: () => void;
}

export const MissionSheet: React.FC<MissionSheetProps> = ({
  mission,
  gender,
  learnedSigns,
  practicedSigns,
  alreadyCompleted,
  onMarkLearned,
  onMarkPracticed,
  onComplete,
  onClose,
}) => {
  const [stage, setStage] = useState<LearningStage>('learn');
  const [lessonIndex, setLessonIndex] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [slowMotion, setSlowMotion] = useState(false);
  const [replayToken, setReplayToken] = useState(0);
  const [yawOffset, setYawOffset] = useState(0);

  const [practiceFeedback, setPracticeFeedback] = useState<string | null>(null);
  const [practiceDone, setPracticeDone] = useState(false);

  const [challengeIdx, setChallengeIdx] = useState(0);
  const [challengeFeedback, setChallengeFeedback] = useState<string | null>(null);

  const targetEntries = useMemo(
    () =>
      mission.targetSigns
        .map((id) => getSignById(id))
        .filter((s): s is NonNullable<typeof s> => Boolean(s)),
    [mission.targetSigns],
  );

  const currentSign = targetEntries[lessonIndex] ?? targetEntries[0];

  // Track signs learned within this mission (including ones learned just now)
  const learnedInMission = targetEntries.filter((s) =>
    learnedSigns.includes(s.id),
  );
  const canStartChallenge = learnedInMission.length >= Math.min(2, targetEntries.length);

  // Build STRICT challenge pool containing ONLY signs the child has ACTUALLY learned!
  const challengeQuestions = useMemo(() => {
    const pool = learnedInMission;
    if (pool.length === 0) return [];
    return pool.map((target, idx) => {
      const distractors = pool.filter((p) => p.id !== target.id);
      const opts = [target, ...distractors.slice(0, 2)].sort((a, b) =>
        (a.id + idx).localeCompare(b.id + idx),
      );
      return { target, options: opts };
    });
  }, [learnedInMission]);

  const currentChallenge = challengeQuestions[challengeIdx];

  const handleConfirmLearned = () => {
    if (!currentSign) return;
    sound.star();
    onMarkLearned(currentSign.id);
    setPracticeFeedback(null);
    setPracticeDone(false);
    setStage('practice');
  };

  // Practice stage: gentle recall strictly for the sign JUST watched!
  const practiceOptions = useMemo(() => {
    if (!currentSign) return [];
    const fallbackPool = targetEntries.filter((s) => s.id !== currentSign.id);
    const other = fallbackPool[0];
    const items = other ? [currentSign, other] : [currentSign];
    return items.sort((a, b) => (a.symbol > b.symbol ? 1 : -1));
  }, [currentSign, targetEntries]);

  const handlePracticePick = (pickedId: string) => {
    if (!currentSign) return;
    if (pickedId === currentSign.id) {
      sound.celebrate();
      onMarkPracticed(currentSign.id);
      setPracticeDone(true);
      setPracticeFeedback(`أحسنت! هذا هو ${currentSign.name} (${currentSign.symbol}).`);
    } else {
      sound.gentleTryAgain();
      setPracticeFeedback('محاولة رائعة! شاهد الإشارة مرة أخرى وحاول اختيار نفس الرمز.');
    }
  };

  const handleNextLessonOrChallenge = () => {
    sound.select();
    if (lessonIndex + 1 < targetEntries.length) {
      setLessonIndex((prev) => prev + 1);
      setPlaying(true);
      setReplayToken((t) => t + 1);
      setYawOffset(0);
      setPracticeDone(false);
      setPracticeFeedback(null);
      setStage('learn');
    } else {
      setChallengeIdx(0);
      setChallengeFeedback(null);
      setStage('challenge');
    }
  };

  const handleChallengePick = (pickedId: string) => {
    if (!currentChallenge) return;
    if (pickedId === currentChallenge.target.id) {
      sound.celebrate();
      if (challengeIdx + 1 < challengeQuestions.length) {
        setChallengeFeedback('إجابة ممتازة! لننتقل للسؤال التالي!');
        window.setTimeout(() => {
          setChallengeFeedback(null);
          setChallengeIdx((i) => i + 1);
        }, 650);
      } else {
        onComplete(mission);
        setStage('reward');
      }
    } else {
      sound.gentleTryAgain();
      setChallengeFeedback('لا بأس! خذ وقتك وجرّب مرة أخرى.');
    }
  };

  const stagesMeta: { id: LearningStage; label: string }[] = [
    { id: 'learn', label: '١. التعلم' },
    { id: 'practice', label: '٢. التدريب' },
    { id: 'challenge', label: '٣. التحدي' },
  ];

  return (
    <div className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-[#3d2314]/55 p-3 sm:p-5">
      <div className="mushar-card flex max-h-[94vh] w-full max-w-4xl flex-col overflow-hidden rounded-[2rem]">
        {/* Header & Stage Stepper */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#ebd5b9] bg-[#fff5e4] px-4 py-3 sm:px-6">
          <div>
            <p className="text-xs font-bold text-[#9a6338]">
              {mission.npcName} · {mission.npcRole}
            </p>
            <h3 className="font-display text-xl font-extrabold text-[#3d2314]">
              {mission.title}
            </h3>
          </div>

          <div className="flex items-center gap-1.5 rounded-2xl bg-[#f1dec3] p-1">
            {stagesMeta.map((st) => {
              const active = stage === st.id || (stage === 'reward' && st.id === 'challenge');
              const locked = st.id === 'challenge' && !canStartChallenge;
              return (
                <button
                  key={st.id}
                  type="button"
                  disabled={locked}
                  onClick={() => {
                    if (locked) return;
                    sound.tap();
                    setStage(st.id);
                  }}
                  className={`flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-bold whitespace-nowrap transition-colors sm:text-sm ${
                    active
                      ? 'bg-[#6b3f24] text-[#fffaf2]'
                      : locked
                        ? 'cursor-not-allowed text-[#a38262]'
                        : 'text-[#6e4629]'
                  }`}
                >
                  {locked && <Lock className="h-3 w-3" />}
                  <span>{st.label}</span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => {
              sound.tap();
              onClose();
            }}
            aria-label="إغلاق"
            className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#f1d8b9] text-[#5c361d] active:scale-95"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6">
          {/* ==================== STAGE 1: LEARN ==================== */}
          {stage === 'learn' && currentSign && (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-12 md:items-center">
              {/* Right side (RTL start): Exact Character + Big Letter Card */}
              <div className="flex flex-col items-center gap-3 md:col-span-5">
                <div className="flex w-full items-center gap-3 rounded-3xl border-2 border-[#e8cfa9] bg-[#fffaf2] p-3">
                  <div className="h-28 w-24 shrink-0">
                    <CharacterPortrait gender={gender} className="h-full w-full" />
                  </div>
                  <div className="flex-1 text-right">
                    <div className="font-display text-6xl font-extrabold leading-none text-[#6b3f24]">
                      {currentSign.symbol}
                    </div>
                    <div className="mt-1 font-display text-2xl font-extrabold text-[#3d2314]">
                      {currentSign.name}
                    </div>
                    {currentSign.exampleWord && (
                      <div className="text-sm font-bold text-[#9a6338]">
                        مثال: {currentSign.exampleWord}
                      </div>
                    )}
                  </div>
                </div>

                {/* Sign selector pills within this lesson */}
                <div className="flex flex-wrap justify-center gap-2">
                  {targetEntries.map((s, idx) => {
                    const isLearned = learnedSigns.includes(s.id);
                    const isCur = idx === lessonIndex;
                    return (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => {
                          sound.signChange();
                          setLessonIndex(idx);
                          setPlaying(true);
                          setReplayToken((t) => t + 1);
                          setYawOffset(0);
                        }}
                        className={`relative flex h-12 min-w-12 items-center justify-center rounded-2xl border-2 px-2.5 font-display text-xl font-extrabold ${
                          isCur
                            ? 'border-[#b9770e] bg-[#ffd26a] text-[#3d2314]'
                            : 'border-[#e4cba9] bg-[#fffaf2] text-[#5e391f]'
                        }`}
                      >
                        {s.symbol}
                        {isLearned && (
                          <CheckCircle2 className="absolute -top-1.5 -left-1.5 h-4 w-4 rounded-full bg-[#fffaf2] text-[#5b8b49]" />
                        )}
                      </button>
                    );
                  })}
                </div>

                <p className="text-center text-sm font-semibold leading-relaxed text-[#6b4428]">
                  {currentSign.tip}
                </p>
                <p className="rounded-2xl bg-[#fff0d4] px-4 py-2 text-center text-xs font-bold text-[#85511f] sm:text-sm">
                  شاهد الحركة بهدوء وجرّب تقليدها بيدك، يمكنك الإيقاف والإعادة متى شئت!
                </p>
              </div>

              {/* Left side (RTL end): Close-up Animated Hand Demonstrator with Play/Pause/Replay */}
              <div className="flex flex-col gap-3 md:col-span-7">
                <div className="relative h-60 w-full overflow-hidden rounded-3xl border-2 border-[#e5c9a4] bg-gradient-to-b from-[#fffaf2] to-[#f4e2c7] sm:h-72">
                  <SignDemoCanvas
                    signId={currentSign.id}
                    playing={playing}
                    slowMotion={slowMotion}
                    replayToken={replayToken}
                    yawOffset={yawOffset}
                  />
                  <span className="absolute top-3 right-3 rounded-xl bg-[#6b3f24]/85 px-3 py-1 text-xs font-bold text-[#fffaf2]">
                    {playing ? 'يعرض الحركة الآن' : 'متوقف مؤقتًا'}
                  </span>
                </div>

                <div className="flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      sound.tap();
                      setPlaying((p) => !p);
                    }}
                    className="mushar-btn-primary flex h-11 items-center gap-1.5 rounded-2xl px-4 text-sm font-bold text-[#fffaf2]"
                  >
                    {playing ? (
                      <>
                        <Pause className="h-4 w-4" />
                        <span>إيقاف مؤقت</span>
                      </>
                    ) : (
                      <>
                        <Play className="h-4 w-4" />
                        <span>تشغيل</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      sound.signChange();
                      setPlaying(true);
                      setReplayToken((t) => t + 1);
                    }}
                    className="mushar-btn-cream flex h-11 items-center gap-1.5 rounded-2xl px-4 text-sm font-bold text-[#5c361d]"
                  >
                    <RefreshCw className="h-4 w-4" />
                    <span>إعادة العرض</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      sound.tap();
                      setSlowMotion((s) => !s);
                    }}
                    className={`flex h-11 items-center gap-1.5 rounded-2xl px-3.5 text-sm font-bold ${
                      slowMotion
                        ? 'bg-[#e8a327] text-[#3d2314]'
                        : 'mushar-btn-cream text-[#5c361d]'
                    }`}
                  >
                    <Turtle className="h-4 w-4" />
                    <span>بطيء</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      sound.tap();
                      setYawOffset((y) => Math.max(-0.9, y - 0.35));
                    }}
                    aria-label="تدوير اليد يسارًا"
                    className="mushar-btn-cream flex h-11 w-11 items-center justify-center rounded-2xl text-[#5c361d]"
                  >
                    <RotateCcw className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      sound.tap();
                      setYawOffset((y) => Math.min(0.9, y + 0.35));
                    }}
                    aria-label="تدوير اليد يمينًا"
                    className="mushar-btn-cream flex h-11 w-11 items-center justify-center rounded-2xl text-[#5c361d]"
                  >
                    <RotateCw className="h-4 w-4" />
                  </button>
                </div>

                <p className="text-center text-[11px] font-medium text-[#8a6544]">
                  تبقى شخصيتك الأصلية كما هي تمامًا؛ ونعرض حركة اليد التوضيحية منفصلة لأن الصورة الثنائية الأبعاد لا تحرّك الأصابع.
                </p>

                <div className="flex items-center gap-2">
                  {lessonIndex > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        sound.tap();
                        setLessonIndex((i) => Math.max(0, i - 1));
                        setPlaying(true);
                        setReplayToken((t) => t + 1);
                        setYawOffset(0);
                      }}
                      className="mushar-btn-cream rounded-2xl px-4 py-3.5 font-display text-sm font-bold text-[#5c361d] whitespace-nowrap"
                    >
                      الحرف السابق
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleConfirmLearned}
                    className="mushar-btn-gold flex flex-1 items-center justify-center gap-2 rounded-2xl px-6 py-3.5 font-display text-lg font-extrabold text-[#3d2314]"
                  >
                    <span>شاهدت الإشارة · انتقل للتدريب</span>
                    <ArrowLeft className="h-5 w-5" />
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* ==================== STAGE 2: PRACTICE ==================== */}
          {stage === 'practice' && currentSign && (
            <div className="grid grid-cols-1 gap-5 md:grid-cols-12 md:items-center">
              <div className="relative h-56 overflow-hidden rounded-3xl border-2 border-[#e5c9a4] bg-gradient-to-b from-[#fffaf2] to-[#f4e2c7] md:col-span-5">
                <SignDemoCanvas
                  signId={currentSign.id}
                  playing={true}
                  slowMotion={slowMotion}
                  replayToken={replayToken}
                  yawOffset={yawOffset}
                />
              </div>

              <div className="flex flex-col gap-3 md:col-span-7">
                <h4 className="font-display text-2xl font-extrabold text-[#3d2314]">
                  لنتدرّب معًا على ما شاهدناه للتو
                </h4>
                <p className="text-sm font-semibold text-[#6e4629]">
                  أي رمز يطابق الإشارة التي أمامك الآن؟
                </p>

                <div className="grid grid-cols-2 gap-3">
                  {practiceOptions.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => handlePracticePick(opt.id)}
                      className="mushar-btn-cream flex flex-col items-center rounded-2xl p-4 active:scale-95"
                    >
                      <span className="font-display text-4xl font-extrabold text-[#6b3f24]">
                        {opt.symbol}
                      </span>
                      <span className="mt-1 font-display text-lg font-bold text-[#3d2314]">
                        {opt.name}
                      </span>
                    </button>
                  ))}
                </div>

                {practiceFeedback && (
                  <p className="rounded-2xl bg-[#fff0d4] px-4 py-2.5 text-center text-sm font-bold text-[#7c491a]">
                    {practiceFeedback}
                  </p>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      sound.tap();
                      setStage('learn');
                    }}
                    className="mushar-btn-cream rounded-2xl px-4 py-3 text-sm font-bold text-[#5c361d]"
                  >
                    العودة للمشاهدة
                  </button>

                  {practiceDone && (
                    <button
                      type="button"
                      onClick={handleNextLessonOrChallenge}
                      className="mushar-btn-gold flex items-center gap-2 rounded-2xl px-6 py-3 font-display text-base font-extrabold text-[#3d2314]"
                    >
                      <span>
                        {lessonIndex + 1 < targetEntries.length
                          ? 'تعلّم الإشارة التالية'
                          : 'ابدأ التحدي الآن'}
                      </span>
                      <ArrowLeft className="h-4 w-4" />
                    </button>
                  )}
                </div>

                {canStartChallenge && practicedSigns.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      sound.select();
                      setChallengeIdx(0);
                      setChallengeFeedback(null);
                      setStage('challenge');
                    }}
                    className="text-center text-xs font-bold text-[#8a5636] underline"
                  >
                    أو انتقل الآن إلى التحدي ({learnedInMission.length} إشارات تعلّمتها)
                  </button>
                )}
              </div>
            </div>
          )}

          {/* ==================== STAGE 3: CHALLENGE (ONLY LEARNED SIGNS!) ==================== */}
          {stage === 'challenge' && currentChallenge && (
            <div className="grid grid-cols-1 gap-5 md:grid-cols-12 md:items-center">
              <div className="relative h-56 overflow-hidden rounded-3xl border-2 border-[#e5c9a4] bg-gradient-to-b from-[#fffaf2] to-[#f4e2c7] md:col-span-5">
                <SignDemoCanvas
                  signId={currentChallenge.target.id}
                  playing={true}
                  slowMotion={false}
                  replayToken={challengeIdx}
                  yawOffset={0}
                />
              </div>

              <div className="flex flex-col gap-3 md:col-span-7">
                <p className="text-xs font-bold text-[#9a6338]">
                  سؤال {challengeIdx + 1} من {challengeQuestions.length} · من الإشارات التي تعلّمتها فقط
                </p>
                <h4 className="font-display text-2xl font-extrabold text-[#3d2314]">
                  ما اسم هذه الإشارة؟
                </h4>

                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                  {currentChallenge.options.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => handleChallengePick(opt.id)}
                      className="mushar-btn-cream flex flex-col items-center rounded-2xl px-4 py-4"
                    >
                      <span className="font-display text-3xl font-extrabold text-[#6b3f24]">
                        {opt.symbol}
                      </span>
                      <span className="mt-1 text-sm font-bold text-[#3d2314]">
                        {opt.name}
                      </span>
                    </button>
                  ))}
                </div>

                {challengeFeedback && (
                  <p className="rounded-2xl bg-[#fff0d4] px-4 py-2.5 text-center text-sm font-bold text-[#7c491a]">
                    {challengeFeedback}
                  </p>
                )}
              </div>
            </div>
          )}

          {/* ==================== STAGE 4: REWARD ==================== */}
          {stage === 'reward' && (
            <div className="flex flex-col items-center gap-4 py-4 text-center">
              <div className="h-32 w-28">
                <CharacterPortrait gender={gender} className="h-full w-full" />
              </div>
              <div className="flex h-14 w-14 items-center justify-center rounded-full bg-[#ffda78] text-[#6b3f24]">
                <Award className="h-8 w-8" />
              </div>
              <div>
                <h4 className="font-display text-2xl font-extrabold text-[#3d2314]">
                  أحسنت يا بطل! أكملت مهمة «{mission.title}»
                </h4>
                <p className="mt-1.5 flex items-center justify-center gap-4 text-sm font-bold text-[#754929]">
                  {!alreadyCompleted ? (
                    <>
                      <span className="inline-flex items-center gap-1">
                        <Star className="h-4 w-4 fill-[#f5b942] text-[#c98617]" />+
                        {mission.rewardStars} نجوم
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Coins className="h-4 w-4 text-[#c98617]" />+
                        {mission.rewardCoins} عملة
                      </span>
                    </>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-[#5b8b49]">
                      <CheckCircle2 className="h-4 w-4" />
                      مهمة مكتملة بنجاح
                    </span>
                  )}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  sound.tap();
                  onClose();
                }}
                className="mushar-btn-gold rounded-2xl px-10 py-3.5 font-display text-lg font-extrabold text-[#3d2314]"
              >
                تابع الاستكشاف في القرية
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
