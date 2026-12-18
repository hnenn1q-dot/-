import React, { useState } from 'react';
import {
  CheckCircle2,
  Info,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  RotateCw,
  Turtle,
  X,
} from 'lucide-react';
import {
  getSignById,
  PENDING_LETTERS,
  VERIFIED_LETTERS,
  VERIFIED_NUMBERS,
} from '../game/signLanguage';
import { CharacterGender } from '../game/types';
import { sound } from '../game/sound';
import { CharacterPortrait } from './CharacterPortrait';
import { SignDemoCanvas } from './SignDemoCanvas';

interface SignStudioDockProps {
  gender: CharacterGender;
  activeSignId: string | null;
  learnedSigns: string[];
  onSelectSign: (signId: string) => void;
  onClose: () => void;
}

export const SignStudioDock: React.FC<SignStudioDockProps> = ({
  gender,
  activeSignId,
  learnedSigns,
  onSelectSign,
  onClose,
}) => {
  const [tab, setTab] = useState<'letters' | 'numbers' | 'pending'>('letters');
  const [playing, setPlaying] = useState(true);
  const [slowMotion, setSlowMotion] = useState(false);
  const [replayToken, setReplayToken] = useState(0);
  const [yawOffset, setYawOffset] = useState(0);

  const currentSign = activeSignId
    ? getSignById(activeSignId)
    : VERIFIED_LETTERS[0];

  const list =
    tab === 'letters'
      ? VERIFIED_LETTERS
      : tab === 'numbers'
        ? VERIFIED_NUMBERS
        : PENDING_LETTERS;

  return (
    <div className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-[#3d2314]/50 p-3 sm:p-5">
      <div className="mushar-card flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-[2rem]">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#ecd7bc] bg-[#fff5e4] px-5 py-3">
          <div className="flex items-center gap-3">
            <div className="h-12 w-12 overflow-hidden rounded-xl border border-[#e3c8a5] bg-[#fffaf2]">
              <CharacterPortrait gender={gender} className="h-full w-full" />
            </div>
            <div>
              <h3 className="font-display text-xl font-extrabold text-[#3d2314]">
                قاموس إشارات مُشار
              </h3>
              <p className="text-xs font-bold text-[#8a5636]">
                اضغط على أي حرف أو رقم لمشاهدة حركته وإيقافها وإعادتها
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              sound.tap();
              onClose();
            }}
            aria-label="إغلاق القاموس"
            className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#f3dcc2] text-[#5c361d] active:scale-95"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5">
          <div className="mb-4 grid grid-cols-1 gap-4 md:grid-cols-12 md:items-center">
            <div className="relative h-56 overflow-hidden rounded-3xl border-2 border-[#e5c9a4] bg-gradient-to-b from-[#fffaf2] to-[#f4e2c7] md:col-span-6">
              <SignDemoCanvas
                signId={currentSign?.id ?? null}
                playing={playing}
                slowMotion={slowMotion}
                replayToken={replayToken}
                yawOffset={yawOffset}
              />
              <span className="absolute top-3 right-3 rounded-xl bg-[#6b3f24]/85 px-2.5 py-1 text-xs font-bold text-[#fffaf2]">
                {playing ? 'يعرض الحركة الآن' : 'متوقف مؤقتًا'}
              </span>
            </div>

            <div className="flex flex-col gap-3 md:col-span-6">
              <div className="flex items-center gap-3 rounded-2xl border border-[#e6cca8] bg-[#fffaf2] p-3">
                <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-[#6b3f24] font-display text-4xl font-extrabold text-[#ffdf94]">
                  {currentSign?.symbol}
                </div>
                <div>
                  <h4 className="font-display text-2xl font-extrabold text-[#3d2314]">
                    {currentSign?.name}
                  </h4>
                  {currentSign?.exampleWord && (
                    <p className="text-sm font-bold text-[#9a6338]">
                      مثال: {currentSign.exampleWord}
                    </p>
                  )}
                </div>
              </div>

              <p className="text-sm font-semibold leading-relaxed text-[#5c3921]">
                {currentSign?.tip}
              </p>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    sound.tap();
                    setPlaying((p) => !p);
                  }}
                  className="mushar-btn-primary flex h-10 items-center gap-1.5 rounded-xl px-3.5 text-xs font-bold text-[#fffaf2] sm:text-sm"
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
                  className="mushar-btn-cream flex h-10 items-center gap-1.5 rounded-xl px-3.5 text-xs font-bold text-[#5c361d] sm:text-sm"
                >
                  <RefreshCw className="h-4 w-4" />
                  <span>إعادة</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    sound.tap();
                    setSlowMotion((s) => !s);
                  }}
                  className={`flex h-10 items-center gap-1 rounded-xl px-3 text-xs font-bold ${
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
                  className="mushar-btn-cream flex h-10 w-10 items-center justify-center rounded-xl text-[#5c361d]"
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
                  className="mushar-btn-cream flex h-10 w-10 items-center justify-center rounded-xl text-[#5c361d]"
                >
                  <RotateCw className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>

          {/* Segmented Tabs */}
          <div className="mb-3 flex items-center gap-1.5 rounded-2xl bg-[#f3e3cd] p-1">
            <button
              type="button"
              onClick={() => {
                sound.tap();
                setTab('letters');
              }}
              className={`flex-1 rounded-xl py-2 text-xs font-bold whitespace-nowrap transition-colors sm:text-sm ${
                tab === 'letters'
                  ? 'bg-[#6b3f24] text-[#fffaf2]'
                  : 'text-[#6e4629]'
              }`}
            >
              الحروف المتقنة ({VERIFIED_LETTERS.length})
            </button>
            <button
              type="button"
              onClick={() => {
                sound.tap();
                setTab('numbers');
              }}
              className={`flex-1 rounded-xl py-2 text-xs font-bold whitespace-nowrap transition-colors sm:text-sm ${
                tab === 'numbers'
                  ? 'bg-[#6b3f24] text-[#fffaf2]'
                  : 'text-[#6e4629]'
              }`}
            >
              الأرقام (٠–١٠)
            </button>
            <button
              type="button"
              onClick={() => {
                sound.tap();
                setTab('pending');
              }}
              className={`flex-1 rounded-xl py-2 text-xs font-bold whitespace-nowrap transition-colors sm:text-sm ${
                tab === 'pending'
                  ? 'bg-[#8a5636] text-[#fffaf2]'
                  : 'text-[#6e4629]'
              }`}
            >
              تحتاج مرجعًا إضافيًا
            </button>
          </div>

          {tab === 'pending' ? (
            <div className="space-y-2">
              <div className="flex items-start gap-2 rounded-2xl bg-[#f8ebd8] p-3 text-xs leading-relaxed text-[#5e391f] sm:text-sm">
                <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#b46d2d]" />
                <p>
                  حفاظًا على دقة تعليم الأطفال، لم نُخمّن حركات هذه الحروف والأرقام
                  المركبة لأنها تحتاج صورًا مرجعية من زوايا إضافية.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {PENDING_LETTERS.map((s) => (
                  <div
                    key={s.id}
                    className="flex h-11 min-w-14 items-center justify-center rounded-xl border border-[#e0c4a1] bg-[#fff5e7] px-3 font-display text-lg font-bold text-[#916845]"
                  >
                    {s.symbol}
                  </div>
                ))}
                <div className="flex h-11 items-center justify-center rounded-xl border border-[#e0c4a1] bg-[#fff5e7] px-3 font-display text-sm font-bold text-[#916845]">
                  الأرقام ١١+
                </div>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap gap-2">
              {list.map((s) => {
                const isSelected = s.id === currentSign?.id;
                const isLearned = learnedSigns.includes(s.id);
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => {
                      sound.signChange();
                      setPlaying(true);
                      setReplayToken((t) => t + 1);
                      setYawOffset(0);
                      onSelectSign(s.id);
                    }}
                    className={`relative flex h-16 w-16 flex-col items-center justify-center rounded-2xl border-2 transition-transform active:scale-95 ${
                      isSelected
                        ? 'border-[#b9770e] bg-gradient-to-b from-[#ffce5c] to-[#eba225] text-[#3d2314]'
                        : 'border-[#e4cba9] bg-[#fffaf2] text-[#4e2d1a]'
                    }`}
                  >
                    <span className="font-display text-2xl font-extrabold leading-none">
                      {s.symbol}
                    </span>
                    <span className="mt-0.5 text-[10px] font-bold opacity-80">
                      {s.name}
                    </span>
                    {isLearned && (
                      <CheckCircle2 className="absolute top-1 left-1 h-3.5 w-3.5 text-[#5b8b49]" />
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
