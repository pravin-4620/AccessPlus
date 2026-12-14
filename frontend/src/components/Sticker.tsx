import type { ReactNode } from "react";
const lime = "var(--color-lime)",
  pink = "var(--color-bubblegum)",
  sun = "var(--color-sun)",
  ink = "var(--color-ink)";
const drawings = {
  reports: (
    <>
      <path d="M47 69L56 93H70L60 67" fill={sun} />
      <path d="M44 45H32A12 12 0 0 0 32 69H46Z" fill={pink} />
      <path d="M38 40H57L100 18V86L57 73H38Z" fill={lime} />
      <path d="M58 40V73M42 50H50M42 57H50" />
      <ellipse cx="100" cy="52" rx="11" ry="34" fill={pink} />
      <path d="M123 49H140M119 33L132 23M120 66L133 73" />
    </>
  ),
  map: (
    <>
      <path d="M14 34L49 23L88 35L125 24V83L88 96L49 83L14 95Z" fill={lime} />
      <path d="M49 23L88 35V96L49 83Z" fill="#fffdf3" />
      <path d="M28 74Q38 38 67 64T111 70" strokeDasharray="5 7" />
      <path
        d="M91 67Q67 45 67 31A24 24 0 0 1 115 31Q115 45 91 67Z"
        fill={pink}
      />
      <circle cx="91" cy="31" r="9" fill={sun} />
    </>
  ),
  admin: (
    <>
      <rect x="22" y="20" width="99" height="72" rx="9" fill={pink} />
      <rect x="16" y="14" width="99" height="72" rx="9" fill="#fffdf3" />
      <path d="M17 32H114M28 23h1M39 23h1M50 23h1" />
      <path d="M30 74V57H45V74ZM55 74V48H70V74ZM80 74V40H95V74Z" fill={lime} />
      <path d="M91 57L137 78L119 82L112 99Z" fill={sun} />
    </>
  ),
  journal: (
    <>
      <path d="M27 17H89L111 39V92H27Z" fill={pink} />
      <path d="M19 10H81L103 32V85H19Z" fill="#fffdf3" />
      <path d="M81 10V32H103M35 36H61M35 50H78M35 64H61" />
      <path d="M73 72L117 24L132 38L88 86L67 92Z" fill={sun} />
      <path d="M73 72L88 86M108 34L123 48" />
    </>
  ),
  star: (
    <>
      <path
        d="M69 5L86 31L120 31L104 60L114 93L74 83L41 102L39 66L10 45L50 36Z"
        fill={sun}
      />
      <path d="M55 49v7M80 45v7M58 66Q75 77 85 61" />
      <path
        d="M126 6Q128 20 140 22Q127 23 126 36Q123 24 111 22Q124 19 126 6Z"
        fill={pink}
      />
    </>
  ),
};
export function Sticker({ kind }: { kind: keyof typeof drawings }) {
  return (
    <svg
      className={"sticker sticker-" + kind}
      aria-hidden="true"
      viewBox="0 0 148 108"
      stroke={ink}
      strokeWidth="4"
      strokeLinecap="round"
      strokeLinejoin="round"
      fill="none"
    >
      <g className="sticker-art">{drawings[kind]}</g>
    </svg>
  );
}
export function Poster({
  kind,
  children,
}: {
  kind: keyof typeof drawings;
  children: ReactNode;
}) {
  return (
    <header className={"poster poster-" + kind}>
      <div>{children}</div>
      <Sticker kind={kind} />
    </header>
  );
}
