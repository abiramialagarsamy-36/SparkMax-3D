export function TitleEmblem() {
  return (
    <div className="flex items-center gap-3.5">
      <svg
        width="48"
        height="48"
        viewBox="0 0 48 48"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <path
          d="M24 3L43 13.5V34.5L24 45L5 34.5V13.5L24 3Z"
          fill="#11161F"
          stroke="#F59E0B"
          strokeWidth="2.5"
        />
        {/* Glowing angled blade slash */}
        <path
          d="M12 34L35 11L38 14L17 36L12 34Z"
          fill="#F59E0B"
        />
        <path
          d="M16 32L34 13L36 15L19 34L16 32Z"
          fill="#FEF08A"
        />
        {/* Crossguard accent */}
        <path
          d="M11 27L21 37"
          stroke="#FB7185"
          strokeWidth="3"
          strokeLinecap="round"
        />
        {/* Dynamic speed streak */}
        <path
          d="M13 17C18 12 27 11 35 16"
          stroke="#FEF08A"
          strokeWidth="1.8"
          strokeLinecap="round"
          opacity="0.9"
        />
      </svg>
      <div className="leading-none">
        <div
          className="font-display text-4xl sm:text-5xl font-bold tracking-[0.08em] text-white hud-stroke"
          style={{ textShadow: '0 4px 18px rgba(0,0,0,0.65)' }}
        >
          RUSH<span className="text-amber-400"> MODE</span>
        </div>
      </div>
    </div>
  );
}
