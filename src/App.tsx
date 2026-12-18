import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowUp,
  Award,
  BookOpen,
  Coins,
  Compass,
  Hand,
  Home,
  Map,
  RotateCcw,
  Star,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { MusharEngine } from './game/MusharEngine';
import {
  CharacterGender,
  MissionDef,
  NearbyPrompt,
  PlayerProgress,
  ScreenMode,
  ZoneId,
} from './game/types';
import {
  DEFAULT_PROGRESS,
  loadProgress,
  MISSIONS,
  saveProgress,
  ZONES,
} from './game/worldData';
import { sound } from './game/sound';
import { CharacterPortrait } from './components/CharacterPortrait';
import { TouchJoystick } from './components/TouchJoystick';
import { CameraLookPad } from './components/CameraLookPad';
import { SignStudioDock } from './components/SignStudioDock';
import { MissionSheet } from './components/MissionSheet';
import { ZoneMapSheet } from './components/ZoneMapSheet';

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<MusharEngine | null>(null);

  const [progress, setProgress] = useState<PlayerProgress>(() => loadProgress());
  const [screen, setScreen] = useState<ScreenMode>('start');
  const [selectedGender, setSelectedGender] = useState<CharacterGender>(
    () => loadProgress().gender ?? 'boy',
  );
  const [currentZone, setCurrentZone] = useState<ZoneId>('home');
  const [nearby, setNearby] = useState<NearbyPrompt | null>(null);
  const [muted, setMuted] = useState(false);

  // Active interactive overlays
  const [studioOpen, setStudioOpen] = useState(false);
  const [activeMission, setActiveMission] = useState<MissionDef | null>(null);
  const [activeSignId, setActiveSignId] = useState<string | null>(null);
  const [mapOpen, setMapOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [webglLost, setWebglLost] = useState(false);
  const [showControlGuide, setShowControlGuide] = useState(true);
  const [startGreeting, setStartGreeting] = useState<string | null>(null);

  const startDragRef = useRef<{
    pointerId: number | null;
    lastX: number;
    lastY: number;
    moved: number;
  }>({ pointerId: null, lastX: 0, lastY: 0, moved: 0 });
  const greetingTimerRef = useRef<number | null>(null);

  const toastTimerRef = useRef<number | null>(null);
  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2400);
  }, []);

  const handleStartPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (startDragRef.current.pointerId !== null) return;
    startDragRef.current = {
      pointerId: e.pointerId,
      lastX: e.clientX,
      lastY: e.clientY,
      moved: 0,
    };
  };

  const handleStartPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (startDragRef.current.pointerId !== e.pointerId) return;
    const dx = e.clientX - startDragRef.current.lastX;
    const dy = e.clientY - startDragRef.current.lastY;
    startDragRef.current.lastX = e.clientX;
    startDragRef.current.lastY = e.clientY;
    startDragRef.current.moved += Math.hypot(dx, dy);
    engineRef.current?.orbitCamera(dx * 0.007, dy * 0.005);
  };

  const handleStartPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (startDragRef.current.pointerId !== e.pointerId) return;
    const totalMoved = startDragRef.current.moved;
    startDragRef.current.pointerId = null;
    // Quick tap interacts happily with the original character!
    if (totalMoved < 12) {
      sound.jump();
      engineRef.current?.triggerGreetHop();
      setStartGreeting(
        selectedGender === 'boy'
          ? 'مرحبًا! أنا رائد، اضغط ابدأ لنلعب!'
          : 'مرحبًا! أنا سارة، اضغط ابدأ لنلعب!',
      );
      if (greetingTimerRef.current) window.clearTimeout(greetingTimerRef.current);
      greetingTimerRef.current = window.setTimeout(
        () => setStartGreeting(null),
        2600,
      );
    }
  };

  useEffect(() => {
    saveProgress(progress);
  }, [progress]);

  // Mount Three.js engine ONCE in isolated container
  useEffect(() => {
    const container = canvasMountRef.current;
    if (!container) return;

    const initial = loadProgress();
    const engine = new MusharEngine(
      container,
      initial.gender ?? 'boy',
      initial.collectedIds,
      {
        onCollect: (id, kind) => {
          if (kind === 'star') {
            sound.star();
            showToast('أحسنت! جمعت نجمة ذهبية!');
          } else {
            sound.coin();
            showToast('رائع! عملة ذهبية جديدة!');
          }
          setProgress((prev) => {
            if (prev.collectedIds.includes(id)) return prev;
            return {
              ...prev,
              stars: prev.stars + (kind === 'star' ? 1 : 0),
              coins: prev.coins + (kind === 'coin' ? 5 : 2),
              collectedIds: [...prev.collectedIds, id],
            };
          });
        },
        onNearbyChange: (prompt) => {
          setNearby(prompt);
        },
        onZoneChange: (zoneId) => {
          setCurrentZone(zoneId);
        },
        onWebGLContextLost: () => {
          setWebglLost(true);
        },
      },
    );
    engineRef.current = engine;

    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      if (greetingTimerRef.current) window.clearTimeout(greetingTimerRef.current);
      engine.dispose();
      engineRef.current = null;
    };
  }, [showToast]);

  const isPanelOpen = studioOpen || activeMission !== null || mapOpen;

  useEffect(() => {
    engineRef.current?.setScreenMode(screen);
  }, [screen]);

  useEffect(() => {
    engineRef.current?.setOverlayPaused(isPanelOpen);
  }, [isPanelOpen]);

  useEffect(() => {
    engineRef.current?.setCharacterGender(selectedGender);
  }, [selectedGender]);

  const handleToggleMute = () => {
    const next = !muted;
    setMuted(next);
    sound.muted = next;
    if (!next) sound.tap();
  };

  const handleStartAdventure = () => {
    sound.select();
    setScreen('select');
  };

  const handleConfirmCharacter = () => {
    sound.celebrate();
    setProgress((prev) => ({ ...prev, gender: selectedGender }));
    setStudioOpen(false);
    setActiveMission(null);
    setMapOpen(false);
    setScreen('play');
    showToast('استكشف القرية واقترب من إحدى المحطات للتعلم!');
  };

  const handleMarkLearned = (signId: string) => {
    setProgress((prev) => {
      if (prev.learnedSigns.includes(signId)) return prev;
      return {
        ...prev,
        learnedSigns: [...prev.learnedSigns, signId],
      };
    });
  };

  const handleMarkPracticed = (signId: string) => {
    setProgress((prev) => {
      if (prev.practicedSigns.includes(signId)) return prev;
      return {
        ...prev,
        practicedSigns: [...prev.practicedSigns, signId],
      };
    });
  };

  const handleOpenStudio = () => {
    sound.select();
    setActiveMission(null);
    setMapOpen(false);
    setStudioOpen(true);
    setActiveSignId((prev) => prev ?? 'l_alif');
  };

  const handleInteract = () => {
    if (!nearby) return;
    sound.select();
    const mission = MISSIONS.find((m) => m.id === nearby.id);
    if (!mission) return;
    setStudioOpen(false);
    setMapOpen(false);
    setActiveMission(mission);
  };

  const handleCompleteMission = (mission: MissionDef) => {
    setProgress((prev) => {
      if (prev.completedMissions.includes(mission.id)) return prev;
      const newBadges = prev.badges.includes(mission.badgeId)
        ? prev.badges
        : [...prev.badges, mission.badgeId];
      return {
        ...prev,
        stars: prev.stars + mission.rewardStars,
        coins: prev.coins + mission.rewardCoins,
        completedMissions: [...prev.completedMissions, mission.id],
        badges: newBadges,
      };
    });
  };

  const handleResetProgress = () => {
    sound.tap();
    const fresh: PlayerProgress = {
      ...DEFAULT_PROGRESS,
      gender: selectedGender,
    };
    setProgress(fresh);
    engineRef.current?.resetCollectibles();
    engineRef.current?.teleportToZone('home');
    engineRef.current?.resetCamera();
    showToast('تمت إعادة بدء المغامرة بنجاح');
  };

  const currentZoneMeta = ZONES.find((z) => z.id === currentZone) ?? ZONES[0];

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#fbe9ce]">
      {/* Persistent 3D World Canvas */}
      <div
        ref={canvasMountRef}
        className="absolute inset-0 h-full w-full"
        aria-label="عالم لعبة مُشار ثلاثي الأبعاد"
      />

      {webglLost && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#fdf5e9] p-6 text-center">
          <div className="mushar-card max-w-md rounded-3xl p-6">
            <h2 className="font-display text-2xl font-extrabold text-[#3d2314]">
              تعذر تشغيل العرض ثلاثي الأبعاد
            </h2>
            <p className="mt-2 text-sm text-[#6e4629]">
              يرجى إعادة تحميل الصفحة للاستمرار في اللعب.
            </p>
          </div>
        </div>
      )}

      {/* ==================== 1. INTERACTIVE START SCREEN ==================== */}
      {screen === 'start' && (
        <div
          onPointerDown={handleStartPointerDown}
          onPointerMove={handleStartPointerMove}
          onPointerUp={handleStartPointerUp}
          onPointerCancel={handleStartPointerUp}
          className="touch-joystick-zone pointer-events-auto fixed inset-0 z-20 flex flex-col items-center justify-between px-4 py-6 sm:py-8"
        >
          {/* Floating exact «مُشار» logo verbatim */}
          <div
            onPointerDown={(e) => e.stopPropagation()}
            className="animate-gentle-float flex flex-col items-center rounded-3xl bg-[#fffaf2]/92 px-6 py-3 shadow-[0_10px_28px_rgba(61,35,20,0.16)]"
          >
            <img
              src="/assets/mushar/mushar_logo_transparent.png"
              alt="شعار مُشار"
              referrerPolicy="no-referrer"
              draggable={false}
              className="h-auto w-56 object-contain sm:w-72"
            />
            <span className="mt-0.5 font-display text-sm font-bold text-[#6e4629] sm:text-base">
              مغامرة لغة الإشارة السعودية
            </span>
          </div>

          {/* Interactive greeting bubble when tapping the character */}
          {startGreeting && (
            <div className="pointer-events-none rounded-2xl border-2 border-[#f2c464] bg-[#fffaf2]/96 px-5 py-2.5 font-display text-base font-extrabold text-[#3d2314] shadow-lg sm:text-lg">
              {startGreeting}
            </div>
          )}

          {/* Bottom primary action keeping center 3D character 100% open & tappable! */}
          <div
            onPointerDown={(e) => e.stopPropagation()}
            className="flex flex-col items-center gap-2.5"
          >
            <button
              type="button"
              onClick={handleStartAdventure}
              className="mushar-btn-gold w-64 rounded-3xl px-10 py-4 font-display text-3xl font-extrabold text-[#3d2314] sm:w-72"
            >
              ابدأ
            </button>
            <p className="rounded-xl bg-[#fffaf2]/85 px-3.5 py-1 text-xs font-bold text-[#6e4629]">
              المس الشخصية أو اسحب الشاشة لاستكشاف المكان
            </p>
            {progress.stars > 0 && (
              <p className="flex items-center gap-3 rounded-xl bg-[#fffaf2]/90 px-3.5 py-1 text-xs font-bold text-[#6e4629]">
                <span className="inline-flex items-center gap-1">
                  <Star className="h-4 w-4 fill-[#f5b942] text-[#c98617]" />
                  {progress.stars} نجمة
                </span>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1">
                  <Award className="h-4 w-4 text-[#c98617]" />
                  {progress.badges.length} شارة
                </span>
              </p>
            )}
          </div>
        </div>
      )}

      {/* ==================== 2. CHARACTER SELECT SCREEN ==================== */}
      {screen === 'select' && (
        <div className="pointer-events-auto fixed inset-0 z-20 flex flex-col items-center justify-center bg-gradient-to-b from-[#fdf5e9]/80 to-[#f4ddc0]/85 p-4 sm:p-6">
          <div className="mushar-card flex w-full max-w-3xl flex-col items-center rounded-[2.25rem] p-5 sm:p-8">
            <div className="mb-2 w-36 sm:w-44">
              <img
                src="/assets/mushar/mushar_logo_transparent.png"
                alt="شعار مُشار"
                referrerPolicy="no-referrer"
                draggable={false}
                className="mx-auto h-auto w-full object-contain"
              />
            </div>
            <h2 className="font-display text-2xl font-extrabold text-[#3d2314] sm:text-3xl">
              اختر شخصيتك للانطلاق
            </h2>
            <p className="mt-1 text-sm font-semibold text-[#7b4f2d]">
              ستظهر الشخصية المختارة نفسها تمامًا داخل عالم اللعبة
            </p>

            <div className="my-5 grid w-full grid-cols-2 gap-4 sm:gap-6">
              {(['boy', 'girl'] as CharacterGender[]).map((gender) => {
                const isActive = selectedGender === gender;
                return (
                  <button
                    key={gender}
                    type="button"
                    onClick={() => {
                      sound.select();
                      setSelectedGender(gender);
                    }}
                    className={`flex flex-col items-center rounded-3xl border-4 p-3 transition-transform active:scale-95 sm:p-5 ${
                      isActive
                        ? 'border-[#e8a327] bg-gradient-to-b from-[#fff6e2] to-[#ffe7b5] shadow-[0_10px_24px_rgba(201,134,23,0.28)]'
                        : 'border-[#e5cba8] bg-[#fffaf2]'
                    }`}
                  >
                    <div className="h-44 w-full sm:h-56">
                      <CharacterPortrait
                        gender={gender}
                        className="h-full w-full"
                      />
                    </div>
                    <span className="mt-2 font-display text-xl font-extrabold text-[#3d2314] sm:text-2xl">
                      {gender === 'boy' ? 'رائد' : 'سارة'}
                    </span>
                    <span className="text-xs font-bold text-[#8a5733] sm:text-sm">
                      {gender === 'boy' ? 'بطل مُشار' : 'بطلة مُشار'}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="flex w-full max-w-md items-center gap-3">
              <button
                type="button"
                onClick={() => {
                  sound.tap();
                  setScreen('start');
                }}
                className="mushar-btn-cream rounded-2xl px-5 py-3.5 font-display text-base font-bold text-[#5c361d]"
              >
                رجوع
              </button>
              <button
                type="button"
                onClick={handleConfirmCharacter}
                className="mushar-btn-gold flex-1 rounded-2xl px-8 py-3.5 font-display text-xl font-extrabold text-[#3d2314]"
              >
                هيا ننطلق!
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================== 3. PLAYABLE 3D WORLD HUD ==================== */}
      {screen === 'play' && (
        <>
          {/* Compact Top Bar */}
          <header className="pointer-events-none fixed inset-x-0 top-0 z-20 flex items-center justify-between gap-2 px-3 pt-3 sm:px-5 sm:pt-4">
            <div className="pointer-events-auto flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  sound.tap();
                  setScreen('select');
                }}
                aria-label="تغيير الشخصية"
                className="mushar-hud-surface flex h-12 w-12 items-center justify-center overflow-hidden rounded-2xl p-0.5 active:scale-95"
              >
                <CharacterPortrait
                  gender={selectedGender}
                  className="h-full w-full"
                />
              </button>
              <div className="mushar-hud-surface flex h-12 items-center gap-2 rounded-2xl px-3.5">
                <span className="font-display text-base font-extrabold text-[#3d2314] sm:text-lg">
                  {currentZoneMeta.name}
                </span>
                <span className="hidden text-xs font-bold text-[#8a5636] sm:inline">
                  · {currentZoneMeta.subtitle}
                </span>
              </div>
            </div>

            <div className="pointer-events-auto flex items-center gap-2">
              <div className="mushar-hud-surface flex h-12 items-center gap-3 rounded-2xl px-3.5 text-sm font-extrabold tabular-nums text-[#3d2314]">
                <span className="inline-flex items-center gap-1">
                  <Star className="h-4 w-4 fill-[#f5b942] text-[#c98617]" />
                  {progress.stars}
                </span>
                <span className="hidden items-center gap-1 sm:inline-flex">
                  <Coins className="h-4 w-4 text-[#c98617]" />
                  {progress.coins}
                </span>
                <span className="hidden items-center gap-1 md:inline-flex">
                  <Award className="h-4 w-4 text-[#6b3f24]" />
                  {progress.badges.length}
                </span>
              </div>

              <button
                type="button"
                onClick={() => {
                  sound.tap();
                  setStudioOpen(false);
                  setActiveMission(null);
                  setMapOpen(true);
                }}
                aria-label="خريطة القرية"
                className="mushar-btn-cream flex h-12 items-center gap-1.5 rounded-2xl px-3.5 font-display text-sm font-extrabold text-[#4e2c18]"
              >
                <Map className="h-5 w-5" />
                <span className="hidden sm:inline">الخريطة</span>
              </button>

              <button
                type="button"
                onClick={handleToggleMute}
                aria-label={muted ? 'تشغيل الصوت' : 'كتم الصوت'}
                className="mushar-btn-cream flex h-12 w-12 items-center justify-center rounded-2xl text-[#4e2c18]"
              >
                {muted ? (
                  <VolumeX className="h-5 w-5" />
                ) : (
                  <Volume2 className="h-5 w-5" />
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  sound.tap();
                  setStudioOpen(false);
                  setActiveMission(null);
                  setMapOpen(false);
                  setScreen('start');
                }}
                aria-label="الشاشة الرئيسية"
                className="mushar-btn-cream hidden h-12 w-12 items-center justify-center rounded-2xl text-[#4e2c18] sm:flex"
              >
                <Home className="h-5 w-5" />
              </button>
            </div>
          </header>

          {/* Subtle Toast Message */}
          {toast && (
            <div className="pointer-events-none fixed top-20 left-1/2 z-30 -translate-x-1/2">
              <div className="rounded-2xl border-2 border-[#f2c464] bg-[#6b3f24] px-5 py-2.5 font-display text-sm font-bold text-[#fffaf2] shadow-lg sm:text-base">
                {toast}
              </div>
            </div>
          )}

          {/* Friendly Simple First-Time Control Guide (featuring exact chosen character) */}
          {showControlGuide && !isPanelOpen && (
            <div className="pointer-events-auto fixed top-20 left-1/2 z-30 w-[92%] max-w-md -translate-x-1/2">
              <div className="mushar-card flex items-center gap-3 rounded-3xl px-4 py-3">
                <div className="h-16 w-14 shrink-0">
                  <CharacterPortrait
                    gender={selectedGender}
                    className="h-full w-full"
                  />
                </div>
                <div className="flex-1 text-right">
                  <p className="font-display text-sm font-extrabold text-[#3d2314] sm:text-base">
                    اليسار للمشي · اليمين للنظر حولك
                  </p>
                  <p className="text-xs font-semibold text-[#764b2b]">
                    اقترب من لوحة المنزل أو الأستاذة للتعلم قبل التحدي!
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    sound.tap();
                    setShowControlGuide(false);
                  }}
                  className="mushar-btn-gold shrink-0 rounded-2xl px-4 py-2 font-display text-sm font-extrabold text-[#3d2314]"
                >
                  فهمت
                </button>
              </div>
            </div>
          )}

          {/* Live Touch Controls (hidden when Learn/Mission/Map panel is open) */}
          {!isPanelOpen && (
            <>
              {/* RIGHT HALF: Independent 360° Camera Look Touch Pad */}
              <CameraLookPad
                onOrbit={(dyaw, dpitch) => {
                  engineRef.current?.orbitCamera(dyaw, dpitch);
                }}
              />

              {/* Nearby Interaction Prompt Pill */}
              {nearby && (
                <div className="pointer-events-auto fixed bottom-6 left-1/2 z-20 -translate-x-1/2">
                  <button
                    type="button"
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={handleInteract}
                    className="mushar-btn-gold flex items-center gap-2 rounded-2xl px-5 py-3 font-display text-base font-extrabold whitespace-nowrap text-[#3d2314]"
                  >
                    <Hand className="h-5 w-5" />
                    <span>{nearby.label}</span>
                  </button>
                </div>
              )}

              {/* LEFT SIDE: Virtual Touch Joystick (Camera-Relative Movement!) */}
              <div
                onPointerDown={(e) => e.stopPropagation()}
                className="pointer-events-auto fixed bottom-5 left-4 z-20 flex flex-col items-start gap-2.5 sm:bottom-7 sm:left-7"
              >
                <TouchJoystick
                  onChange={(x, y) => {
                    engineRef.current?.setJoystick(x, y);
                  }}
                />
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleOpenStudio}
                    className="mushar-btn-primary flex h-11 items-center gap-1.5 rounded-2xl px-3.5 font-display text-sm font-bold text-[#fffaf2]"
                  >
                    <BookOpen className="h-4 w-4 text-[#ffd985]" />
                    <span>القاموس</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      sound.tap();
                      engineRef.current?.resetCamera();
                    }}
                    aria-label="إعادة ضبط زاوية الكاميرا"
                    className="mushar-btn-cream flex h-11 w-11 items-center justify-center rounded-2xl text-[#5c361d]"
                  >
                    <Compass className="h-5 w-5" />
                  </button>
                  <button
                    type="button"
                    onClick={handleResetProgress}
                    aria-label="إعادة ضبط التقدم"
                    className="mushar-btn-cream flex h-11 w-11 items-center justify-center rounded-2xl text-[#6e4629]"
                  >
                    <RotateCcw className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {/* RIGHT BOTTOM: Big Jump & Interact Action Buttons (stop propagation so camera doesn't spin) */}
              <div
                onPointerDown={(e) => e.stopPropagation()}
                className="pointer-events-auto fixed right-4 bottom-5 z-20 flex items-end gap-3 sm:right-7 sm:bottom-7"
              >
                <button
                  type="button"
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    if (nearby) handleInteract();
                    else {
                      sound.tap();
                      showToast('اقترب من إحدى الشخصيات أو اللوحات لبدء التعلم');
                    }
                  }}
                  className={`flex h-20 w-20 flex-col items-center justify-center rounded-full border-4 font-display text-sm font-extrabold transition-transform active:scale-95 sm:h-22 sm:w-22 ${
                    nearby
                      ? 'mushar-btn-gold border-[#fff4d6] text-[#3d2314]'
                      : 'mushar-btn-cream border-[#dfbe95] text-[#7a4f2c]'
                  }`}
                >
                  <Hand className="mb-0.5 h-6 w-6" />
                  <span>تفاعل</span>
                </button>

                <button
                  type="button"
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    sound.jump();
                    engineRef.current?.triggerJump();
                  }}
                  className="mushar-btn-gold flex h-24 w-24 flex-col items-center justify-center rounded-full border-4 border-[#fff4d6] font-display text-base font-extrabold text-[#3d2314] sm:h-26 sm:w-26"
                >
                  <ArrowUp className="h-8 w-8 stroke-[3]" />
                  <span>قفز</span>
                </button>
              </div>
            </>
          )}

          {/* Progressive Learn -> Practice -> Challenge Mission Sheet */}
          {activeMission && (
            <MissionSheet
              mission={activeMission}
              gender={selectedGender}
              learnedSigns={progress.learnedSigns}
              practicedSigns={progress.practicedSigns}
              alreadyCompleted={progress.completedMissions.includes(
                activeMission.id,
              )}
              onMarkLearned={handleMarkLearned}
              onMarkPracticed={handleMarkPracticed}
              onComplete={handleCompleteMission}
              onClose={() => setActiveMission(null)}
            />
          )}

          {/* Sign Dictionary Studio */}
          {studioOpen && (
            <SignStudioDock
              gender={selectedGender}
              activeSignId={activeSignId}
              learnedSigns={progress.learnedSigns}
              onSelectSign={(id) => {
                setActiveSignId(id);
                handleMarkLearned(id);
              }}
              onClose={() => setStudioOpen(false)}
            />
          )}

          {/* Quick Travel Village Map Sheet */}
          {mapOpen && (
            <ZoneMapSheet
              currentZone={currentZone}
              completedMissions={progress.completedMissions}
              badges={progress.badges}
              onSelectZone={(zId) => {
                engineRef.current?.teleportToZone(zId);
              }}
              onClose={() => setMapOpen(false)}
            />
          )}
        </>
      )}
    </div>
  );
}
