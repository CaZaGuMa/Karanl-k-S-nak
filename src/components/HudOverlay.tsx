import {
  Flashlight,
  KeyRound,
  Map as MapIcon,
  Pause,
  PlusSquare,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { formatTime, type ActiveSlot, type HudSnapshot } from '../game/types';
import { Minimap } from './Minimap';

interface HudOverlayProps {
  hud: HudSnapshot;
  onToggleMute: () => void;
  onToggleMinimap: () => void;
  onTogglePause: () => void;
  onSelectSlot: (slot: ActiveSlot) => void;
}

export function HudOverlay({
  hud,
  onToggleMute,
  onToggleMinimap,
  onTogglePause,
  onSelectSlot,
}: HudOverlayProps) {
  const hpLow = hud.hp <= 2;

  return (
    <div className="pointer-events-none fixed inset-0 z-10 overflow-hidden">
      {/* Damage red edge flash */}
      {hud.damageFlash > 0.01 && (
        <div
          className="fixed inset-0"
          style={{
            background: `radial-gradient(circle, rgba(168,36,28,0) 48%, rgba(168,36,28,${(hud.damageFlash * 0.62).toFixed(3)}) 100%)`,
          }}
        />
      )}

      {/* Heal subtle emerald edge flash */}
      {hud.healFlash > 0.01 && (
        <div
          className="fixed inset-0"
          style={{
            background: `radial-gradient(circle, rgba(78,168,118,0) 56%, rgba(78,168,118,${(hud.healFlash * 0.4).toFixed(3)}) 100%)`,
          }}
        />
      )}

      {/* Center aiming reticle + hit marker */}
      <div className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">
        <svg width="32" height="32" viewBox="0 0 32 32" className="block opacity-75">
          <circle cx="16" cy="16" r="1.8" fill="#eef2f4" />
          <line x1="16" y1="8" x2="16" y2="12" stroke="#cbd4db" strokeWidth="1.2" />
          <line x1="16" y1="20" x2="16" y2="24" stroke="#cbd4db" strokeWidth="1.2" />
          <line x1="8" y1="16" x2="12" y2="16" stroke="#cbd4db" strokeWidth="1.2" />
          <line x1="20" y1="16" x2="24" y2="16" stroke="#cbd4db" strokeWidth="1.2" />
          {hud.hitMarker > 0.04 && (
            <g stroke="#e09f3e" strokeWidth="2.2" opacity={hud.hitMarker}>
              <line x1="9" y1="9" x2="13" y2="13" />
              <line x1="23" y1="9" x2="19" y2="13" />
              <line x1="9" y1="23" x2="13" y2="19" />
              <line x1="23" y1="23" x2="19" y2="19" />
            </g>
          )}
        </svg>
      </div>

      {/* Top perimeter bar */}
      <div className="flex items-start justify-between p-4 sm:p-5">
        <div className="border border-[#343f48]/80 bg-[#0d1114]/88 px-4 py-2.5">
          <div className="flex items-center gap-3 text-sm font-medium text-[#eef2f4]">
            <span className="font-display text-lg font-bold tracking-wider text-[#e09f3e]">
              KAT {hud.level}/{hud.totalLevels}
            </span>
            <span aria-hidden="true" className="text-[#4a5660]">
              ·
            </span>
            <span className="whitespace-nowrap">{hud.levelName}</span>
          </div>
          <div className="mt-1 flex items-center gap-3 text-xs font-mono tabular-nums text-[#aeb8c0]">
            <span className="flex items-center gap-1.5">
              <KeyRound
                className={`h-3.5 w-3.5 ${
                  hud.exitUnlocked ? 'text-[#4ea876]' : 'text-[#e6b95c]'
                }`}
              />
              <span>
                {hud.keysCollected}/{hud.keysTotal} Anahtar
              </span>
            </span>
            <span aria-hidden="true" className="text-[#4a5660]">
              ·
            </span>
            <span className={hud.exitUnlocked ? 'text-[#4ea876]' : ''}>
              {hud.exitUnlocked ? 'Çıkış Açık' : 'Kapı Kilitli'}
            </span>
            <span aria-hidden="true" className="text-[#4a5660]">
              ·
            </span>
            <span>{formatTime(hud.elapsedSeconds)}</span>
          </div>
        </div>

        {/* Right utility buttons & minimap */}
        <div className="flex flex-col items-end gap-2">
          <div className="pointer-events-auto flex items-center gap-1.5">
            <button
              type="button"
              onClick={onToggleMinimap}
              title="Krokiyi Aç / Kapat (M)"
              aria-label="Krokiyi aç veya kapat"
              className={`flex h-9 w-9 items-center justify-center border border-[#343f48]/80 transition-colors ${
                hud.showMinimap
                  ? 'bg-[#1c242b]/92 text-[#e09f3e]'
                  : 'bg-[#0d1114]/85 text-[#8f9ca6] hover:text-[#eef2f4]'
              }`}
            >
              <MapIcon className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onToggleMute}
              title={hud.muted ? 'Sesi Aç' : 'Sesi Kapat'}
              aria-label={hud.muted ? 'Sesi aç' : 'Sesi kapat'}
              className="flex h-9 w-9 items-center justify-center border border-[#343f48]/80 bg-[#0d1114]/85 text-[#b8c2ca] transition-colors hover:text-[#eef2f4]"
            >
              {hud.muted ? (
                <VolumeX className="h-4 w-4" />
              ) : (
                <Volume2 className="h-4 w-4" />
              )}
            </button>
            <button
              type="button"
              onClick={onTogglePause}
              title="Duraklat (Esc)"
              aria-label="Oyunu duraklat"
              className="flex h-9 w-9 items-center justify-center border border-[#343f48]/80 bg-[#0d1114]/85 text-[#b8c2ca] transition-colors hover:text-[#eef2f4]"
            >
              <Pause className="h-4 w-4" />
            </button>
          </div>
          {hud.showMinimap && <Minimap data={hud.minimap} />}
        </div>
      </div>

      {/* Transient toast message */}
      {hud.toastText && (
        <div
          key={hud.toastId}
          className="fixed bottom-28 left-1/2 -translate-x-1/2 border border-[#3a444d]/85 bg-[#0e1216]/94 px-4 py-2 text-xs font-medium tracking-wide sm:text-sm"
        >
          <span
            className={
              hud.toastKind === 'danger'
                ? 'text-[#f0766a]'
                : hud.toastKind === 'key'
                  ? 'text-[#f0c76e]'
                  : hud.toastKind === 'heal'
                    ? 'text-[#6bd098]'
                    : 'text-[#e6eaec]'
            }
          >
            {hud.toastText}
          </span>
        </div>
      )}

      {/* Subtle noise warning after shotgun blast */}
      {hud.noiseWarning > 0.12 && (
        <div
          className="fixed bottom-20 left-1/2 -translate-x-1/2 text-[11px] font-mono tracking-wider text-[#e07264]"
          style={{ opacity: Math.min(1, hud.noiseWarning) }}
        >
          Silah sesi yaratıkları çekiyor
        </div>
      )}

      {/* Bottom perimeter HUD: 6-hit health + 3 inventory slots */}
      <div className="fixed bottom-0 left-0 right-0 flex flex-wrap items-end justify-between gap-3 p-4 sm:p-5">
        {/* Left: 6-hit Health + Stamina */}
        <div className="border border-[#343f48]/85 bg-[#0d1114]/90 px-4 py-3">
          <div className="mb-1.5 flex items-baseline justify-between gap-6">
            <span className="text-xs font-medium text-[#b5c0c8]">Can</span>
            <span
              className={`font-mono text-sm font-semibold tabular-nums ${
                hpLow ? 'text-[#e86256]' : 'text-[#eef2f4]'
              }`}
            >
              {hud.hp}/{hud.maxHp}
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            {Array.from({ length: hud.maxHp }).map((_, i) => {
              const filled = i < hud.hp;
              return (
                <div
                  key={i}
                  className={`h-3.5 w-6 border transition-colors duration-150 ${
                    filled
                      ? hpLow
                        ? 'border-[#e86256] bg-[#c93e32]'
                        : 'border-[#d67a5b] bg-[#b84435]'
                      : 'border-[#2f3840] bg-[#151a1f]'
                  }`}
                />
              );
            })}
          </div>
          <div className="mt-2 h-1 w-full bg-[#1a2127]">
            <div
              className="h-full bg-[#8aa0b2] transition-transform duration-100 origin-left"
              style={{ transform: `scaleX(${Math.max(0, hud.stamina) / 100})` }}
            />
          </div>
        </div>

        {/* Right: 3 Inventory Slots (Flashlight, Shotgun 6 shells, Medkit) */}
        <div className="pointer-events-auto flex items-stretch gap-2">
          {/* Slot 1: Flashlight */}
          <button
            type="button"
            onClick={() => onSelectSlot('flashlight')}
            className={`flex min-w-[110px] flex-col justify-between border px-3 py-2.5 text-left transition-colors ${
              hud.flashlightOn
                ? 'border-[#e09f3e] bg-[#1a1d1f]/94'
                : 'border-[#343f48]/85 bg-[#0d1114]/90 hover:border-[#55636e]'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <Flashlight
                className={`h-4 w-4 ${
                  hud.flashlightOn ? 'text-[#e09f3e]' : 'text-[#687580]'
                }`}
              />
              <span className="font-mono text-[10px] text-[#8d9aa4]">F</span>
            </div>
            <div className="mt-1.5 flex items-baseline justify-between gap-2">
              <span className="text-xs font-medium text-[#e4e9ec]">Fener</span>
              <span className="font-mono text-xs tabular-nums text-[#aeb8c0]">
                {hud.battery}%
              </span>
            </div>
          </button>

          {/* Slot 2: Pump Shotgun (6 shells) */}
          <button
            type="button"
            onClick={() => onSelectSlot('shotgun')}
            className={`flex min-w-[138px] flex-col justify-between border px-3 py-2.5 text-left transition-colors ${
              hud.activeSlot === 'shotgun'
                ? 'border-[#c95b42] bg-[#1a1617]/94'
                : 'border-[#343f48]/85 bg-[#0d1114]/90 hover:border-[#55636e]'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-[#e4e9ec]">Pompalı</span>
              <span className="font-mono text-xs font-semibold tabular-nums text-[#f0d9b5]">
                {hud.ammo}/{hud.maxAmmo}
              </span>
            </div>
            <div className="mt-2 flex items-center gap-1">
              {Array.from({ length: hud.maxAmmo }).map((_, i) => (
                <div
                  key={i}
                  className={`h-3.5 w-3.5 border ${
                    i < hud.ammo
                      ? 'border-[#e0b25c] bg-[#a83126]'
                      : 'border-[#2f3840] bg-[#151a1f]'
                  }`}
                />
              ))}
            </div>
          </button>

          {/* Slot 3: Medkit */}
          <button
            type="button"
            onClick={() => onSelectSlot('medkit')}
            className={`flex min-w-[112px] flex-col justify-between border px-3 py-2.5 text-left transition-colors ${
              hud.medkits > 0
                ? 'border-[#343f48]/85 bg-[#0d1114]/90 hover:border-[#4ea876]'
                : 'border-[#2a3239]/75 bg-[#0b0e11]/82 opacity-65'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <PlusSquare
                className={`h-4 w-4 ${
                  hud.medkits > 0 ? 'text-[#5cc288]' : 'text-[#5f6b75]'
                }`}
              />
              <span className="font-mono text-[10px] text-[#8d9aa4]">H</span>
            </div>
            <div className="mt-1.5 flex items-baseline justify-between gap-2">
              <span className="text-xs font-medium text-[#e4e9ec]">Sağlık</span>
              <span className="font-mono text-xs font-semibold tabular-nums text-[#aeb8c0]">
                {hud.medkits}
              </span>
            </div>
          </button>
        </div>
      </div>

      {/* Tiny unobtrusive look hint if pointer lock is inactive */}
      {!hud.pointerLocked && (
        <div className="pointer-events-none fixed left-1/2 top-4 hidden -translate-x-1/2 text-[11px] font-mono text-[#96a3ad]/80 sm:block">
          Sürükle veya Q/E ile bak · Sol Tık / Space ateş et
        </div>
      )}
    </div>
  );
}
