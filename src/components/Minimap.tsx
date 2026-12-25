import type { MinimapSnapshot } from '../game/types';

interface MinimapProps {
  data: MinimapSnapshot;
}

export function Minimap({ data }: MinimapProps) {
  const { size, walls, explored, playerX, playerZ, playerYaw, exitX, exitZ, exitUnlocked, exitDiscovered, keys, alertPulse } = data;
  const mapPx = 148;
  const cell = mapPx / size;

  // Player looks toward (-sin(yaw), -cos(yaw)) in world XZ
  const dirX = -Math.sin(playerYaw);
  const dirZ = -Math.cos(playerYaw);
  const px = playerX * cell;
  const pz = playerZ * cell;
  const angleDeg = (Math.atan2(dirZ, dirX) * 180) / Math.PI;

  return (
    <div
      className="relative border border-[#3a444d]/80 bg-[#0d1114]/90 p-1.5"
      aria-label="Sığınak Krokisi"
    >
      <svg
        width={mapPx}
        height={mapPx}
        viewBox={`0 0 ${mapPx} ${mapPx}`}
        className="block"
      >
        <rect x={0} y={0} width={mapPx} height={mapPx} fill="#0a0d10" />

        {/* Explored corridors and walls */}
        {walls.map((row, gz) =>
          row.map((val, gx) => {
            if (!explored[gz]?.[gx]) return null;
            return (
              <rect
                key={`${gx}-${gz}`}
                x={gx * cell}
                y={gz * cell}
                width={cell + 0.4}
                height={cell + 0.4}
                fill={val === 1 ? '#2e3840' : '#141b20'}
              />
            );
          }),
        )}

        {/* Acoustic gunshot noise ring */}
        {alertPulse > 0.04 && (
          <circle
            cx={px}
            cy={pz}
            r={(1 - alertPulse) * 46 + 8}
            fill="none"
            stroke="#c94a3a"
            strokeWidth={1.5}
            opacity={alertPulse * 0.85}
          />
        )}

        {/* Discovered keys */}
        {keys.map((k, idx) => {
          if (k.collected || !k.discovered) return null;
          return (
            <circle
              key={`k-${idx}`}
              cx={(k.x + 0.5) * cell}
              cy={(k.z + 0.5) * cell}
              r={Math.max(3, cell * 0.3)}
              fill="#e6b95c"
            />
          );
        })}

        {/* Exit blast door marker */}
        {(exitDiscovered || exitUnlocked) && (
          <rect
            x={exitX * cell + cell * 0.14}
            y={exitZ * cell + cell * 0.14}
            width={cell * 0.72}
            height={cell * 0.72}
            fill={exitUnlocked ? '#4ea876' : '#c94a3a'}
          />
        )}

        {/* Player directional chevron */}
        <g transform={`translate(${px}, ${pz}) rotate(${angleDeg})`}>
          <polygon
            points="5.5,0 -4,-3.8 -2.2,0 -4,3.8"
            fill="#f2e6cf"
            stroke="#0b0e11"
            strokeWidth={0.8}
          />
        </g>
      </svg>
      <div className="mt-1 flex items-center justify-between text-[10px] font-mono tabular-nums text-[#8d9aa4]">
        <span>Kroki</span>
        <span>M</span>
      </div>
    </div>
  );
}
