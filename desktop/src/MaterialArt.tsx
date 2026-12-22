import type { CSSProperties } from "react";
import type { Material } from "./starUpgrades";
import { regionalArt } from "./RegionalMaterialArt";

// Motifs follow the object, not list position. Each row is one study site.
const regions: Record<string, [number, string]> = {
  orchard: [108, "SD"], city: [221, "QN"], commute: [199, "DA"], river: [180, "JM"],
  library: [23, "DI"], overlook: [12, "LQ"], "rima-caeli": [207, "JV"], "portus-noctis": [159, "TB"],
  "selene-fracta": [300, "LP"], "vallis-nivis": [190, "FA"], "mare-vitreum": [346, "YU"],
  "corona-polaris": [141, "TC"], "via-cineris": [22, "RZI"], "nebula-ferri": [339, "RQB"],
  "urbs-meridiana": [42, "JEM"], "fulgur-silentii": [270, "VQE"], "vesper-solis": [16, "QBA"],
  "helion-regia": [46, "JIC"], "lacus-astrorum": [203, "ZMO"], "bibliotheca-umbrarum": [251, "IJI"],
  "rosarium-lunae": [347, "LYA"], "iris-tacita": [288, "TJQ"], "mare-sidereum": [212, "ZQO"],
  "porta-somnii": [326, "MWK"], "nox-inversa": [230, "IPQ"], "exuviae-mundi": [36, "LNR"],
  "axis-nullus": [270, "ZJX"], "vela-abyssi": [196, "TEM"], "sepulcrum-lucis": [216, "ZBR"],
  "atra-corona": [266, "TCX"], "hortus-aeternus": [85, "ZLAH"], "echo-primordii": [157, "UTXG"],
  "speculum-mundi": [210, "JMNE"], "nova-imperia": [25, "NCQB"], "ultima-fenestra": [244, "TMJU"],
  "atrium-omnium": [49, "RLTG"], "end-1": [354, "JONQ"], "end-2": [330, "ZURB"],
  "end-3": [252, "ZUQX"], "end-4": [7, "JBEQ"], "end-5": [27, "BXON"],
  "end-6": [134, "DLFS"], "end-7": [201, "UOEH"], "end-8": [40, "RLAG"],
};

const light = "var(--ore-light)", base = "var(--ore-face)", dark = "var(--ore-dark)";
const ink = "#20263f", white = "#fff9e3";

function relief(motif: string) {
  switch (motif) {
    case "S": return <>
      <path d="M9 18Q19 15 20 9Q25 25 16 27Q7 29 9 18Z"/>
      <path d="M10 22Q14 20 19 13Q19 23 13 25Z" fill={light} stroke="none"/>
      <path d="M18 12Q9 13 6 5Q15 2 18 12Z" fill="#94df8f"/>
      <path d="M18 12Q18 3 27 4Q25 11 18 12Z" fill="#58b694"/>
    </>;
    case "D": return <>
      <path d="M16 3Q25 15 25 20A9 9 0 0 1 7 20Q7 15 16 3Z"/>
      <path d="M23 16Q19 25 11 24Q16 30 22 24Q25 20 23 16" fill={dark} stroke="none"/>
      <path d="M15 11Q8 19 12 21Q14 21 15 11" fill={white} stroke="none"/>
    </>;
    case "A": return <>
      <g>{[0,72,144,216,288].map(d => <path key={d} transform={"rotate("+d+" 16 16)"} d="M16 18Q6 9 13 4L16 6L19 4Q26 9 16 18" />)}</g>
      <path d="M7 14L14 15L16 8L18 15L25 14L19 18L21 24L16 20L11 24L13 18Z" fill={light} stroke="none"/>
      <circle cx="16" cy="16" r="4" fill="#ffd377"/>
    </>;
    case "T": return <>
      <path d="M7 9L12 4L25 16L27 22L21 27L7 13Z" fill="#f7c08d"/>
      <path d="M5 22L19 5L26 11L12 28Z"/>
      <path d="M9 18L19 19M13 13L22 15M16 9L24 11" fill="none" stroke={light} strokeWidth="2"/>
      <path d="M15 25Q22 22 26 26" stroke={dark} fill="none"/>
    </>;
    case "B": return <>
      <path d="M16 29Q2 26 8 12L11 17Q17 11 14 3Q22 6 21 16L24 10Q31 26 16 29Z"/>
      <path d="M15 27Q9 24 16 16L19 21L21 20Q22 27 15 27" fill="#fff3b0" stroke="none"/>
    </>;
    case "F": return <>
      <path d="M9 24L9 16L18 6L27 4L26 13L22 16L24 17L18 21L21 22Z"/>
      <path d="M10 19L12 14L20 7L25 6L13 19Z" fill={light} stroke="none"/>
      <path d="M5 28L21 12" fill="none"/>
    </>;
    case "L": return <>
      <path d="M8 23Q2 13 16 8L26 4L24 15L19 16L22 18Q19 27 8 23Z"/>
      <path d="M8 20L12 13L22 8Q9 10 8 20" stroke="none" fill={light}/>
      <path d="M5 27L21 10M11 20L12 15M15 16L19 16" fill="none"/>
    </>;
    case "I": return <>
      <path d="M10 6L24 6L22 26L7 26Z" fill="#f7deaf"/>
      <path d="M10 4H25L26 8H9ZM7 23H23L22 28H6Z"/>
      <path d="M12 12H20M11 15H17" stroke={dark}/>
      <path d="M18 18L23 19L24 23L20 25L16 22Z"/>
    </>;
    case "J": return <>
      <path d="M5 20L11 7L21 4L27 17L17 28Z"/>
      <path d="M6 20L13 18L21 5L11 8Z" fill={light} stroke="none"/>
      <path d="M14 18L26 17L17 27Z" fill={dark} stroke="none"/>
      <path d="M14 17L19 7" stroke={white}/>
    </>;
    case "M": return <>
      <circle cx="16" cy="16" r="11"/>
      <path d="M25 12Q25 26 12 25Q20 27 24 22Q28 17 25 12" fill={dark} stroke="none"/>
      <circle cx="13" cy="12" r="5" fill={light} stroke="none"/><circle cx="11" cy="11" r="2.6" fill={white} stroke="none"/>
      <path d="M8 19Q12 25 20 23" stroke={light} fill="none"/>
    </>;
    case "C": return <>
      <path d="M7 24L4 10L11 14L16 5L21 14L28 10L25 24Z" fill="#ffc86c"/>
      <path d="M8 24H24V27H8Z" fill="#ffdf98"/>
      <path d="M12 17L16 11L20 17L16 22Z"/>
      <path d="M8 17L9 20M24 17L23 20" stroke={white}/>
    </>;
    case "Y": return <>
      <path d="M12 28L13 20L6 17L4 10L8 10L9 14L14 15L13 6L17 4L18 17L22 14L22 8L26 6L27 16L19 21L20 28Z"/>
      <path d="M16 26L16 17M16 11V7M24 13V9" stroke={light}/>
    </>;
    case "U": return <>
      <path d="M4 23Q10 22 12 13Q17 1 28 12Q20 10 20 17Q24 22 29 21Q17 30 4 23Z"/>
      <path d="M7 22Q12 22 14 15T25 10Q18 12 18 16Q16 23 7 22" fill={light} stroke="none"/>
      <path d="M11 24L25 23" stroke={dark}/>
    </>;
    case "V": return <>
      <path d="M16 4H26L18 14H25L9 29L14 18L7 19Z"/>
      <path d="M17 6L21 6L13 15L17 15L11 17Z" stroke="none" fill={light}/>
    </>;
    case "P": return <>
      <path d="M21 4A12 12 0 1 0 28 20Q14 24 13 14Q12 8 21 4Z"/>
      <path d="M14 6Q4 14 11 23Q1 15 14 6" stroke="none" fill={light}/>
      <path d="M22 7L24 11L28 13L24 14L22 18L20 14L17 13L20 11Z" fill={white}/>
    </>;
    case "H": return <>
      <path d="M16 28L4 15L5 8L11 5L16 10L21 5L27 8L28 15Z"/>
      <path d="M7 14L10 8L16 14Z" fill={light} stroke="none"/>
      <path d="M16 26L26 15H19Z" fill={dark} stroke="none"/>
    </>;
    case "W": return <>
      {[0,1].map(n=><g key={n} transform={n?"translate(32 0) scale(-1 1)":undefined}>
        <path d="M16 16Q10 5 3 6Q2 14 8 17Q4 23 10 26Q16 24 16 16Z"/>
        <path d="M12 14L6 10L8 14Z" fill={light} stroke="none"/><circle cx="11" cy="20" r="2" fill={light} stroke="none"/>
      </g>)}
      <path d="M16 22V13L13 9M16 13L19 9" fill="none"/>
    </>;
    case "K": return <>
      <path d="M5 23L20 8L24 12L18 18L20 20L17 23L15 21L13 23L15 25L11 28Z" fill="#facc78"/>
      <circle cx="21" cy="10" r="7"/><path d="M17 10L21 6L25 10L21 14Z" fill={light}/>
    </>;
    case "R": return <>
      <path d="M4 22L7 11L15 5L24 9L28 22L23 26L9 26Z"/>
      <path d="M7 12L15 6L23 10L14 13L10 22L5 21Z" fill={light} stroke="none"/>
      <path d="M12 24L19 18L26 22L22 25Z" fill={dark} stroke="none"/>
    </>;
    case "E": return <>
      <circle cx="16" cy="16" r="11" fill={dark}/><circle cx="16" cy="16" r="8"/>
      <path d="M8 24L13 13L24 7L18 19Z" fill="#fff1bd"/>
      <path d="M13 14L19 18L8 24Z" fill="#ee8260"/>
    </>;
    case "O": return <>
      <circle cx="16" cy="16" r="10"/><path d="M8 15L19 9" fill="none" stroke={light} strokeWidth="3"/>
      <ellipse cx="16" cy="16" rx="15" ry="4" transform="rotate(-26 16 16)" strokeWidth="2.5" stroke={ink} fill="none"/>
      <ellipse cx="16" cy="16" rx="15" ry="4" transform="rotate(-26 16 16)" stroke="#ffdd8f" fill="none"/>
    </>;
    case "X": return <>
      <circle cx="16" cy="16" r="11"/><circle cx="16" cy="16" r="7" fill={ink}/>
      <path d="M5 13Q7 6 14 5" fill="none" stroke={light} strokeWidth="2"/>
      <path d="M14 16L16 13L18 16L16 19Z" fill={white} stroke="none"/>
    </>;
    case "G": return <>
      <circle cx="16" cy="7" r="3" fill="#edbf7a"/>
      <circle cx="16" cy="24" r="4" fill="#ffe18f"/>
      <path d="M6 22Q9 20 9 14A7 7 0 0 1 23 14Q23 20 26 22L24 24H8Z"/>
      <path d="M12 18L14 11M9 21H23" stroke={light} fill="none" strokeWidth="2"/>
    </>;
    case "Z": return <>
      <path d="M12 9L7 4H25L20 9Q31 23 21 27H10Q2 21 12 9Z"/>
      <path d="M11 10H21" stroke="#ffe69b" strokeWidth="3"/>
      <path d="M12 19L15 17L16 14L18 17L21 19L18 20L16 23L15 20Z" fill={light}/>
    </>;
    case "N": return <>
      <path d="M16 3L20 11L29 13L22 19L24 28L16 23L8 28L10 19L3 13L12 11Z"/>
      <path d="M16 6L16 17L6 14L13 13Z" fill={light} stroke="none"/>
      <path d="M16 17L22 25L16 21L10 25Z" fill={dark} stroke="none"/>
    </>;
    default: return <>
      <path d="M16 2L25 10L23 22L16 29L7 20L9 9Z"/>
      <path d="M16 4V26L11 18L12 10Z" fill={light} stroke="none"/>
      <path d="M23 11L18 16L16 27L22 21Z" fill={dark} stroke="none"/>
      <path d="M12 11L15 7" stroke={white} strokeWidth="2"/>
    </>;
  }
}

export function MaterialArt({ part }: { part: Material }) {
  const specialty = regionalArt[part.id];
  if (specialty) return <svg viewBox="0 0 32 32" className="star-material" aria-hidden="true"
    data-sprite={part.id} fill="none" stroke={ink} strokeWidth="1.55" strokeLinecap="round" strokeLinejoin="round">
    {specialty}
  </svg>;
  const [site, raw] = part.id.split("/");
  const [tone, motifs] = regions[site] ?? [210, "Q"];
  const index = Number(raw);
  const hue = (tone + ([0, 39, -26, 67][index] ?? 0) + 360) % 360;
  const palette = {
    "--ore-dark": "hsl(" + hue + " 57% 42%)",
    "--ore-face": "hsl(" + hue + " 79% 68%)",
    "--ore-light": "hsl(" + ((hue+21)%360) + " 94% 87%)",
  } as CSSProperties;
  return <svg viewBox="0 0 32 32" className="star-material" data-sprite={part.id} style={palette} aria-hidden="true">
    <g fill={base} stroke={ink} strokeLinejoin="round" strokeLinecap="round" strokeWidth="1.45">
      {relief(motifs[index])}
    </g>
    {index > 0 && <path d="M26 1L27 5L31 6L27 7L26 11L25 7L21 6L25 5Z" fill={white} stroke={dark} strokeWidth=".8"/>}
  </svg>;
}
