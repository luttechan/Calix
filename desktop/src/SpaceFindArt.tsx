import { useId } from "react";

const silhouettes = {
  crystal: ["12,2 20,7 23,15 15,26 11,30 3,19 4,10", "12,4 19,8 15,16 12,27 9,18 6,12", "12,5 15,6 10,12 9,17 7,12"],
  lantern: ["11,2 19,2 19,5 22,5 22,9 25,11 25,25 22,28 7,28 4,25 4,11 8,8 8,5 11,5", "10,10 19,10 22,13 22,24 7,24 7,13", "13,13 17,13 17,17 20,19 17,22 11,22 10,19 13,17"],
  flower: ["14,2 20,2 20,5 25,5 25,12 22,16 16,17 16,22 20,19 27,19 26,24 16,27 15,30 12,30 12,26 6,25 3,21 3,18 8,18 12,21 12,16 6,15 4,11 4,6 10,6 10,4 14,4", "8,8 13,8 13,5 18,5 18,8 22,8 22,12 18,15 12,15 8,13", "12,9 17,9 19,11 17,13 12,13 10,11"],
  compass: ["12,1 18,1 18,5 23,5 27,9 27,22 23,26 18,26 18,30 12,30 12,26 7,26 3,22 3,9 7,5 12,5", "9,8 21,8 24,11 24,20 21,23 9,23 6,20 6,11", "20,9 17,18 10,22 13,13"],
  flask: ["11,3 20,3 20,7 18,7 18,12 24,19 25,25 21,28 8,28 5,25 6,19 12,12 12,7 11,7", "9,20 13,15 16,15 21,20 22,24 20,26 9,26 8,24", "10,20 15,20 15,22 11,23 11,25 9,24"],
  crown: ["2,7 6,7 10,13 14,5 17,5 21,13 25,7 29,7 26,22 23,26 8,26 5,22", "6,12 11,17 15,9 20,17 25,12 23,22 8,22", "14,16 17,16 19,19 17,22 14,22 12,19"],
  monolith: ["15,2 21,5 21,23 25,25 25,28 5,28 5,25 10,23 10,6", "15,5 18,7 18,23 12,23 12,8", "13,9 16,11 14,14 17,16 14,20 14,16 12,14"],
  blade: ["25,2 29,2 29,8 15,23 12,23 7,29 3,29 2,26 8,19 5,15 9,12 13,16", "25,5 27,5 26,8 14,21 12,19", "24,6 26,6 14,19 13,18"],
  sceptre: ["16,3 20,1 24,4 28,5 27,12 24,16 19,16 10,29 6,29 4,26 16,13 14,9", "19,4 23,5 25,8 23,13 19,13 17,9", "19,7 22,6 23,8 22,11 19,11 18,9"],
  book: ["4,5 10,4 15,7 21,4 27,5 27,24 21,24 15,28 9,24 4,25", "7,8 11,8 15,11 21,8 24,8 24,21 20,21 15,24 10,21 7,22", "9,11 13,13 13,15 9,13"],
  key: ["18,2 25,2 29,6 29,12 25,16 20,16 10,27 5,27 5,23 2,23 2,19 7,19 13,13 13,7", "19,5 24,5 26,7 26,11 24,13 19,13 16,10 16,8", "20,7 23,7 24,10 22,12 20,12 18,10"],
} as const;

export type SpaceFindShape = keyof typeof silhouettes;

// The first find of each kind uses the original artwork. Later ports have
// their own silhouette, inlay and glints in the same 32-pixel coordinate space.
const editions: Record<string, readonly [string, string, string]> = {
  "nebula-ferri": [
    "M10 8V5L13 2H19L22 5V8L27 12L24 14V24L27 27V29H5V27L8 24V14L5 12Z",
    "M12 8V6L14 4H18L20 6V8Z M10 14H22V24H10Z",
    "M5 12H27M8 25H24M16 23Q10 22 16 16Q16 19 19 20L17 23Z"],
  "urbs-meridiana": [
    "M13 2H19V5L25 9V21L20 24V28L16 31L12 28V24L7 21V9L13 5Z",
    "M13 7H19L23 11V18L19 22H13L9 18V11Z M15 25H17V28H15Z",
    "M16 9V15L20 17M11 14H12M20 14H21M16 19V20M10 4H22"],
  "vesper-solis": [
    "M10 3H22V7L19 8V11L25 14L28 21L22 28H10L4 21L7 14L13 11V8L10 7Z",
    "M8 19H24L25 21L21 26H11L7 21Z M13 5H19V6H13Z",
    "M11 10H21M10 16L13 14M12 23Q16 17 20 23Z"],
  "lacus-astrorum": [
    "M16 1L20 10L30 12L23 19L25 29L16 24L7 29L9 19L2 12L12 10Z",
    "M16 6L19 12L25 13L20 18L22 24L16 21L10 24L12 18L7 13L13 12Z",
    "M16 7V16L22 23M16 16L8 13M4 25H8M23 27H30"],
  "rosarium-lunae": [
    "M7 5L15 2L23 5L26 9L22 16L18 18V22L26 18L25 24L17 27V30H14V26L6 23L4 17L14 21V18L8 15L5 9Z",
    "M8 7L15 4L22 7L23 10L19 15L14 16L9 13Z M7 20L13 24L8 22Z",
    "M9 8L15 13L20 9L16 7L13 8L15 10M18 25L23 22"],
  "iris-tacita": [
    "M16 2L30 26H2Z", "M16 7L26 24H6Z",
    "M4 15L16 18L29 12M16 18L30 19M16 18L16 7M16 18L22 24"],
  "mare-sidereum": [
    "M3 7H29V24H20L16 29L12 24H3Z", "M6 10H26V21H6Z",
    "M7 16Q11 11 16 16T25 16M7 19Q11 14 16 19T25 19M20 12H23M16 24V26"],
  "nox-inversa": [
    "M15 1H17V6H24L28 10L24 13L21 23L17 27V30H15V27L11 23L8 13L4 10L8 6H15Z",
    "M10 12H22L19 22L16 25L13 22Z", "M7 10H25M16 13L17 17L20 18L17 19L16 22L15 19L12 18L15 17Z"],
  "exuviae-mundi": [
    "M3 17L9 9L14 15L17 4L23 13L28 9L27 22L20 28L10 27L4 23Z",
    "M5 17L10 13L15 19L18 9L23 17L26 14L24 22L18 26L11 24Z",
    "M6 19L14 23L24 19M15 22L19 15M7 5H10M13 2V5"],
  "axis-nullus": [
    "M16 1L29 14L16 27L3 14Z M10 27H22L26 30H6Z",
    "M16 5L25 14L16 23L7 14Z M16 9L11 14L16 19L21 14Z",
    "M16 1V9M16 19V26M3 14H11M21 14H29M15 14H17"],
  "vela-abyssi": [
    "M6 4L22 2L26 5V25L8 29L5 27V7Z",
    "M10 6L23 5V22L10 25Z M8 27L24 24L23 25Z",
    "M16 8V19M11 14L21 12M12 17L16 20L21 15M7 8V23"],
  "sepulcrum-lucis": [
    "M12 15L9 10L16 1L21 8L19 15H22V24H27L30 29H2L5 24H10V15Z",
    "M15 14L12 10L16 5L19 9L17 14Z M12 17H20V24H12Z",
    "M16 8V12M10 17H21M14 17V20M6 26H26"],
  "atra-corona": [
    "M2 4L10 14L17 2L19 14L29 8L24 23L19 27L14 23L10 28L5 24Z",
    "M6 12L10 18L16 8L17 18L25 13L22 21L16 23L10 22Z",
    "M4 19L11 22L14 17L18 21L26 17M18 6L15 14L17 16"],
  "hortus-aeternus": [
    "M16 11Q3 13 3 3Q14 2 16 8Q20 1 29 3Q27 12 18 11L24 19L23 25L16 30L9 25L8 19Z",
    "M16 14L21 20V24L16 27L11 24V20Z M6 5L13 9L8 9Z M20 9L26 5L24 9Z",
    "M16 15V25M12 21L16 24L20 21"],
  "echo-primordii": [
    "M6 2H11V13L16 16L21 13V2H26V15L19 20V29H13V20L6 15Z",
    "M8 4H10V13H8Z M22 4H24V13H22Z M15 21H17V27H15Z",
    "M8 14L16 19L24 14M13 8H19M16 5V11"],
  "speculum-mundi": [
    "M16 1L25 7L28 15L23 24L18 26L22 30H10L14 26L9 24L4 15L7 7Z",
    "M16 4L23 9L25 15L21 22H11L7 15L9 9Z", "M11 14L18 7M10 19L20 9M16 22L23 15M14 27H18"],
  "nova-imperia": [
    "M27 1L30 2L28 10L17 21L18 27L11 23L6 29L2 26L9 19L5 13L12 15Z",
    "M27 4L25 10L15 20L12 17Z M6 26L11 20L12 21Z", "M26 5L14 18M7 15L16 24M8 20L14 14M21 4H27M24 1V7"],
  "ultima-fenestra": [
    "M20 1L29 10L21 18H17L13 22L15 24L12 27L10 25L6 30L2 26L13 15V9Z",
    "M20 4L26 10L20 15L15 10Z M5 26L14 17L15 18L6 27Z",
    "M20 5V14M16 10H25M10 15L17 22"],
  "atrium-omnium": [
    "M16 1L20 7L27 5L25 12L31 16L25 20L27 27L20 25L16 31L12 25L5 27L7 20L1 16L7 12L5 5L12 7Z",
    "M16 5L19 12L24 8L20 14L27 16L20 18L24 24L18 20L16 27L14 20L8 24L12 18L5 16L12 14L8 8L14 12Z",
    "M16 11L21 16L16 21L11 16Z"],
};

export function SpaceFindArt({ origin, shape, color, advanced }: {
  origin: string;
  shape: SpaceFindShape; color: string; advanced: boolean;
}) {
  const [outline, face, sparkle] = silhouettes[shape];
  const id = useId();
  const trim = advanced ? "#ffd782" : "#d2b692";
  const edition = editions[origin];
  return <svg width="100%" height="100%" viewBox="0 0 32 32" aria-hidden="true" shapeRendering="crispEdges">
    <defs>
      <linearGradient id={id} x1="0%" x2="74%" y1="0%" y2="100%">
        <stop stopColor="#fff6db"/><stop offset=".31" stopColor={color}/>
        <stop offset=".63" stopColor={color}/><stop offset="1" stopColor="#564177"/>
      </linearGradient>
    </defs>
    {edition ? <g strokeLinejoin="round">
      <path d={edition[0]} fill="#29243a" stroke="#171223" strokeWidth="2"/>
      <path d={edition[0]} fill="none" stroke={trim} strokeWidth=".65"/>
      <path d={edition[1]} fill={`url(#${id})`} fillRule="evenodd"/>
      <path d={edition[2]} stroke="#fff8d9" strokeWidth="1.3" fill="none"/>
    </g> : <>
    <polygon points={outline} fill="#30283d" stroke="#241c30" strokeWidth="1.5"/>
    <polygon points={outline} stroke={trim} strokeWidth=".65" fill="none"/>
    <polygon points={face} fill={`url(#${id})`}/>
    <g fill="none" stroke="#44314f" strokeWidth="1.1">
      {shape === "crystal" && <path d="M4 10l5 8 6-2 5-9m-5 9 7-1m-7 1-3 12M9 18l3 10"/>}
      {shape === "lantern" && <>
        <path d="M11 7h8M6 24h17M8 26h13M6 11h3v12M22 11h2v12" stroke={trim}/>
        <path d="M12 22l-1-3 3-4 1-3 4 7-2 3z" fill="#ffba5e"/>
      </>}
      {shape === "flower" && <path d="M8 10l7 2-1-7m1 7 6-2m-6 2 3 3m-3-3-3 2M5 20l8 5m3-1 9-4" stroke={trim}/>}
      {shape === "compass" && <><circle cx="15" cy="15" r="7"/><path d="M15 8v3m0 8v3M8 15h3m8 0h3M12 4h6" /></>}
      {shape === "flask" && <path d="M11 6h8m-7 5h6M7 22h2m10-2h2m-8 4h3M11 15l3-2" stroke={trim}/>}
      {shape === "crown" && <path d="M6 21l6 2h7l6-2M6 15l3 3m14 0 3-3M10 25h11" stroke={trim}/>}
      {shape === "monolith" && <path d="M15 4v18M8 25h15M8 27h15" stroke={trim}/>}
      {shape === "blade" && <path d="M6 16l10 7M7 14l9 7M6 25l4-4" stroke={trim}/>}
      {shape === "sceptre" && <path d="M7 26l9-11M12 16l5 4m-1-11 4 5 6-4" stroke={trim}/>}
      {shape === "book" && <path d="M15 11v13m3-12 4-2m-4 5 4-2m-4 5 4-2M8 16l5 2m-5 1 5 2"/>}
      {shape === "key" && <path d="M6 22l10-10m-5 3 5 5m-3-8 6 5" stroke={trim}/>}
    </g>
    {shape === "lantern" ? <path fill="#fffada" d="M14 21l1-5 2 4-1 1z"/> :
      <polygon points={sparkle} fill="#fff3dc" opacity=".94"/>}
    </>}
    {advanced && <path d="M4 3h1v5H4zM2 5h5v1H2zM28 20h1v5h-1zM26 22h5v1h-5z" fill="#ffe4a5"/>}
  </svg>;
}
