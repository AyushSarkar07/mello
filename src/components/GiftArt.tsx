import type { Illustration } from "@/lib/schema";

/** A small filled heart. Decorative. */
export function Heart({ className = "", filled = true }: { className?: string; filled?: boolean }) {
  return (
    <svg viewBox="0 0 24 22" aria-hidden="true" className={className}>
      <path
        d="M12 20.6c-.3 0-.6-.1-.8-.3C6.4 16.3 2 12.6 2 7.9 2 4.9 4.3 2.5 7.1 2.5c1.9 0 3.6 1 4.9 2.8 1.3-1.8 3-2.8 4.9-2.8C19.7 2.5 22 4.9 22 7.9c0 4.7-4.4 8.4-9.2 12.4-.2.2-.5.3-.8.3Z"
        fill={filled ? "currentColor" : "none"}
        stroke="currentColor"
        strokeWidth={filled ? 0 : 1.4}
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** A thin rule with a heart in the middle, under section headings. */
export function Ornament({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 120 12" aria-hidden="true" className={`mx-auto mt-5 h-3 w-28 ${className}`}>
      <path d="M2 6h46M72 6h46" stroke="currentColor" strokeWidth="1" strokeLinecap="round" />
      <path
        d="M60 10.2c-.2 0-.3 0-.4-.1-2.4-2-4.6-3.9-4.6-6.2 0-1.5 1.1-2.7 2.5-2.7 1 0 1.8.5 2.5 1.4.7-.9 1.5-1.4 2.5-1.4 1.4 0 2.5 1.2 2.5 2.7 0 2.3-2.2 4.2-4.6 6.2-.1.1-.2.1-.4.1Z"
        fill="currentColor"
      />
    </svg>
  );
}

/** A wax seal with the recipient's initial. Its colour follows the gift's accent. */
export function Seal({ letter, className = "" }: { letter: string; className?: string }) {
  return (
    <svg viewBox="0 0 100 100" aria-hidden="true" className={className}>
      <path
        fill="var(--g-accent)"
        d="M50 3c7 0 9 4 15 5s10-1 14 4 2 9 5 14 7 7 7 14-4 9-4 15 3 10-1 15-9 3-13 7-5 9-12 11-10-2-16-1-10 5-16 2-5-8-10-11-11-3-13-9 2-9 0-15-7-9-5-15 7-7 8-13-2-11 3-15 10 0 15-3 5-8 12-8Z"
      />
      <path
        fill="var(--g-deep)"
        opacity=".35"
        d="M50 3c7 0 9 4 15 5s10-1 14 4 2 9 5 14 7 7 7 14-4 9-4 15 3 10-1 15-9 3-13 7-5 9-12 11-10-2-16-1-10 5-16 2-5-8-10-11-11-3-13-9 2-9 0-15-7-9-5-15 7-7 8-13-2-11 3-15 10 0 15-3 5-8 12-8Z"
        style={{ clipPath: "polygon(55% 0, 100% 0, 100% 100%, 20% 100%)" }}
      />
      <circle cx="50" cy="51" r="30" fill="none" stroke="#fff" strokeOpacity=".3" strokeWidth="1.4" />
      <circle cx="50" cy="51" r="26" fill="none" stroke="#000" strokeOpacity=".22" strokeWidth="1" />
      <text
        x="50"
        y="52"
        textAnchor="middle"
        dominantBaseline="central"
        fill="#fff"
        fillOpacity=".92"
        style={{ fontFamily: "var(--font-display), Georgia, serif", fontStyle: "italic", fontWeight: 600, fontSize: 38 }}
      >
        {letter}
      </text>
    </svg>
  );
}

const line = {
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.5,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
};
const smallHeart = (cx: number, cy: number) => (
  <path
    d={`M${cx} ${cy + 7}c-.1 0-.3 0-.4-.1-2.4-2-4.6-3.9-4.6-6.2 0-1.5 1.1-2.7 2.5-2.7 1 0 1.8.5 2.5 1.4.7-.9 1.5-1.4 2.5-1.4 1.4 0 2.5 1.2 2.5 2.7 0 2.3-2.2 4.2-4.6 6.2-.1.1-.3.1-.4.1Z`}
    fill="currentColor"
  />
);
const sparkle = (x: number, y: number) => <path d={`M${x} ${y}l.8 1.6 1.6.8-1.6.8-.8 1.6-.8-1.6-1.6-.8 1.6-.8Z`} strokeWidth="1" />;

/** Small line drawings for the moments. The model picks one by name; it never draws. */
export function MomentArt({ kind }: { kind: Illustration }) {
  const art: Record<Illustration, React.ReactNode> = {
    night: (
      <g {...line}>
        <path d="M32 4v6" />
        <circle cx="32" cy="17" r="7" />
        <path d="M25 17h14M32 10c-2.6 2-2.6 12 0 14M32 10c2.6 2 2.6 12 0 14" strokeWidth="1" />
        <path d="M16 34l9 2.6-2.4 9.2c-.6 2.4-3 3.8-5.4 3.2s-3.8-3-3.2-5.4Z" />
        <path d="M18.3 48.7l-1.7 7M13.5 55l6.3 1.5" />
        <path d="M48 34l-9 2.6 2.4 9.2c.6 2.4 3 3.8 5.4 3.2s3.8-3 3.2-5.4Z" />
        <path d="M45.7 48.7l1.7 7M50.5 55l-6.3 1.5" />
        {sparkle(8, 22)}
        {sparkle(55, 26)}
      </g>
    ),
    call: (
      <>
        <g {...line}>
          <rect x="21" y="16" width="22" height="40" rx="4.5" />
          <path d="M29 20.5h6M30 51.5h4" />
          <path d="M47.5 26.5c2.4 2.8 2.4 8.2 0 11M51.5 23c4 4.6 4 13.4 0 18" />
          <path d="M16.5 26.5c-2.4 2.8-2.4 8.2 0 11M12.5 23c-4 4.6-4 13.4 0 18" />
          <path d="M44 5.5a6.5 6.5 0 1 0 7 8.6 5.2 5.2 0 0 1-7-8.6Z" />
        </g>
        {smallHeart(32, 33)}
      </>
    ),
    rings: (
      <>
        <g {...line}>
          <circle cx="25" cy="34" r="13" />
          <circle cx="39" cy="34" r="13" />
          <path d="M32 6.5v5M26 9l2.5 3.5M38 9l-2.5 3.5" strokeWidth="1.2" />
        </g>
        {smallHeart(32, 34)}
      </>
    ),
    travel: (
      <g {...line}>
        <rect x="14" y="14" width="36" height="30" rx="6" />
        <path d="M14 30h36M22 14v-4h20v4" />
        <circle cx="22" cy="37" r="2" />
        <circle cx="42" cy="37" r="2" />
        <path d="M20 44l-4 8M44 44l4 8M10 54h44" />
        <path d="M19 19h10v7H19zM35 19h10v7H35z" strokeWidth="1.1" />
      </g>
    ),
    food: (
      <g {...line}>
        <path d="M14 30h30v4c0 9-6.7 16-15 16s-15-7-15-16Z" />
        <path d="M44 33h3.5a4.5 4.5 0 0 1 0 9H42" />
        <path d="M22 24c-2-2.5 2-4.5 0-7M29 22c-2-2.5 2-4.5 0-7M36 24c-2-2.5 2-4.5 0-7" />
        <path d="M10 55h40" />
      </g>
    ),
    home: (
      <>
        <g {...line}>
          <path d="M12 30 32 13l20 17" />
          <path d="M17 26v26h30V26" />
          <path d="M28 52V40h8v12" />
          <path d="M43 18v-6h5v10" />
        </g>
        {smallHeart(32, 26)}
      </>
    ),
    music: (
      <g {...line}>
        <path d="M24 46V16l22-5v29" />
        <path d="M24 22l22-5" />
        <ellipse cx="18.5" cy="46" rx="5.5" ry="4.5" />
        <ellipse cx="40.5" cy="40" rx="5.5" ry="4.5" />
        {sparkle(52, 50)}
        {sparkle(10, 20)}
      </g>
    ),
    cake: (
      <g {...line}>
        <path d="M14 34h36v18H14z" />
        <path d="M14 41c4 3 8 3 12 0s8-3 12 0 8 3 12 0" />
        <path d="M22 34v-8M32 34v-8M42 34v-8" />
        <path d="M22 22c-1.5-1.5-1.5-3 0-4.5 1.5 1.5 1.5 3 0 4.5ZM32 22c-1.5-1.5-1.5-3 0-4.5 1.5 1.5 1.5 3 0 4.5ZM42 22c-1.5-1.5-1.5-3 0-4.5 1.5 1.5 1.5 3 0 4.5Z" strokeWidth="1.2" />
        <path d="M10 52h44" />
      </g>
    ),
    nature: (
      <g {...line}>
        <circle cx="44" cy="17" r="6" />
        <path d="M6 50l15-19 9 11 7-8 21 16" />
        <path d="M6 56c6-3 12 3 18 0s12-3 18 0 12 3 16 0" strokeWidth="1.2" />
      </g>
    ),
    letter: (
      <>
        <g {...line}>
          <rect x="10" y="18" width="44" height="30" rx="3" />
          <path d="M10 20l22 16 22-16" />
          <path d="M10 46l15-12M54 46 39 34" strokeWidth="1.2" />
        </g>
        {smallHeart(32, 7)}
      </>
    ),
    camera: (
      <g {...line}>
        <rect x="10" y="20" width="44" height="30" rx="5" />
        <path d="M23 20l3-6h12l3 6" />
        <circle cx="32" cy="35" r="9" />
        <circle cx="32" cy="35" r="4" strokeWidth="1.1" />
        <path d="M46 26h3" />
      </g>
    ),
    heart: (
      <>
        <g {...line}>
          <path d="M32 50c-.6 0-1.2-.2-1.7-.6C21 41.6 12 34.2 12 24.9 12 18.9 16.6 14 22.3 14c3.8 0 7.3 2 9.7 5.6C34.4 16 37.9 14 41.7 14 47.4 14 52 18.9 52 24.9c0 9.3-9 16.7-18.3 24.5-.5.4-1.1.6-1.7.6Z" />
          {sparkle(10, 10)}
          {sparkle(54, 46)}
        </g>
        {smallHeart(32, 22)}
      </>
    ),
  };
  return (
    <svg viewBox="0 0 64 64" aria-hidden="true" className="h-full w-full">
      {art[kind] ?? art.heart}
    </svg>
  );
}
