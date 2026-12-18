import React from 'react';
import { Award, CheckCircle2, MapPin, X } from 'lucide-react';
import { ZoneId } from '../game/types';
import { ZONES } from '../game/worldData';
import { sound } from '../game/sound';

interface ZoneMapSheetProps {
  currentZone: ZoneId;
  completedMissions: string[];
  badges: string[];
  onSelectZone: (zoneId: ZoneId) => void;
  onClose: () => void;
}

export const ZoneMapSheet: React.FC<ZoneMapSheetProps> = ({
  currentZone,
  completedMissions,
  badges,
  onSelectZone,
  onClose,
}) => {
  return (
    <div className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-[#3d2314]/45 p-4">
      <div className="mushar-card w-full max-w-2xl rounded-3xl p-5">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h3 className="font-display text-2xl font-extrabold text-[#3d2314]">
              خريطة عالم مُشار
            </h3>
            <p className="text-sm font-medium text-[#764b2b]">
              اضغط على أي مكان للانتقال إليه مباشرة
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              sound.tap();
              onClose();
            }}
            aria-label="إغلاق الخريطة"
            className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#f3dcc2] text-[#5c361d] active:scale-95"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {ZONES.map((z) => {
            const done = completedMissions.includes(z.missionId);
            const active = currentZone === z.id;
            return (
              <button
                key={z.id}
                type="button"
                onClick={() => {
                  sound.select();
                  onSelectZone(z.id);
                  onClose();
                }}
                className={`relative flex flex-col items-start rounded-2xl border-2 p-3.5 text-right transition-transform active:scale-95 ${
                  active
                    ? 'border-[#c98617] bg-[#fff2d4]'
                    : 'border-[#e4cba9] bg-[#fffaf2]'
                }`}
              >
                <div className="mb-2 flex w-full items-center justify-between">
                  <span
                    className="flex h-9 w-9 items-center justify-center rounded-xl text-[#fffaf2]"
                    style={{ backgroundColor: z.color }}
                  >
                    <MapPin className="h-4 w-4" />
                  </span>
                  {done && (
                    <CheckCircle2 className="h-5 w-5 text-[#5b8b49]" />
                  )}
                </div>
                <span className="font-display text-lg font-extrabold text-[#3d2314]">
                  {z.name}
                </span>
                <span className="text-xs font-semibold text-[#7f5331]">
                  {z.subtitle}
                </span>
              </button>
            );
          })}
        </div>

        <div className="mt-4 flex items-center justify-between border-t border-[#ebd5b9] pt-3 text-sm font-bold text-[#6e4629]">
          <span className="inline-flex items-center gap-1.5">
            <Award className="h-4 w-4 text-[#c98617]" />
            الشارات المكتسبة: {badges.length} من {ZONES.length}
          </span>
        </div>
      </div>
    </div>
  );
};
