import { formatTime } from '../game/types';

interface TitleOverlayProps {
  bestLevel: number;
  bestVictoryTime: number | null;
  onStart: () => void;
}

export function TitleOverlay({
  bestLevel,
  bestVictoryTime,
  onStart,
}: TitleOverlayProps) {
  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between bg-gradient-to-r from-[#090c0f]/92 via-[#090c0f]/58 to-transparent p-8 sm:p-14">
      <div className="flex items-center justify-between">
        <div className="text-xs font-mono tracking-[0.18em] text-[#9aa6af]">
          Yeraltı Labirenti · 3 Kat
        </div>
        {(bestLevel > 0 || bestVictoryTime !== null) && (
          <div className="flex items-center gap-3 text-xs font-mono tabular-nums text-[#aeb8c0]">
            {bestLevel > 0 && <span>En iyi kat: {bestLevel}/3</span>}
            {bestVictoryTime !== null && (
              <>
                <span aria-hidden="true">·</span>
                <span>Kaçış: {formatTime(bestVictoryTime)}</span>
              </>
            )}
          </div>
        )}
      </div>

      {/* Main title lockup with calm negative space on the left */}
      <div className="pointer-events-auto max-w-xl">
        <svg
          viewBox="0 0 540 154"
          className="mb-4 h-auto w-full max-w-[460px]"
          role="img"
          aria-label="Karanlık Sığınak"
        >
          {/* Subtle industrial beam graphic behind typography */}
          <rect x="0" y="18" width="54" height="4" fill="#e09f3e" />
          <rect x="62" y="18" width="12" height="4" fill="#5e6973" />
          <text
            x="0"
            y="84"
            fill="#eef2f4"
            fontFamily="Barlow Condensed, sans-serif"
            fontWeight="700"
            fontSize="68"
            letterSpacing="4"
          >
            KARANLIK
          </text>
          <text
            x="0"
            y="142"
            fill="#e09f3e"
            fontFamily="Barlow Condensed, sans-serif"
            fontWeight="700"
            fontSize="66"
            letterSpacing="7"
          >
            SIĞINAK
          </text>
          {/* Keyhole crosshair accent */}
          <circle
            cx="408"
            cy="112"
            r="22"
            fill="none"
            stroke="#515e68"
            strokeWidth="2.5"
          />
          <circle cx="408" cy="112" r="5" fill="#e09f3e" />
          <line x1="408" y1="82" x2="408" y2="95" stroke="#e09f3e" strokeWidth="2.5" />
          <line x1="408" y1="129" x2="408" y2="142" stroke="#515e68" strokeWidth="2.5" />
          <line x1="378" y1="112" x2="391" y2="112" stroke="#515e68" strokeWidth="2.5" />
          <line x1="425" y1="112" x2="438" y2="112" stroke="#e09f3e" strokeWidth="2.5" />
        </svg>

        <p className="mb-7 max-w-md text-sm leading-relaxed text-[#b8c2ca] sm:text-base">
          El fenerin, 6 mermili pompalı tüfeğin ve sağlık çantanla terk edilmiş
          tünellerden kaç. Anahtarları bul, yaratıkların sesine dikkat et.
        </p>

        <div className="flex flex-wrap items-center gap-5">
          <button
            type="button"
            onClick={onStart}
            className="whitespace-nowrap shrink-0 bg-[#e09f3e] px-8 py-3.5 text-base font-semibold tracking-wide text-[#101316] transition-transform duration-150 hover:bg-[#eab159] active:scale-[0.98]"
          >
            Oyuna Başla
          </button>
          <span className="text-xs font-mono text-[#909ca6]">
            Enter / Space ile başlat
          </span>
        </div>
      </div>

      {/* Single flat control-hint line */}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-mono text-[#9aa6af]">
        <span>WASD Hareket</span>
        <span aria-hidden="true">·</span>
        <span>Fare / Q-E Bakış</span>
        <span aria-hidden="true">·</span>
        <span>F Fener</span>
        <span aria-hidden="true">·</span>
        <span>Sol Tık / Space Pompalı (6)</span>
        <span aria-hidden="true">·</span>
        <span>H Sağlık Çantası</span>
        <span aria-hidden="true">·</span>
        <span>Shift Koş</span>
        <span aria-hidden="true">·</span>
        <span>Esc Duraklat</span>
      </div>
    </div>
  );
}
