import { formatTime, type HudSnapshot } from '../game/types';

interface ModalOverlayProps {
  hud: HudSnapshot;
  onResume: () => void;
  onNextLevel: () => void;
  onRestart: () => void;
  onTitle: () => void;
}

export function ModalOverlay({
  hud,
  onResume,
  onNextLevel,
  onRestart,
  onTitle,
}: ModalOverlayProps) {
  if (hud.phase === 'title' || hud.phase === 'playing') {
    return null;
  }

  let heading = '';
  let sub = '';
  let accentClass = 'text-[#e09f3e]';
  let primaryLabel = '';
  let onPrimary: () => void = onResume;

  if (hud.phase === 'paused') {
    heading = 'Duraklatıldı';
    sub = `Kat ${hud.level}: ${hud.levelName}`;
    primaryLabel = 'Devam Et';
    onPrimary = onResume;
  } else if (hud.phase === 'levelClear') {
    heading = `Kat ${hud.level} Temizlendi`;
    sub = 'Çıkış kapısından geçerek bir sonraki derinliğe ulaştın.';
    accentClass = 'text-[#5cc288]';
    primaryLabel = `Kat ${hud.level + 1}'e İlerle`;
    onPrimary = onNextLevel;
  } else if (hud.phase === 'victory') {
    heading = 'Sığınaktan Kaçtın';
    sub = 'Tüm kilitli katları aşarak yüzeye ulaştın.';
    accentClass = 'text-[#5cc288]';
    primaryLabel = 'Tekrar Oyna';
    onPrimary = onRestart;
  } else {
    heading = 'Yakalandın';
    sub = `Kat ${hud.level} tünellerinde 6 vuruşluk canın tükendi.`;
    accentClass = 'text-[#e06458]';
    primaryLabel = 'Yeniden Dene';
    onPrimary = onRestart;
  }

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#070a0c]/82 p-6">
      <div className="w-full max-w-md border border-[#3a454f] bg-[#101519] p-8">
        <div className="mb-1 text-xs font-mono tracking-[0.14em] text-[#8f9ca6]">
          Karanlık Sığınak · {hud.level}/{hud.totalLevels}
        </div>
        <h2
          className={`font-display text-4xl font-bold tracking-wide ${accentClass}`}
        >
          {heading}
        </h2>
        <p className="mt-2 text-sm text-[#b4bec6]">{sub}</p>

        {/* Clean tabular run summary */}
        <div className="my-6 grid grid-cols-3 gap-4 border-y border-[#273038] py-4 font-mono tabular-nums">
          <div>
            <div className="text-[11px] text-[#88949e]">Süre</div>
            <div className="mt-0.5 text-lg font-semibold text-[#eef2f4]">
              {formatTime(hud.elapsedSeconds)}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-[#88949e]">Can / Mermi</div>
            <div className="mt-0.5 text-lg font-semibold text-[#eef2f4]">
              {hud.hp}/6 · {hud.ammo}/6
            </div>
          </div>
          <div>
            <div className="text-[11px] text-[#88949e]">Etkisiz</div>
            <div className="mt-0.5 text-lg font-semibold text-[#eef2f4]">
              {hud.killsTotal}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={onPrimary}
            className="whitespace-nowrap shrink-0 bg-[#e09f3e] px-6 py-2.5 text-sm font-semibold text-[#101316] transition-colors hover:bg-[#ebb15a]"
          >
            {primaryLabel}
          </button>
          {hud.phase === 'paused' && (
            <button
              type="button"
              onClick={onRestart}
              className="whitespace-nowrap shrink-0 border border-[#3a454f] bg-[#161c22] px-5 py-2.5 text-sm font-medium text-[#d4dde3] transition-colors hover:border-[#62717e]"
            >
              Baştan Başla
            </button>
          )}
          <button
            type="button"
            onClick={onTitle}
            className="whitespace-nowrap shrink-0 px-4 py-2.5 text-sm font-medium text-[#9aa6af] transition-colors hover:text-[#eef2f4]"
          >
            Ana Menü
          </button>
        </div>
      </div>
    </div>
  );
}
