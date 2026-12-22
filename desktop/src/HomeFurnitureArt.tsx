const motifs = {
  flower: "M-1-5h2v3h3v2H1v3h-2V0h-3v-2h3z M-2 3h4v3h-4z",
  bow: "M-5-3h3l3 3 3-3h2v6H3L0 1l-3 2h-2z",
  rain: "M-4-5h1v2h-1z M1-4h1v3H1z M4-1h1v2H4z M-2 0h1v3h-1z M-5 4h3v1h-3z M1 3h4v1H1z",
  city: "M-5 5V-1h2v-2h2v8z M0 5V-5h3v3h2v7z M1-4v1h1v-1z M1-1v1h1v-1z M3 1v1h1V1z",
  aurora: "M-6-2h3v-2h4v1h5v1H2v1h-5v1h-3z M-5 3h3v-2h3V0h4v1H2v1h-4v2h-3z",
  peach: "M-1-4h3v2h2v2h1v3H3v2h-6V3h-2V0h1v-2h3z",
  bird: "M-4 1h2v-3h2v-2h3v2h3v1H3v3H0v2h-3V3h-2z",
  hourglass: "M-4-5h8v1H3v2L1 0l2 2v2h1v1h-8V4h1V2l2-2-2-2v-2h-1z",
  clock: "M-1-5h2v1h2v1h1v2h1v2H4v2H3v1H1v1h-2V4h-2V3h-1V1h-1v-2h1v-2h1v-1h2z M0-3v4h3V0H1v-3z",
  moon: "M-2-5h4v1h-2v2h-1v4h2v2h3v1h-7V3h-2v-6h2z M4-4h1v2h-1z",
  seed: "M1-5h3v3H2v2H0v5h-1V0h-2v-1h-2v-3h3v2h2v-2h1z",
  cup: "M-4-2h8v1h2v4H3L2 5h-5l-1-2z M4 0v2h1V0z M-1-6h1v3h-1z M2-5h1v2H2z",
  chocolate: "M-4-5h8v10h-8z M-1-4v8h1v-8z M-3-1v1h6v-1z M-3 2v1h6V2z",
  book: "M-6-4h4l2 2 2-2h4v8H2L0 6l-2-2h-4z M0-1v5h1v-5z",
  constellation: "M-5-3h2v2h-2z M0 0h2v2H0z M4-4h2v2H4z M4 3h2v2H4z M-3-2h1v1h1v1h-1v-1h-1z M2 1h1v1h1v1H3V2H2z M2-1h1v-1h1v1H3v1H2z",
  milk: "M-2-5h4v3h1v2h1v4H3v1h-6V4h-1V0h1v-2h1z M-2 0v2h4V0z",
  cloud: "M-6 2h2v-3h2v-2h4v2h2v2h2v3H-6z",
  fish: "M-6-2h2v1h2v-2h5v1h2v2h1v2H4v1h-5V2h-2v2h-3z M3-1v1h1v-1z",
  rainbow: "M-6 1h1v-2h1v-2h2v-1h4v1h2v2h1v2h1v3H4V1H3v-2H2v-1h-4v1h-1v2h-1v3h-2z M-3 4h1V2h1V1h2v1h1v2h1V1H2V0h-4v1h-1z",
  cherry: "M-1-5h4v1H1v3h2v2h2v3H2v1H0V3h-2v1h-2V3h-2V0h4v-2h1z",
  wave: "M-6-1h3v-2h4v1h2v2h3v1H2v-2h-3v1h-2v2h-3z M-6 3h3v-1h3v1h3v1h3v1H3V4H0V3h-2v1h-4z",
  sun: "M-5-1h1v-2h2v-2h4v2h2v2h1v3h-10z M-6 3h12v1H-6z M-4 5h8v1h-8z",
  fern: "M0-6h1v5h2v-2h2v2H3v2H1v4H0V3h-2V2h-2V0h2v2h2v-4h-2v-2h-2v-1h2v1h2z",
  bunny: "M-4-5h2v4h4v-4h2v5h1v4H3v1h-6V4h-2V0h1z M-2 1v1h1V1z M1 1v1h1V1z",
  lotus: "M0-5h1v2h1v2h2v-2h1v4H4v2H2v1h-4V3h-2V1h-1v-4h1v2h2v-2h2z M-6 5h12v1H-6z",
  comet: "M4-5h1v2h2v1H5v2H3v-1H1v-2h2z M-1 0h2v1h-2z M-3 2h3v1h-3z M-6 4h4v1h-4z",
  bear: "M-5-4h3v2h4v-2h3v4h1v3H4v2h-8V3h-2V0h1z M-2 0v1h1V0z M1 0v1h1V0z M-1 2v1h2V2z",
  grid: "M-5-4h10v8h-10z M-4-3v2h3v-2z M1-3v2h3v-2z M-4 1v2h3V1z M1 1v2h3V1z",
  honey: "M-5-3h3l2 3-2 3h-3l-2-3z M1-5h3l2 3-2 3H1L-1-2z M1 2h4l1 2-1 2H1L0 4z",
  cookie: "M-3-5h6v1h2v2h1v4H5v2H3v1h-6V4h-2V2h-1v-4h1v-2h2z M-3-2v1h1v-1z M1-3v1h1v-1z M1 1v1h2V1z M-2 2v1h1V2z",
  planet: "M-3-4h6v2h2v4H3v2h-6V2h-2v-4h2z M-7 2h2v-1h3v-1h4v-1h3v-1h2v2H5v1H2v1h-4v1h-3v1h-2z",
};

const cells = ["flower","bow","rain","city","aurora","peach","bird","hourglass","clock","moon","seed","cup","chocolate","book","constellation","flower","milk","cloud","fish","rainbow","cherry","peach","rain","wave","sun","fern","bunny","flower","lotus","comet","seed","bear","grid","book","aurora","grid","honey","flower","cloud","moon","cup","cookie","city","wave","planet","bunny","honey","rain","wave","constellation"] as const;

const frames = [
  { body: "M10 5h12v3h4v4h2v15H4V12h2V8h4z", insert: "M11 9h10v3h3v11H8V12h3z", detail: "M15 9h2v14h-2z M8 15h16v2H8z M4 26h24v3H4z", x: 16, y: 17 },
  { body: "M9 6h14v3h4v14h-4v3H9v-3H5V9h4z", insert: "M10 9h12v3h2v9h-2v2H10v-2H8v-9h2z", detail: "M15 6h2v2h-2z M15 24h2v2h-2z M5 15h2v2H5z M25 15h2v2h-2z", x: 16, y: 16 },
  { body: "M3 7h26v19H3z", insert: "M6 10h20v12H6z", detail: "M3 22h26v4H3z M10 26h2v3h-2z M20 26h2v3h-2z M7 18h4v4H7z M20 17h4v5h-4z", x: 16, y: 15 },
  { body: "M10 6h12v3h3l4 13H3l4-13h3z M14 22h4v4h5v3H9v-3h5z", insert: "M11 10h10l4 9H7z", detail: "M3 20h26v2H3z M11 26h10v2H11z", x: 16, y: 15 },
  { body: "M13 5h7v3h5v4h4v3h-3v8h-3v4H8v-3H5v-7H2v-5h4v3h3V9h4z", insert: "M13 12h9v4h3v6h-3v2H10v-2H8v-6h2v-2h3z", detail: "M12 9h11v2H12z M11 24h13v2H11z", x: 17, y: 18 },
  { body: "M13 4h7v3h5v5h3v4h-5v3h4l-3 10H8L5 19h4v-3H4v-5h4V7h5z", insert: "M8 20h17l-2 7H10z M9 11h5V8h6v2h4v4h-3v2h-9v-2H9z", detail: "M15 14h2v7h-2z M9 23h14v2H9z", x: 16, y: 12 },
  { body: "M9 7h14v4h4v6h3v10h-4v3h-3v-3H9v3H6v-3H2V17h3v-6h4z", insert: "M10 10h12v3h3v9H7v-9h3z", detail: "M4 22h24v3H4z M5 17h3v5H5z M24 17h3v5h-3z", x: 16, y: 16 },
  { body: "M4 8h4v8h16v-4h5v17h-4v-3H8v3H4v-5H2v-7h2z", insert: "M6 18h21v6H6z M6 11h2v5H6z", detail: "M8 17h6v4H8z M4 23h24v2H4z", x: 20, y: 20 },
  { body: "M4 15h24v7h-4v7h-3v-7H11v7H8v-7H4z M10 8h3v-4h6v3h3v6h-2v3H10z", insert: "M6 17h20v3H6z M12 9h8v5h-8z", detail: "M13 22h6v2h-6z M14 6h4v2h-4z", x: 16, y: 11 },
  { body: "M5 12h22v2h3v13H2V14h3z", insert: "M5 16h22v8H5z", detail: "M2 15h3v2H2z M27 15h3v2h-3z M2 23h3v2H2z M27 23h3v2h-3z M8 25h16v1H8z", x: 16, y: 20 },
  { body: "M5 6h22v21H5z", insert: "M8 9h16v15H8z", detail: "M5 6h22v2H5z M5 25h22v2H5z", x: 16, y: 16 },
  { body: "M5 6h22v3h-2v17l-9 4-9-4V9H5z", insert: "M10 10h12v14l-6 3-6-3z", detail: "M8 9h16v2H8z M8 24l8 4 8-4v2l-8 4-8-4z", x: 16, y: 17 },
  { body: "M10 5h12v3h4v16h-3v3H9v-3H6V8h4z", insert: "M11 8h10v2h3v12h-3v2H11v-2H8V10h3z", detail: "M9 18l10-9h2L9 20z M16 24h2v2h-2z", x: 16, y: 16 },
  { body: "M5 8h22v5h3v12l-4 4H6l-4-4V13h3z", insert: "M7 13h18v10H7z", detail: "M4 24h24v2H4z M13 22h6v4h-6z M27 19h4v2h-4z", x: 16, y: 18 },
  { body: "M12 4h8v3h4v4h3v14h3v4H2v-4h3V11h3V7h4z", insert: "M13 8h6v2h3v12H10V10h3z", detail: "M5 23h22v3H5z M6 27h20v1H6z", x: 16, y: 16 },
  { body: "M4 8h11l1 3 1-3h11v14H18v2h-1v3h10v3H5v-3h10v-3h-1v-2H4z", insert: "M7 11h7v9H7z M18 11h7v9h-7z", detail: "M5 20h9v2H5z M18 20h9v2h-9z", x: 16, y: 15 },
  { body: "M3 7h26v20h-3v3h-2v-3H8v3H6v-3H3z", insert: "M6 10h20v5H6z M6 18h20v6H6z", detail: "M14 11h4v2h-4z M14 19h4v2h-4z M4 25h24v2H4z", x: 16, y: 18 },
  { body: "M2 5h8v2h12V5h8v24h-3v-3H5v3H2z", insert: "M4 8h5v16H4z M11 9h10v15H11z M23 8h5v16h-5z", detail: "M9 6h2v19H9z M21 6h2v19h-2z", x: 16, y: 16 },
  { body: "M8 11h16v3h5v7h-5v9h-3v-9H11v9H8v-9H3v-7h5z", insert: "M8 14h16v5H8z", detail: "M4 20h24v2H4z M11 27h10v2H11z", x: 16, y: 16 },
  { body: "M10 10h12v3h5v4h3v7h-5v3h-7v2h-6v-2H7v-3H2v-7h3v-4h5z", insert: "M10 15h12v2h4v5h-4v2H10v-2H6v-5h4z", detail: "M8 24h16v1H8z", x: 16, y: 20 },
  { body: "M11 5h10v3h2v19h-2v3H11v-3H9V8h2z", insert: "M12 8h8v19h-8z", detail: "M11 6h10v2H11z M11 25h10v2H11z", x: 16, y: 17 },
  { body: "M7 11h18v3h4v4h2v6h-4v3h-5v2H10v-2H5v-3H1v-6h2v-4h4z", insert: "M8 16h16v3h4v3h-5v3H9v-3H4v-3h4z", detail: "M7 15h2v2H7z M23 15h2v2h-2z M7 24h3v2H7z M22 24h3v2h-3z", x: 16, y: 20 },
  { body: "M5 5h22v21h-3v4h-3v-4H11v4H8v-4H5z", insert: "M8 8h16v13H8z", detail: "M15 7h2v15h-2z M7 20h18v2H7z M5 24h22v2H5z", x: 16, y: 15 },
  { body: "M15 2h2v5h8v2h3v2h-3v9h-2v-9h-6v13h-2V11H9v8H7v-8H4V9h3V7h8z M7 20h3v4H7z M22 20h3v4h-3z M14 24h4v5h-4z", insert: "M7 8h18v2H7z M8 21h1v2H8z M15 25h2v3h-2z M23 21h1v2h-1z", detail: "M15 3h1v4h-1z", x: 16, y: 17 },
  { body: "M5 11h19v-4h2v6h4v13H2V13h3z", insert: "M5 15h13v7H5z M20 15h7v7h-7z", detail: "M6 23h21v2H6z M23 16h2v2h-2z M23 20h2v1h-2z", x: 12, y: 18 },
] as const;

export type FurnishingDesign = { frame: number; motif: keyof typeof motifs; accent: string };

export function HomeFurnitureArt({ cell, design, color, rarity, laidFlat }: {
  cell?: number; design?: FurnishingDesign; color: string; rarity: string; laidFlat?: boolean;
}) {
  const frame = frames[design?.frame ?? Math.floor((cell ?? -1) / 5)];
  const motif = motifs[design?.motif ?? cells[cell ?? -1]];
  if (!frame || !motif) return null;
  const rare = rarity === "legendary" || rarity === "transcendent";
  return <span className="home-item-sprite">
    <svg viewBox={laidFlat ? "0 4 32 28" : "0 0 32 32"} preserveAspectRatio={laidFlat ? "none" : undefined}
      width="100%" height="100%" shapeRendering="crispEdges" aria-hidden="true">
      <path d="M5 28h22v2H5z" fill="#261c30" opacity=".28" />
      <path d={frame.body} fill={color} stroke="#36283e" strokeWidth="1.5" />
      <path d={frame.insert} fill={design?.accent ?? "#fff2e4"} opacity={rare ? ".96" : ".81"} />
      <path d={frame.detail} fill={color} opacity=".9" />
      <path d={motif} transform={`translate(${frame.x} ${frame.y})`}
        fill={color} fillRule="evenodd" />
      {rare && <path d="M5 5h1v4H5z M4 6h3v2H4z M27 10h1v4h-1z M26 11h3v2h-3z" fill="#ffe6a6" />}
    </svg>
  </span>;
}
