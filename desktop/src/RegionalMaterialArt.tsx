import type { ReactElement } from "react";

// Hand-drawn at 32 units. IDs stay stable across language and inventory order.
export const regionalArt: Readonly<Record<string, ReactElement | undefined>> = {
  // 꿀사과 꽃잎
  "orchard/2": <g>
    <path fill="#83ca79" d="M17 18Q4 17 3 26Q12 30 17 18ZM13 17Q6 8 11 4Q19 7 13 17Z"/>
    <path fill="none" d="M6 25 14 20" stroke="#427755" strokeWidth="1.25"/>
    <path fill="#ffa4cc" d="M13 23Q7 8 20 4Q24 3 23 8Q31 6 29 13Q27 23 13 23Z"/>
    <path fill="#ff7191" d="M13 22Q19 20 25 13L22 18L27 16Q24 22 13 22" stroke="none"/>
    <path fill="#fff0dd" d="M14 18Q12 8 21 6L19 11Q16 11 14 18" stroke="none"/>
    <path fill="none" d="M15 20 21 12" stroke="#e36989" strokeWidth="1.25"/>
    <path fill="#ffc664" d="M22 26Q21 24 25 19Q32 25 26 28Q23 29 22 26"/>
    <circle fill="#fffce4" cx="24" cy="24" r="1" stroke="none"/>
  </g>,
  // 심야 전차표
  "city/2": <g>
    <g transform="translate(16 16) scale(0.91) translate(-16 -16)"><g transform="rotate(-22 16 16)"><path fill="#91ceff" d="M2 8H30V13Q25 16 30 19V24H2V19Q7 16 2 13Z"/><path fill="#4979c8" d="M5 21H28V23H4Z" stroke="none"/><path fill="none" d="M22 9V11M22 14V16M22 19V21" stroke="#40397c" strokeWidth="1.25"/><path fill="#f6efe5" d="M8 18V13Q8 11 10 11H16Q18 11 18 13V18Z" stroke="#40397c" strokeWidth="1.1"/><path fill="#6394ed" d="M10 13H16V15H10Z" stroke="none"/><path fill="none" d="M10 20 11 18M16 20 15 18" stroke="#40397c" strokeWidth="1.25"/><g transform="translate(26 11) scale(0.6)"><path fill="#fff19d" d="M0-5 1.4-1.4 5 0 1.4 1.4 0 5-1.4 1.4-5 0-1.4-1.4Z" stroke="none" strokeWidth="1"/></g></g><circle fill="#ffc664" cx="24" cy="23" r="5"/><g transform="translate(24 23) scale(0.6)"><path fill="#fffce4" d="M0-5 1.4-1.4 5 0 1.4 1.4 0 5-1.4 1.4-5 0-1.4-1.4Z" stroke="none" strokeWidth="1"/></g></g>
  </g>,
  // 유리 달팽이
  "commute/2": <g>
    <path fill="#65ced9" d="M4 23Q9 19 17 19Q21 20 22 17L26 15Q32 17 29 22Q26 28 11 26Q3 26 4 23Z"/>
    <path fill="none" d="M23 18 22 11M27 17 29 11" stroke="#22233f" strokeWidth="1.7"/>
    <circle fill="#9cffe7" cx="22" cy="10" r="1.9"/>
    <circle fill="#9cffe7" cx="29" cy="10" r="1.9"/>
    <circle fill="#a8e9ff" cx="12" cy="15" r="9.6"/>
    <path fill="#6c90e6" d="M6 18Q12 24 19 16Q19 24 11 23Q7 22 6 18Z" stroke="none"/>
    <path fill="none" d="M12 24Q4 19 9 13Q13 9 16 13T12 18Q11 17 13 15" stroke="#435194" strokeWidth="1.6"/>
    <g transform="translate(8 10) scale(0.64)"><path fill="#fffce4" d="M0-5 1.4-1.4 5 0 1.4 1.4 0 5-1.4 1.4-5 0-1.4-1.4Z" stroke="none" strokeWidth="1"/></g>
    <circle fill="#22233f" cx="26.5" cy="19.5" r="1" stroke="none"/>
  </g>,
  // 물잠자리 날개
  "river/2": <g>
    <path fill="#baf9ef" d="M6 27Q5 13 15 6Q22 1 23 7Q24 16 6 27Z"/>
    <path fill="#7fc7f1" d="M7 27Q16 13 27 14Q32 16 26 21Q18 27 7 27Z"/>
    <path fill="none" d="M7 26 18 10M11 20 11 12M14 16 20 13M10 25 23 18M15 23 23 22M17 21 17 18" stroke="#366f9e" strokeWidth="1.1"/>
    <path fill="#fffce4" d="M10 15Q14 6 20 6L15 9Z" stroke="none"/>
    <circle fill="#54c8cb" cx="7" cy="25" r="3"/>
    <circle fill="#fffce4" cx="6" cy="24" r="1" stroke="none"/>
    <g transform="translate(26 8) scale(0.7)"><path fill="#fff19d" d="M0-5 1.4-1.4 5 0 1.4 1.4 0 5-1.4 1.4-5 0-1.4-1.4Z" stroke="none" strokeWidth="1"/></g>
  </g>,
  // 압화 편지지
  "library/2": <g>
    <g transform="rotate(9 16 16)"><path fill="#f8dda5" d="M5 4H25Q23 10 27 26Q21 27 7 29Q3 15 5 4Z"/><path fill="#fffce4" d="M6 5H23L7 8 8 25Q5 18 6 5" stroke="none"/><path fill="none" d="M10 10H20M10 13H18M11 16H15M11 23H14" stroke="#b36f55" strokeWidth="1.25"/><path fill="none" d="M16 24Q21 18 20 13" stroke="#46785c" strokeWidth="1.5"/><path fill="#79b67c" d="M19 21Q20 16 26 17Q24 22 19 21ZM18 20Q14 19 15 15Q19 15 18 20Z" stroke="#22233f" strokeWidth="1"/><path fill="#f07b9a" d="M20 13Q14 11 17 7Q19 5 21 8Q23 3 26 7Q30 12 23 14Z" stroke="#22233f" strokeWidth="1.2"/><circle fill="#fff19d" cx="22" cy="10" r="1.8" stroke="none"/></g>
    <path fill="#ed527e" d="M10 26 14 24 12 29 10 28 8 31 7 26Z"/>
  </g>,
  // 솔바람 풍경
  "overlook/2": <g>
    <path fill="none" d="M16 3 16 6M16 16V23" stroke="#22233f" strokeWidth="2"/>
    <path fill="#ffc664" d="M4 14Q10 12 13 6H19Q22 12 28 14V17H4Z"/>
    <path fill="#cd673e" d="M5 14H27L26 16H6Z" stroke="none"/>
    <path fill="none" d="M9 13Q14 10 15 7" stroke="#fff19d" strokeWidth="1.25"/>
    <circle fill="#4b917c" cx="16" cy="7" r="3.1"/>
    <path fill="#71cabe" d="M16 17 13 22 9 20 5 22 7 25 12 24Q17 31 22 25L24 22Q18 23 16 17Z"/>
    <circle fill="#fffce4" cx="18" cy="24" r="1" stroke="none"/>
    <path fill="#ffa4cc" d="M14 25H19L21 30H16Z" stroke="#22233f" strokeWidth="1.1"/>
  </g>,
  // 하늘 유리 조각
  "rima-caeli/2": <g>
    <path fill="#6394ed" d="M5 10 17 4 28 8 24 20 10 29 3 19Z"/>
    <path fill="#aff9ff" d="M6 11 17 5 18 12 10 18 4 18Z" stroke="none"/>
    <path fill="#414795" d="M11 28 13 20 23 16 23 20Z" stroke="none"/>
    <path fill="#a090ff" d="M18 12 27 9 23 16Z" stroke="none"/>
    <path fill="none" d="M4 15 13 16 15 13 18 14 25 9M13 16 18 20 16 24" stroke="#fffce4" strokeWidth="1.65"/>
    <g transform="translate(11 9) scale(0.6599999999999999)"><path fill="#fffce4" d="M0-5 1.4-1.4 5 0 1.4 1.4 0 5-1.4 1.4-5 0-1.4-1.4Z" stroke="none" strokeWidth="1"/></g>
    <path fill="#b2e5ff" d="M23 26 27 22 29 27 26 29Z"/>
  </g>,
  // 길잡이 부표
  "portus-noctis/2": <g>
    <path fill="#ed527e" d="M8 21 10 11 15 7H19L23 12 24 21 20 26H12Z"/>
    <path fill="#f6efe5" d="M10 14H22L23 18H9Z" stroke="none"/>
    <path fill="#b74471" d="M19 10 22 13 23 21 19 25H16Q22 17 19 10" stroke="none"/>
    <path fill="#ffc664" d="M12 10V6Q16 1 20 6V10Z"/>
    <path fill="#fff19d" d="M13 9V6H17V9Z" stroke="none"/>
    <path fill="none" d="M10 10H22M12 22 14 24M6 20H26" stroke="#22233f" strokeWidth="1.7"/>
    <path fill="#46a4ec" d="M3 23Q7 27 11 24Q16 28 21 24Q25 27 29 23L27 28Q22 31 16 28Q9 31 5 28Z"/>
    <path fill="none" d="M7 27H10M22 27H25" stroke="#9cffe7" strokeWidth="1.25"/>
    <path fill="none" d="M6 5 9 7M26 5 23 7" stroke="#ffc664" strokeWidth="1.8"/>
  </g>,
  // 조각달 화관
  "selene-fracta/2": <g>
    <path fill="#efc369" d="M17 3A13 13 0 1 0 29 18Q13 27 11 12Q10 6 17 3Z"/>
    <path fill="#fff19d" d="M11 6Q3 14 12 23Q2 17 11 6" stroke="none"/>
    <path fill="#8d97dc" d="M10 22Q2 24 5 29Q11 30 13 26Q9 31 18 30L17 25Q19 29 24 27L21 20Z"/>
    <path fill="#f99fc8" d="M9 19Q5 17 8 13L12 15Q15 12 17 15L18 19 21 23 16 24 13 27 10 23 6 23Z"/>
    <circle fill="#fff19d" cx="13" cy="20" r="2.5" stroke="#57366f" strokeWidth="1.1"/>
    <g transform="translate(22 10) scale(1.2)"><path fill="#fffce4" d="M0-5 1.4-1.4 5 0 1.4 1.4 0 5-1.4 1.4-5 0-1.4-1.4Z" stroke="#57366f" strokeWidth="1.4"/></g>
    <circle fill="#fff19d" cx="26" cy="15" r="1.2" stroke="none"/>
  </g>,
  // 만년설 방울
  "vallis-nivis/2": <g>
    <path fill="#beeaff" d="M5 22Q9 19 8 15Q8 7 16 6Q24 7 24 15Q23 19 27 22L26 24H6Z"/>
    <circle fill="#6394ed" cx="16" cy="6" r="2.6"/>
    <path fill="#78abf1" d="M5 21Q15 18 27 21V24Q16 27 5 24Z"/>
    <path fill="#8694d6" d="M20 9Q23 10 23 18L19 18Z" stroke="none"/>
    <path fill="none" d="M11 15 13 11" stroke="#fffce4" strokeWidth="2"/>
    <path fill="#ffc664" d="M13 25Q13 30 17 29Q21 29 20 25Z"/>
    <g transform="translate(17 15) scale(1.08)"><path fill="#fffce4" d="M0-5 1.4-1.4 5 0 1.4 1.4 0 5-1.4 1.4-5 0-1.4-1.4Z" stroke="#5578aa" strokeWidth="1"/></g>
    <g transform="translate(26 8) scale(0.6)"><path fill="#bafaff" d="M0-5 1.4-1.4 5 0 1.4 1.4 0 5-1.4 1.4-5 0-1.4-1.4Z" stroke="none" strokeWidth="1"/></g>
  </g>,
  // 바다 유리병
  "mare-vitreum/2": <g>
    <g transform="rotate(13 16 16)"><path fill="#acdceb" d="M11 5H21L20 11Q31 19 22 27Q16 30 9 26Q2 18 12 11Z"/><path fill="#2a9bd6" d="M8 18Q12 14 16 17T25 16Q28 28 15 27Q6 26 8 18" stroke="none"/><path fill="#5cded8" d="M9 21Q14 18 17 20T24 20Q23 26 15 26Q9 26 9 21" stroke="none"/><path fill="#fbb977" d="M11 3H21V7H11Z"/><path fill="none" d="M10 9H22" stroke="#22233f" strokeWidth="1.25"/><path fill="none" d="M9 18 11 15" stroke="#fffce4" strokeWidth="2"/><g transform="translate(19 20) scale(0.7)"><path fill="#fff19d" d="M0-5 1.4-1.4 5 0 1.4 1.4 0 5-1.4 1.4-5 0-1.4-1.4Z" stroke="none" strokeWidth="1"/></g><circle fill="#fffce4" cx="15" cy="22" r="1.2" stroke="none"/></g>
    <circle fill="#9cffe7" cx="26" cy="11" r="2.2"/>
    <circle fill="#9cffe7" cx="29" cy="6" r="1.1" stroke="none"/>
  </g>,
  // 오로라 깃
  "corona-polaris/2": <g>
    <path fill="#83eade" d="M4 28 9 20 7 18 10 9 12 13 15 7Q20 3 29 3L27 12 22 14 26 15 21 21 16 21 18 24 11 24Z"/>
    <path fill="#8f8ae5" d="M6 27 24 8 21 14 24 16 17 19 19 22 11 23Z" stroke="none"/>
    <path fill="#b6ff98" d="M12 16 17 9 25 5 16 15Z" stroke="none"/>
    <path fill="none" d="M5 28Q15 14 24 8" stroke="#fffce4" strokeWidth="1.6"/>
    <g transform="translate(8 8) scale(0.64)"><path fill="#fff19d" d="M0-5 1.4-1.4 5 0 1.4 1.4 0 5-1.4 1.4-5 0-1.4-1.4Z" stroke="none" strokeWidth="1"/></g>
    <g transform="translate(25 23) scale(0.8)"><path fill="#e6d4ff" d="M0-5 1.4-1.4 5 0 1.4 1.4 0 5-1.4 1.4-5 0-1.4-1.4Z" stroke="#57366f" strokeWidth="1"/></g>
  </g>,
  // 석양의 모자이크
  "via-cineris/3": <g>
    <g transform="translate(16 16) scale(0.89) translate(-16 -16)"><g transform="rotate(16 16 16)"><path fill="#ac515a" d="M5 3H26L29 10 26 26 16 29 12 26H4L2 13 5 10Z"/><path fill="#ffc664" d="M7 6H23L26 11 23 24H7Z"/><path fill="#cd673e" d="M8 21H22L22 23H8Z" stroke="none"/><path fill="#e98969" d="M9 18A6 6 0 0 1 21 18Z" stroke="#57366f"/><path fill="none" d="M8 18H23M15 7V11M21 9 19 12M9 9 12 12M8 14H10M21 14H23M13 19 12 24M19 19V24" stroke="#883758" strokeWidth="1.25"/><path fill="none" d="M12 16 15 14" stroke="#fff19d" strokeWidth="1.7"/></g><path fill="#ffaf73" d="M25 19 29 17 30 22 26 24Z"/></g>
  </g>,
  // 자철 나선
  "nebula-ferri/3": <g>
    <path fill="#7680a9" d="M6 7Q24-2 27 9Q28 13 9 20Q5 24 19 27L14 30Q-4 27 7 16L21 10Q24 5 7 11Z"/>
    <path fill="#cbddf0" d="M6 8Q20 1 25 8Q20 5 6 10M7 17 23 11 17 15 7 19" stroke="none"/>
    <path fill="#ca7b6d" d="M11 5Q10 12 19 14Q34 18 23 26L14 30 12 26Q27 21 20 19Q3 15 7 6Z"/>
    <path fill="#ffc486" d="M8 7 10 6Q8 12 17 15Q6 13 8 7M15 27Q25 24 25 21L24 24 15 29Z" stroke="none"/>
    <g transform="translate(24 7) scale(0.62)"><path fill="#fffce4" d="M0-5 1.4-1.4 5 0 1.4 1.4 0 5-1.4 1.4-5 0-1.4-1.4Z" stroke="none" strokeWidth="1"/></g>
  </g>,
  // 해시계 문자판
  "urbs-meridiana/3": <g>
    <path fill="#e1a452" d="M3 17 9 9 22 9 29 18V22L22 27H10L3 23Z"/>
    <path fill="#fff19d" d="M3 17 10 11H22L29 18 21 24H10Z"/>
    <path fill="#d78848" d="M12 18 24 15 21 19 17 22Z" stroke="none"/>
    <path fill="none" d="M6 18H9M11 21 12 20M17 23V21M22 21 21 20M25 18H23" stroke="#cd673e" strokeWidth="1.25"/>
    <path fill="#4d779a" d="M10 19 18 3 20 17 17 20Z"/>
    <path fill="#9cffe7" d="M12 18 18 6 17 16Z" stroke="none"/>
    <path fill="none" d="M7 23 10 25M21 25 26 22" stroke="#fff9c3" strokeWidth="1.25"/>
  </g>,
  // 뇌운 구슬
  "fulgur-silentii/3": <g>
    <circle fill="#6381bd" cx="16" cy="16" r="13"/>
    <path fill="#40397c" d="M6 18Q15 22 27 14Q28 27 15 28Q8 27 6 18" stroke="none"/>
    <path fill="#acd0ff" d="M8 16C2 14 6 8 11 10C12 4 20 4 21 10C28 7 29 16 24 16Z" stroke="#40397c"/>
    <path fill="#fff19d" d="M15 12H22L17 17H21L11 26 14 19H10Z" stroke="#40397c" strokeWidth="1.2"/>
    <path fill="none" d="M7 8 11 6M24 23 25 21" stroke="#fffce4" strokeWidth="1.65"/>
    <g transform="translate(25 6) scale(0.64)"><path fill="#fffce4" d="M0-5 1.4-1.4 5 0 1.4 1.4 0 5-1.4 1.4-5 0-1.4-1.4Z" stroke="none" strokeWidth="1"/></g>
  </g>,
  // 태양 나비
  "vesper-solis/3": <g>
    <g><path fill="#ee5c45" d="M16 14Q6 2 3 7Q1 16 9 18Q3 25 9 28Q15 28 16 18Z"/><path fill="#ffc664" d="M5 8Q8 7 15 16L7 14ZM9 19 14 18 9 25Z" stroke="none"/><path fill="none" d="M6 11 10 13M11 22 12 20" stroke="#ffe999" strokeWidth="1.5"/><path fill="none" d="M16 15Q17 9 12 6" stroke="#22233f" strokeWidth="1.3"/><g transform="translate(32 0) scale(-1 1)"><path fill="#ee5c45" d="M16 14Q6 2 3 7Q1 16 9 18Q3 25 9 28Q15 28 16 18Z"/><path fill="#ffc664" d="M5 8Q8 7 15 16L7 14ZM9 19 14 18 9 25Z" stroke="none"/><path fill="none" d="M6 11 10 13M11 22 12 20" stroke="#ffe999" strokeWidth="1.5"/><path fill="none" d="M16 15Q17 9 12 6" stroke="#22233f" strokeWidth="1.3"/></g></g>
    <circle fill="#fff19d" cx="16" cy="16" r="3"/>
    <circle fill="#ffc664" cx="16" cy="21" r="2.1"/>
    <g transform="translate(16 5) scale(0.72)"><path fill="#fff19d" d="M0-5 1.4-1.4 5 0 1.4 1.4 0 5-1.4 1.4-5 0-1.4-1.4Z" stroke="none" strokeWidth="1"/></g>
  </g>,
  // 사자 갈기 장식
  "helion-regia/3": <g>
    <path fill="#cd673e" d="M3 12 5 6 11 7 16 2 21 7 27 6 29 12 27 16 29 21 25 21 24 25 20 25 16 30 11 26 7 25 6 22 3 20 5 16Z"/>
    <g><path fill="#ffc664" d="M16 10 11 10Q6 6 7 13L9 15 9 20 14 24H16" stroke="#22233f" strokeWidth="1.25"/><path fill="#fff19d" d="M14 11 10 12 11 15 13 15Z" stroke="none"/><g transform="translate(32 0) scale(-1 1)"><path fill="#ffc664" d="M16 10 11 10Q6 6 7 13L9 15 9 20 14 24H16" stroke="#22233f" strokeWidth="1.25"/><path fill="#fff19d" d="M14 11 10 12 11 15 13 15Z" stroke="none"/></g></g>
    <path fill="#ffc664" d="M14 11H18V23H14Z" stroke="none"/>
    <g><path fill="none" d="M10 14 13 15" stroke="#57366f" strokeWidth="1.6"/><circle fill="#22233f" cx="12.4" cy="16.4" r="1" stroke="none"/><g transform="translate(32 0) scale(-1 1)"><path fill="none" d="M10 14 13 15" stroke="#57366f" strokeWidth="1.6"/><circle fill="#22233f" cx="12.4" cy="16.4" r="1" stroke="none"/></g></g>
    <path fill="#fffce4" d="M12 20Q13 17 16 19Q19 17 20 20Q20 23 16 22Q12 23 12 20Z" stroke="#22233f" strokeWidth="1"/>
    <path fill="#22233f" d="M13 18H19L16 21Z" stroke="none"/>
    <g transform="translate(16 7) scale(0.64)"><path fill="#fffce4" d="M0-5 1.4-1.4 5 0 1.4 1.4 0 5-1.4 1.4-5 0-1.4-1.4Z" stroke="none" strokeWidth="1"/></g>
  </g>,
  // 별연꽃 꽃술
  "lacus-astrorum/3": <g>
    <path fill="#669cce" d="M16 28Q4 25 2 15Q11 14 16 20Q22 13 30 15Q28 26 16 28Z"/>
    <g><path fill="#a4f4ef" d="M16 27Q6 22 7 9Q15 12 16 23Z"/><path fill="none" d="M16 21 12 11" stroke="#ffc664" strokeWidth="1.8"/><circle fill="#fff19d" cx="12" cy="10" r="2.2"/><g transform="translate(32 0) scale(-1 1)"><path fill="#a4f4ef" d="M16 27Q6 22 7 9Q15 12 16 23Z"/><path fill="none" d="M16 21 12 11" stroke="#ffc664" strokeWidth="1.8"/><circle fill="#fff19d" cx="12" cy="10" r="2.2"/></g></g>
    <path fill="#fcf4d8" d="M16 28Q8 23 16 15Q24 23 16 28Z"/>
    <g transform="translate(16 6) scale(0.9199999999999999)"><path fill="#fff19d" d="M0-5 1.4-1.4 5 0 1.4 1.4 0 5-1.4 1.4-5 0-1.4-1.4Z" stroke="#57366f" strokeWidth="1.2"/></g>
    <path fill="none" d="M12 29H20" stroke="#a1a6ea" strokeWidth="1.25"/>
  </g>,
  // 호수의 별자리
  "lacus-astrorum/4": <g>
    <path fill="#547bcd" d="M2 11 7 6 14 8 23 4 28 11 25 21 18 27 8 24Z"/>
    <path fill="#40397c" d="M4 12 10 17 18 17 26 10 24 20 18 26 8 23Z" stroke="none"/>
    <path fill="none" d="M7 12 12 20 19 11 23 16M19 11 13 9" stroke="#fff19d" strokeWidth="1.25"/>
    <circle fill="#ffc664" cx="7" cy="12" r="2"/>
    <circle fill="#fffce4" cx="13" cy="9" r="1.7"/>
    <g transform="translate(12 20) scale(0.9)"><path fill="#fffce4" d="M0-5 1.4-1.4 5 0 1.4 1.4 0 5-1.4 1.4-5 0-1.4-1.4Z" stroke="none" strokeWidth="1"/></g>
    <g transform="translate(19 11) scale(0.8)"><path fill="#fff19d" d="M0-5 1.4-1.4 5 0 1.4 1.4 0 5-1.4 1.4-5 0-1.4-1.4Z" stroke="none" strokeWidth="1"/></g>
    <circle fill="#9cffe7" cx="23" cy="16" r="1.7" stroke="none"/>
    <path fill="#9cffe7" d="M4 24Q11 25 16 27L27 21Q23 29 16 29Q9 28 4 24Z"/>
  </g>,
  // 저문 달의 펜촉
  "bibliotheca-umbrarum/3": <g>
    <path fill="#637194" d="M4 28 9 11 21 5 28 12 22 23Z"/>
    <path fill="#cfa2e4" d="M6 26 10 12 20 7 15 17Z" stroke="none"/>
    <path fill="#ffc664" d="M7 27 18 17 26 12 21 21Z" stroke="none"/>
    <path fill="#c78853" d="M17 7 23 2 30 10 26 15Z"/>
    <path fill="none" d="M21 6 27 11" stroke="#fff19d" strokeWidth="1.8"/>
    <path fill="none" d="M5 27 16 16" stroke="#22233f" strokeWidth="1.7"/>
    <circle fill="#57366f" cx="16" cy="16" r="2.3"/>
    <g transform="translate(23 19) scale(0.45999999999999996)"><path fill="#fffce4" d="M0-5 1.4-1.4 5 0 1.4 1.4 0 5-1.4 1.4-5 0-1.4-1.4Z" stroke="none" strokeWidth="1"/></g>
    <circle fill="#695cb5" cx="7" cy="6" r="2.1"/>
  </g>,
  // 금서의 자물쇠
  "bibliotheca-umbrarum/4": <g>
    <path fill="#514479" d="M5 13 5 9Q4 5 9 5H23Q27 5 27 9V25H8Q5 25 5 21Z"/>
    <path fill="#f9ca82" d="M5 9H27V13H5Z"/>
    <path fill="none" d="M9 10 20 10" stroke="#fffce4" strokeWidth="1.25"/>
    <path fill="none" d="M11 17V13C11 6 21 6 21 13V17" stroke="#22233f" strokeWidth="4"/>
    <path fill="none" d="M11 17V13C11 6 21 6 21 13V17" stroke="#ffc664" strokeWidth="2"/>
    <path fill="#ffc664" d="M8 15H24L23 23 16 29 9 23Z"/>
    <path fill="#c64a80" d="M11 18H21L20 22 16 26 12 22Z" stroke="#57366f" strokeWidth="1"/>
    <path fill="#22233f" d="M15 21 16 18 17 21 18 23H14Z" stroke="none"/>
    <g transform="translate(25 5) scale(0.6799999999999999)"><path fill="#fffce4" d="M0-5 1.4-1.4 5 0 1.4 1.4 0 5-1.4 1.4-5 0-1.4-1.4Z" stroke="none" strokeWidth="1"/></g>
  </g>,
  // 달장미 향수
  "rosarium-lunae/3": <g>
    <path fill="#ffc4dc" d="M11 4 16 2 21 4 19 9H13Z"/>
    <path fill="#ffc664" d="M11 8H21L20 12H12Z"/>
    <path fill="#ffe9fa" d="M12 12H20L27 18 23 28H9L5 18Z"/>
    <path fill="#dd619e" d="M7 19Q11 17 15 19T25 18L22 26H10Z" stroke="none"/>
    <path fill="#ffa4cc" d="M9 21 12 24H20L23 21 21 26H11Z" stroke="none"/>
    <path fill="#ffc664" d="M16 15 20 19 16 23 12 19Z" stroke="#57366f" strokeWidth="1"/>
    <circle fill="#fffce4" cx="16" cy="19" r="1.4" stroke="none"/>
    <path fill="none" d="M8 18 12 14" stroke="#fffce4" strokeWidth="1.8"/>
    <g transform="translate(24 8) scale(0.72)"><path fill="#fff19d" d="M0-5 1.4-1.4 5 0 1.4 1.4 0 5-1.4 1.4-5 0-1.4-1.4Z" stroke="none" strokeWidth="1"/></g>
  </g>,
  // 한밤의 겹장미
  "rosarium-lunae/4": <g>
    <path fill="#4fae94" d="M11 21Q5 19 3 28L13 26 22 30 21 23Q28 26 30 16L23 18Z"/>
    <path fill="#d85089" d="M4 14Q2 7 10 7Q12 1 20 5Q26 3 27 11Q31 17 24 20Q21 27 13 24Q6 25 6 19Z"/>
    <path fill="#fa90b2" d="M5 12Q13 5 19 7Q27 10 24 17Q22 21 17 21L10 18Z" stroke="#57366f" strokeWidth="1.2"/>
    <path fill="#fb709b" d="M6 14Q7 21 16 22Q18 17 12 13Q9 10 6 14Z" stroke="#57366f" strokeWidth="1.25"/>
    <path fill="none" d="M15 16Q24 17 20 11Q17 8 12 11L17 13" stroke="#57366f" strokeWidth="1.5"/>
    <path fill="none" d="M11 9Q16 6 19 8" stroke="#fffce4" strokeWidth="1.25"/>
    <g transform="translate(25 7) scale(0.6)"><path fill="#fffce4" d="M0-5 1.4-1.4 5 0 1.4 1.4 0 5-1.4 1.4-5 0-1.4-1.4Z" stroke="none" strokeWidth="1"/></g>
  </g>,
  // 채운 리본
  "iris-tacita/3": <g>
    <path fill="#9283e7" d="M4 19Q12 28 18 15Q24 6 29 14L27 25 23 21Q15 31 5 26Z"/>
    <path fill="#ffa4cc" d="M3 9Q8 3 14 11Q18 16 21 10Q26 3 29 9L27 17Q21 12 17 21Q12 27 7 20L3 22Z"/>
    <path fill="#ffe78b" d="M4 10Q8 6 13 13Q18 18 23 10L27 9 27 12Q21 11 18 18Q14 22 9 16L4 13Z" stroke="none"/>
    <path fill="#a1efdc" d="M4 13Q8 12 11 17Q15 21 19 16L24 12 27 12 27 15Q23 13 17 20Q13 23 9 18L5 17Z" stroke="none"/>
    <g transform="translate(13 11) scale(0.6599999999999999)"><path fill="#fffce4" d="M0-5 1.4-1.4 5 0 1.4 1.4 0 5-1.4 1.4-5 0-1.4-1.4Z" stroke="none" strokeWidth="1"/></g>
    <g transform="translate(23 23) scale(0.8800000000000001)"><path fill="#fff19d" d="M0-5 1.4-1.4 5 0 1.4 1.4 0 5-1.4 1.4-5 0-1.4-1.4Z" stroke="#22233f" strokeWidth="0.95"/></g>
  </g>,
  // 빛을 가둔 프리즘
  "iris-tacita/4": <g>
    <path fill="#6085de" d="M2 23 13 4 23 7 30 23 15 29Z"/>
    <path fill="#e1faff" d="M4 22 13 6 15 25Z" stroke="none"/>
    <path fill="#67e4f6" d="M14 5 22 8 15 25Z" stroke="none"/>
    <path fill="#dd95ef" d="M23 9 28 22 16 26Z" stroke="none"/>
    <path fill="#fff5a1" d="M4 20 14 15 27 16 28 18 14 17 4 22Z" stroke="none"/>
    <path fill="none" d="M4 20 13 16 26 16" stroke="#fffce4" strokeWidth="1.15"/>
    <g transform="translate(14 16) scale(1)"><path fill="#fffce4" d="M0-5 1.4-1.4 5 0 1.4 1.4 0 5-1.4 1.4-5 0-1.4-1.4Z" stroke="none" strokeWidth="1"/></g>
    <g transform="translate(25 5) scale(0.6)"><path fill="#fff19d" d="M0-5 1.4-1.4 5 0 1.4 1.4 0 5-1.4 1.4-5 0-1.4-1.4Z" stroke="none" strokeWidth="1"/></g>
  </g>,
  // 은하 소라
  "mare-sidereum/3": <g>
    <path fill="#e2adff" d="M3 17 8 14 6 9 11 10 13 4 17 8 23 5 23 11 29 12 26 16 29 22 22 21Q16 26 6 29L8 22Z"/>
    <path fill="#847dd8" d="M8 26 14 18 22 20Z" stroke="none"/>
    <circle fill="#9bbdff" cx="17" cy="15" r="8"/>
    <path fill="none" d="M17 23Q24 20 22 14Q20 9 15 12Q12 14 15 17T19 14" stroke="#454b94" strokeWidth="1.5"/>
    <path fill="#fff4d6" d="M5 26Q9 16 17 18Q16 23 5 26Z" stroke="#40397c" strokeWidth="1"/>
    <g transform="translate(14 9) scale(0.6599999999999999)"><path fill="#fffce4" d="M0-5 1.4-1.4 5 0 1.4 1.4 0 5-1.4 1.4-5 0-1.4-1.4Z" stroke="none" strokeWidth="1"/></g>
    <circle fill="#fffce4" cx="22" cy="16" r="1.1" stroke="none"/>
  </g>,
  // 별고래의 노래
  "mare-sidereum/4": <g>
    <path fill="#5799e7" d="M4 10Q15 8 17 16Q21 10 29 12Q28 19 20 20Q17 26 12 28L7 26Q15 22 13 18Q5 18 4 10Z"/>
    <path fill="#a7f2ef" d="M6 12Q14 12 15 20L12 17Q8 17 6 12M18 18Q20 14 26 14L21 18Z" stroke="none"/>
    <path fill="none" d="M17 8V3L25 5V9" stroke="#22233f" strokeWidth="2"/>
    <circle fill="#fff19d" cx="15" cy="9" r="2.5"/>
    <circle fill="#fff19d" cx="23" cy="10" r="2.4"/>
    <path fill="none" d="M5 21 9 21M21 24Q26 23 28 20M19 28H24" stroke="#5cded8" strokeWidth="1.25"/>
    <g transform="translate(8 5) scale(0.6)"><path fill="#fffce4" d="M0-5 1.4-1.4 5 0 1.4 1.4 0 5-1.4 1.4-5 0-1.4-1.4Z" stroke="none" strokeWidth="1"/></g>
  </g>,
  // 꿈지기 깃펜
  "porta-somnii/3": <g>
    <path fill="#6352a4" d="M3 28 7 19 18 12 19 15 11 24Z"/>
    <path fill="#e4aff9" d="M7 21 8 12 11 8 13 12 14 6Q20 2 29 3L27 11 20 13 25 14 22 18 17 18 18 20 11 22Z"/>
    <path fill="#9860e5" d="M10 21 23 9 21 14 23 15 16 16 15 20Z" stroke="none"/>
    <path fill="#fffce4" d="M16 12 17 7 25 5Z" stroke="none"/>
    <path fill="none" d="M4 27Q16 13 23 9" stroke="#65418a" strokeWidth="1.4"/>
    <path fill="none" d="M7 19 12 23" stroke="#ffc664" strokeWidth="2.8"/>
    <circle fill="#7da8e5" cx="23" cy="25" r="3.3"/>
    <g transform="translate(23 24) scale(0.52)"><path fill="#fffce4" d="M0-5 1.4-1.4 5 0 1.4 1.4 0 5-1.4 1.4-5 0-1.4-1.4Z" stroke="none" strokeWidth="1"/></g>
  </g>,
  // 백일몽 오르골
  "porta-somnii/4": <g>
    <path fill="#6e6ad2" d="M5 18 4 6Q12 2 24 4L27 17Z"/>
    <path fill="#d4b3fe" d="M8 15 7 7Q12 5 22 6L24 15Z" stroke="#22233f" strokeWidth="1"/>
    <path fill="#a378c9" d="M3 15 25 14 29 18 26 26 10 29 4 24Z"/>
    <path fill="#ffc664" d="M3 15 24 13 29 18 10 21Z"/>
    <path fill="#8152ae" d="M11 22 27 19 25 25 11 28Z" stroke="none"/>
    <circle fill="#fff19d" cx="18" cy="23" r="1.8" stroke="#57366f" strokeWidth="1"/>
    <path fill="#fff2b6" d="M17 6Q10 15 21 13Q18 19 13 16Q8 9 17 6Z" stroke="#57366f" strokeWidth="1.05"/>
    <g transform="translate(23 6) scale(0.72)"><path fill="#fffce4" d="M0-5 1.4-1.4 5 0 1.4 1.4 0 5-1.4 1.4-5 0-1.4-1.4Z" stroke="none" strokeWidth="1"/></g>
    <path fill="none" d="M7 17 10 18" stroke="#fffce4" strokeWidth="1.25"/>
  </g>,
  // 뒤집힌 모래시계
  "nox-inversa/3": <g>
    <g transform="translate(16 16) scale(0.92) translate(-16 -16)"><g transform="rotate(13 16 16)"><path fill="#afb9f6" d="M7 4H25Q25 12 18 16Q25 19 25 28H7Q7 20 14 16Q7 12 7 4Z"/><path fill="#40397c" d="M10 6H23Q20 13 16 14Q12 13 10 6M10 26Q11 19 16 18Q21 19 22 26Z" stroke="none"/><path fill="#ffc664" d="M10 6H22L20 10L17 9L16 14L12 10ZM16 20L17 23L22 26H10Z" stroke="none"/><path fill="none" d="M16 11V16M16 18V18.3M10 8L12 12M21 20L23 24" stroke="#fffce4" strokeWidth="1.4"/><path fill="#ffc664" d="M6 2H26V6H6ZM6 26H26V30H6Z"/><path fill="none" d="M8 3.5H20M9 27.5H18" stroke="#fff19d" strokeWidth="1.4"/></g><g transform="translate(26 9) scale(0.6)"><path fill="#fffce4" d="M0-5 1.4-1.4 5 0 1.4 1.4 0 5-1.4 1.4-5 0-1.4-1.4Z" stroke="none" strokeWidth="1"/></g></g>
  </g>,
  // 밤을 삼킨 해
  "nox-inversa/4": <g>
    <g><path fill="#ed527e" d="M16 1L21 9L30 8L25 17L30 25L21 24L16 31Z" stroke="none"/><g transform="translate(32 0) scale(-1 1)"><path fill="#ed527e" d="M16 1L21 9L30 8L25 17L30 25L21 24L16 31Z" stroke="none"/></g></g>
    <circle fill="#cd673e" cx="16" cy="16" r="11.5"/>
    <circle fill="#fff19d" cx="16" cy="16" r="9.6" stroke="none"/>
    <circle fill="#231d49" cx="15.2" cy="15.2" r="8.9" stroke="none"/>
    <path fill="#453378" d="M8 13Q12 4 20 9Q11 9 13 18Z" stroke="none"/>
    <g transform="translate(23.5 22) scale(1.1199999999999999)"><path fill="#fffce4" d="M0-5 1.4-1.4 5 0 1.4 1.4 0 5-1.4 1.4-5 0-1.4-1.4Z" stroke="none" strokeWidth="1"/></g>
    <circle fill="#ffc664" cx="8" cy="11" r="1.3" stroke="none"/>
  </g>,
  // 행성의 허물
  "exuviae-mundi/3": <g>
    <path fill="#7a95c1" d="M4 17Q3 6 14 3L12 10L17 8L16 17L24 13L22 20L29 17Q26 28 14 28Q5 26 4 17Z"/>
    <path fill="#bfe0e1" d="M4 16Q3 9 12 5L10 12L14 11L12 18Z" stroke="none"/>
    <path fill="#40397c" d="M5 17Q17 24 27 19L24 24Q14 28 8 23Z" stroke="none"/>
    <path fill="none" d="M5 16Q11 24 24 20M8 23L16 26" stroke="#ffc664" strokeWidth="1.6"/>
    <path fill="#8dd5de" d="M19 3L26 6L20 10Z"/>
    <path fill="#9ebcf4" d="M26 11L30 10L29 14Z"/>
    <path fill="none" d="M6 13L8 9" stroke="#fffce4" strokeWidth="2"/>
  </g>,
  // 화석 속의 숲
  "exuviae-mundi/4": <g>
    <path fill="#cd673e" d="M7 5L21 2L27 9L29 20L21 29L7 27L2 19Z"/>
    <path fill="#ffc664" d="M9 7L20 4L25 11L24 22L16 26L6 22L6 14Z" stroke="none"/>
    <path fill="#fff19d" d="M9 8L19 5L23 11L16 21L6 19Z" stroke="none"/>
    <path fill="#7b4143" d="M15 23V20L9 21L13 16L10 17L14 12H12L16 7L20 13H18L22 17H19L23 21L17 20V23L21 25L14 26L10 22Z" stroke="none"/>
    <path fill="none" d="M8 22V15M6 18L8 13L10 18M23 24V15M21 18L23 14L25 18" stroke="#ac5239" strokeWidth="1.25"/>
    <path fill="none" d="M6 12L9 7L15 5M23 24L26 20" stroke="#fffce4" strokeWidth="1.9"/>
    <g transform="translate(23 8) scale(0.8)"><path fill="#fffce4" d="M0-5 1.4-1.4 5 0 1.4 1.4 0 5-1.4 1.4-5 0-1.4-1.4Z" stroke="none" strokeWidth="1"/></g>
  </g>,
  // 부서진 북침
  "axis-nullus/3": <g>
    <circle fill="#665583" cx="16" cy="16" r="11.9"/>
    <circle fill="#212944" cx="16" cy="16" r="9.7" stroke="#fff19d" strokeWidth="1.1"/>
    <g><path fill="#fff19d" d="M7 16L12 14V18Z" stroke="none"/><g transform="translate(32 0) scale(-1 1)"><path fill="#fff19d" d="M7 16L12 14V18Z" stroke="none"/></g></g>
    <path fill="#ed527e" d="M13 12L23 1L21 12L19 10L17 13Z"/>
    <path fill="#fffce4" d="M14 11L22 3L17 11Z" stroke="none"/>
    <path fill="#5cded8" d="M7 29L11 16L15 18L18 15L20 18Z"/>
    <path fill="none" d="M9 26L14 20" stroke="#9cffe7" strokeWidth="2"/>
    <circle fill="#ffc664" cx="4" cy="8" r="1.6" stroke="none"/>
    <path fill="none" d="M16 4V5M17 27L20 26" stroke="#fff19d" strokeWidth="1.8"/>
  </g>,
  // 부유하는 천구의
  "axis-nullus/4": <g>
    <circle fill="#594092" cx="16" cy="15" r="10" stroke="#ffc664" strokeWidth="1.9"/>
    <g transform="rotate(-38 16 16)"><path fill="none" d="M2 15C2 8 30 8 30 15S2 22 2 15Z" stroke="#22233f" strokeWidth="3.1"/><path fill="none" d="M2 15C2 8 30 8 30 15S2 22 2 15Z" stroke="#ffc664" strokeWidth="1.9"/></g>
    <g transform="rotate(35 16 16)"><path fill="none" d="M16 3C8 3 8 26 16 26C24 26 24 3 16 3Z" stroke="#ffb889" strokeWidth="1.5"/></g>
    <circle fill="#5cded8" cx="16" cy="15" r="5"/>
    <g transform="translate(16 14) scale(0.76)"><path fill="#fffce4" d="M0-5 1.4-1.4 5 0 1.4 1.4 0 5-1.4 1.4-5 0-1.4-1.4Z" stroke="none" strokeWidth="1"/></g>
    <circle fill="#fff19d" cx="13" cy="4" r="1.8" stroke="none"/>
    <circle fill="#fffce4" cx="29" cy="10" r="1.7" stroke="none"/>
    <path fill="#ffc664" d="M14 25L18 25L24 30H8Z"/>
  </g>,
  // 심해 매듭
  "vela-abyssi/3": <g>
    <g><path fill="none" d="M4 25Q1 20 8 16Q0 10 6 6Q10 3 16 10L24 16Q30 21 28 25" stroke="#22233f" strokeWidth="6"/><g transform="translate(32 0) scale(-1 1)"><path fill="none" d="M4 25Q1 20 8 16Q0 10 6 6Q10 3 16 10L24 16Q30 21 28 25" stroke="#22233f" strokeWidth="6"/></g></g>
    <path fill="none" d="M5 25Q1 21 9 16Q0 9 7 6Q11 4 16 10L24 16Q31 21 27 25" stroke="#4c7ee6" strokeWidth="3.4"/>
    <path fill="none" d="M27 25Q31 21 23 16Q32 9 25 6Q21 4 16 10L8 16Q1 21 5 25" stroke="#5cded8" strokeWidth="3.4"/>
    <path fill="#2e4e91" d="M16 10L23 16L16 24L9 16Z" stroke="#22233f" strokeWidth="3"/>
    <path fill="none" d="M10 16L16 11L22 16L16 22Z" stroke="#9cffe7" strokeWidth="2.9"/>
    <path fill="#ffc664" d="M13 23L16 20L19 23L16 30Z"/>
    <circle fill="#fffce4" cx="7" cy="7" r="1.5" stroke="none"/>
    <circle fill="#fffce4" cx="24" cy="6" r="1.4" stroke="none"/>
  </g>,
  // 나침반 해파리
  "vela-abyssi/4": <g>
    <path fill="none" d="M8 16C16 23 2 24 8 28M23 17Q18 21 26 25M17 18Q13 22 16 29" stroke="#22233f" strokeWidth="5"/>
    <path fill="none" d="M8 16C16 23 2 24 8 28M23 17Q18 21 26 25" stroke="#bc91fd" strokeWidth="2.4"/>
    <path fill="none" d="M17 18Q13 22 16 29" stroke="#5cded8" strokeWidth="2.5"/>
    <path fill="#6394ed" d="M3 16C1 0 26-6 29 15L25 19L21 16Q16 24 11 17L7 20Z"/>
    <path fill="#5cded8" d="M4 13Q7 0 20 4L25 10L21 14L10 16Z" stroke="none"/>
    <g transform="translate(16 11) scale(1.56)"><path fill="#fff19d" d="M0-5 1.4-1.4 5 0 1.4 1.4 0 5-1.4 1.4-5 0-1.4-1.4Z" stroke="#40397c" strokeWidth="1"/></g>
    <circle fill="#ff8e77" cx="16" cy="11" r="1.7" stroke="none"/>
    <path fill="none" d="M7 10L10 6" stroke="#fffce4" strokeWidth="2"/>
    <circle fill="#9cffe7" cx="26" cy="29" r="1.3" stroke="none"/>
  </g>,
  // 푸른 추모화
  "sepulcrum-lucis/3": <g>
    <path fill="#38778c" d="M15 23Q9 19 3 21Q5 29 15 27L19 30L21 28L18 25Q28 26 30 18Q21 17 15 23Z"/>
    <g><path fill="#7494fb" d="M17 24Q4 25 2 10L11 12L7 4Q16 7 17 19Z"/><g transform="translate(32 0) scale(-1 1)"><path fill="#7494fb" d="M17 24Q4 25 2 10L11 12L7 4Q16 7 17 19Z"/></g></g>
    <g><path fill="#99deff" d="M16 22Q8 20 4 13Q9 13 14 17L10 7Q17 14 16 22Z" stroke="none"/><g transform="translate(32 0) scale(-1 1)"><path fill="#99deff" d="M16 22Q8 20 4 13Q9 13 14 17L10 7Q17 14 16 22Z" stroke="none"/></g></g>
    <path fill="#afaaff" d="M16 23Q6 16 16 2Q26 16 16 23Z"/>
    <path fill="#fffce4" d="M16 20Q11 15 16 5Q21 15 16 20Z" stroke="none"/>
    <circle fill="#5cded8" cx="16" cy="14" r="2" stroke="none"/>
    <g transform="translate(25 6) scale(0.8)"><path fill="#fff19d" d="M0-5 1.4-1.4 5 0 1.4 1.4 0 5-1.4 1.4-5 0-1.4-1.4Z" stroke="none" strokeWidth="1"/></g>
  </g>,
  // 꺼지지 않는 초
  "sepulcrum-lucis/4": <g>
    <path fill="#ffc664" d="M2 23Q16 19 30 23L25 28H7Z"/>
    <path fill="#9cb9ef" d="M9 13Q15 10 23 13V24Q16 27 9 24Z"/>
    <path fill="#fffce4" d="M9 12L15 10L23 12V18Q21 21 19 18V16L16 17V22Q12 24 12 20V16L9 18Z"/>
    <path fill="#6394ed" d="M16 13Q6 11 15 1Q15 6 19 6L21 3Q25 12 16 13Z"/>
    <path fill="#9cffe7" d="M16 12Q12 11 15 6L20 10Q19 13 16 12Z" stroke="none"/>
    <path fill="none" d="M8 27H16" stroke="#f6efe5" strokeWidth="1.7"/>
    <g transform="translate(27 9) scale(0.6)"><path fill="#ffc664" d="M0-5 1.4-1.4 5 0 1.4 1.4 0 5-1.4 1.4-5 0-1.4-1.4Z" stroke="none" strokeWidth="1"/></g>
  </g>,
  // 칠흑의 깃장식
  "atra-corona/3": <g>
    <path fill="#392a61" d="M6 25Q0 13 12 6L11 11L17 5L28 2Q27 10 24 13L19 14L24 15L20 20L15 19L16 22L9 25Z" stroke="#b3a7da" strokeWidth="1.3"/>
    <path fill="#8262bb" d="M5 21Q4 14 9 11L8 17L18 9Z" stroke="none"/>
    <path fill="#a279ae" d="M11 21L25 5L22 12L17 13L17 17Z" stroke="none"/>
    <path fill="none" d="M5 28L22 9" stroke="#ffc664" strokeWidth="1.7"/>
    <path fill="#ffc664" d="M5 20L12 26L10 29L2 24Z"/>
    <circle fill="#ed527e" cx="7" cy="25" r="2.1" stroke="#22233f" strokeWidth="1.2"/>
    <g transform="translate(24 21) scale(0.74)"><path fill="#fff19d" d="M0-5 1.4-1.4 5 0 1.4 1.4 0 5-1.4 1.4-5 0-1.4-1.4Z" stroke="none" strokeWidth="1"/></g>
  </g>,
  // 일식의 보관
  "atra-corona/4": <g>
    <circle fill="#57366f" cx="16" cy="12" r="9.5" stroke="#ffc664" strokeWidth="2"/>
    <circle fill="#22233f" cx="15" cy="10.5" r="8" stroke="none"/>
    <g><path fill="#764295" d="M16 25L7 27L2 10L10 17L9 9L16 16Z" stroke="#ffc664" strokeWidth="1.5"/><g transform="translate(32 0) scale(-1 1)"><path fill="#764295" d="M16 25L7 27L2 10L10 17L9 9L16 16Z" stroke="#ffc664" strokeWidth="1.5"/></g></g>
    <path fill="#ffc664" d="M5 22Q15 19 27 22L25 28Q16 26 7 28Z"/>
    <path fill="#94225f" d="M16 11L22 21L16 28L10 21Z" stroke="#fff19d" strokeWidth="1.5"/>
    <path fill="#ffa4cc" d="M16 14V23L13 20Z" stroke="none"/>
    <g transform="translate(22 6) scale(0.8)"><path fill="#fffce4" d="M0-5 1.4-1.4 5 0 1.4 1.4 0 5-1.4 1.4-5 0-1.4-1.4Z" stroke="none" strokeWidth="1"/></g>
    <circle fill="#fffce4" cx="8" cy="25" r="1.45" stroke="none"/>
    <circle fill="#fffce4" cx="24" cy="25" r="1.45" stroke="none"/>
  </g>,
  // 불사초 뿌리
  "hortus-aeternus/4": <g>
    <path fill="#e58050" d="M12 8L17 6L20 9L18 13L22 16L22 22L28 26L20 25L17 19L16 24L12 30L13 19L5 25L6 20L12 15Z"/>
    <path fill="#ffc664" d="M12 9L19 9L16 15L19 18L17 17L14 20V16L9 20L14 13Z" stroke="none"/>
    <path fill="#5cded8" d="M14 11Q5 12 3 4Q13 3 14 11Q18 1 29 3Q26 12 14 11Z"/>
    <path fill="none" d="M6 6L11 8M19 8L24 5" stroke="#9cffe7" strokeWidth="2"/>
    <path fill="none" d="M12 12L16 13M9 18L11 17" stroke="#fff19d" strokeWidth="1.25"/>
    <g transform="translate(24 14) scale(0.8)"><path fill="#fff19d" d="M0-5 1.4-1.4 5 0 1.4 1.4 0 5-1.4 1.4-5 0-1.4-1.4Z" stroke="none" strokeWidth="1"/></g>
  </g>,
  // 낙원의 석류
  "hortus-aeternus/5": <g>
    <path fill="#bf364f" d="M11 8L8 2L14 4L17 1L19 5L24 4L21 9Q31 14 27 23Q22 33 9 28Q0 23 5 13Z"/>
    <path fill="#ed527e" d="M7 19Q6 10 15 9L19 24L10 26Z" stroke="none"/>
    <path fill="#ffca85" d="M7 16L13 11L21 10L26 14L27 21L21 26L16 27L11 24Z"/>
    <g><circle fill="#c12b52" cx="12" cy="17" r="2.4" stroke="none"/><circle fill="#ffa4cc" cx="11.5" cy="16.1" r="0.95" stroke="none"/></g>
    <g><circle fill="#c12b52" cx="16" cy="14" r="2.4" stroke="none"/><circle fill="#ffa4cc" cx="15.5" cy="13.1" r="0.95" stroke="none"/></g>
    <g><circle fill="#c12b52" cx="21" cy="15" r="2.4" stroke="none"/><circle fill="#ffa4cc" cx="20.5" cy="14.1" r="0.95" stroke="none"/></g>
    <g><circle fill="#c12b52" cx="17" cy="19" r="2.4" stroke="none"/><circle fill="#ffa4cc" cx="16.5" cy="18.1" r="0.95" stroke="none"/></g>
    <g><circle fill="#c12b52" cx="23" cy="20" r="2.4" stroke="none"/><circle fill="#ffa4cc" cx="22.5" cy="19.1" r="0.95" stroke="none"/></g>
    <g><circle fill="#c12b52" cx="14" cy="23" r="2.4" stroke="none"/><circle fill="#ffa4cc" cx="13.5" cy="22.1" r="0.95" stroke="none"/></g>
    <g><circle fill="#c12b52" cx="20" cy="24" r="2.4" stroke="none"/><circle fill="#ffa4cc" cx="19.5" cy="23.1" r="0.95" stroke="none"/></g>
    <path fill="none" d="M6 16L8 12" stroke="#fffce4" strokeWidth="1.75"/>
    <g transform="translate(22 9) scale(0.74)"><path fill="#fffce4" d="M0-5 1.4-1.4 5 0 1.4 1.4 0 5-1.4 1.4-5 0-1.4-1.4Z" stroke="none" strokeWidth="1"/></g>
  </g>,
  // 메아리 황동관
  "echo-primordii/4": <g>
    <path fill="#cd673e" d="M5 10L10 7L16 19Q21 24 23 16L17 10L27 3Q26 11 29 17Q31 29 19 29Q11 29 8 17Z"/>
    <path fill="#ffc664" d="M3 12L2 7L13 3L14 8Z"/>
    <path fill="none" d="M7 12L14 24Q22 31 26 22" stroke="#fff19d" strokeWidth="2"/>
    <path fill="none" d="M7 16L12 13M10 20L14 18" stroke="#834138" strokeWidth="1.25"/>
    <path fill="#ffc664" d="M15 8L26 2L29 6L18 13Z"/>
    <path fill="none" d="M18 8L24 5M4 8L10 6" stroke="#fffce4" strokeWidth="1.7"/>
    <g transform="translate(22 16) scale(0.64)"><path fill="#fff19d" d="M0-5 1.4-1.4 5 0 1.4 1.4 0 5-1.4 1.4-5 0-1.4-1.4Z" stroke="none" strokeWidth="1"/></g>
  </g>,
  // 태초의 현
  "echo-primordii/5": <g>
    <g><path fill="none" d="M12 9L13 23M16 8V21" stroke="#fff19d" strokeWidth="1.45"/><g transform="translate(32 0) scale(-1 1)"><path fill="none" d="M12 9L13 23M16 8V21" stroke="#fff19d" strokeWidth="1.45"/></g></g>
    <path fill="#ffc664" d="M6 8L26 8L26 11L6 11Z"/>
    <g><path fill="#db8a3d" d="M16 28Q2 24 4 15Q6 9 2 7Q4 1 9 3Q13 4 10 10Q4 22 16 23Z"/><path fill="none" d="M7 5L7 9Q2 23 15 25" stroke="#fff19d" strokeWidth="1.8"/><g transform="translate(32 0) scale(-1 1)"><path fill="#db8a3d" d="M16 28Q2 24 4 15Q6 9 2 7Q4 1 9 3Q13 4 10 10Q4 22 16 23Z"/><path fill="none" d="M7 5L7 9Q2 23 15 25" stroke="#fff19d" strokeWidth="1.8"/></g></g>
    <path fill="#ffc664" d="M16 20L24 27L22 29H10L8 27Z"/>
    <circle fill="#5cded8" cx="16" cy="25" r="2.9" stroke="#22233f" strokeWidth="1.1"/>
    <g transform="translate(16 5) scale(0.8)"><path fill="#fffce4" d="M0-5 1.4-1.4 5 0 1.4 1.4 0 5-1.4 1.4-5 0-1.4-1.4Z" stroke="none" strokeWidth="1"/></g>
  </g>,
  // 거울 달팽이집
  "speculum-mundi/4": <g>
    <path fill="#8379da" d="M3 21Q0 2 18 3Q30 3 30 17Q30 26 22 26L10 30Z"/>
    <path fill="#dee7ff" d="M6 22L9 10L18 4L24 6L28 15L23 23L16 22L16 26L10 28Z" stroke="none"/>
    <path fill="none" d="M6 24Q3 7 16 7Q29 7 25 17Q23 23 16 20Q12 15 17 13L20 15" stroke="#4d5db6" strokeWidth="2.5"/>
    <path fill="#6394ed" d="M10 28L6 22L11 18L17 26Z"/>
    <path fill="#9cffe7" d="M9 24L11 20L14 24L11 26Z" stroke="none"/>
    <g transform="translate(24 8) scale(0.86)"><path fill="#fffce4" d="M0-5 1.4-1.4 5 0 1.4 1.4 0 5-1.4 1.4-5 0-1.4-1.4Z" stroke="none" strokeWidth="1"/></g>
    <circle fill="#5cded8" cx="19" cy="16" r="1.7" stroke="none"/>
  </g>,
  // 쌍둥이 거울
  "speculum-mundi/5": <g>
    <g><path fill="#d38bac" d="M7 29L9 21Q0 18 2 10Q3 3 11 3Q16 5 15 14Q15 20 12 21L11 30Z"/><path fill="#6861b2" d="M6 17L4 12L6 7L11 6L13 9V15L10 19Z" stroke="#fff19d" strokeWidth="1.1"/><path fill="#cee5ff" d="M5 12L10 7L12 9L6 15ZM7 16L12 12L11 15L8 18Z" stroke="none"/><circle fill="#fff19d" cx="10" cy="23" r="1.4" stroke="none"/><g transform="translate(32 0) scale(-1 1)"><path fill="#d38bac" d="M7 29L9 21Q0 18 2 10Q3 3 11 3Q16 5 15 14Q15 20 12 21L11 30Z"/><path fill="#6861b2" d="M6 17L4 12L6 7L11 6L13 9V15L10 19Z" stroke="#fff19d" strokeWidth="1.1"/><path fill="#cee5ff" d="M5 12L10 7L12 9L6 15ZM7 16L12 12L11 15L8 18Z" stroke="none"/><circle fill="#fff19d" cx="10" cy="23" r="1.4" stroke="none"/></g></g>
    <g transform="translate(16 16) scale(1)"><path fill="#fffce4" d="M0-5 1.4-1.4 5 0 1.4 1.4 0 5-1.4 1.4-5 0-1.4-1.4Z" stroke="none" strokeWidth="1"/></g>
    <g transform="translate(16 5) scale(0.6)"><path fill="#ffc664" d="M0-5 1.4-1.4 5 0 1.4 1.4 0 5-1.4 1.4-5 0-1.4-1.4Z" stroke="none" strokeWidth="1"/></g>
  </g>,
  // 백금 월계수
  "nova-imperia/4": <g>
    <g><path fill="none" d="M21 29Q4 24 6 11" stroke="#ffc664" strokeWidth="2.4"/><path fill="#f6efe5" d="M5 16Q1 16 1 9Q6 10 6 14Q5 6 13 2Q15 9 7 13L13 10Q15 17 7 20L14 17Q13 23 9 24Q2 24 2 17L6 20Z"/><path fill="#acb2dd" d="M7 12L12 5L12 8ZM7 18L12 12L11 16L8 19ZM10 23L13 19L12 22ZM5 22L3 19L8 23Z" stroke="none"/><g transform="translate(32 0) scale(-1 1)"><path fill="none" d="M21 29Q4 24 6 11" stroke="#ffc664" strokeWidth="2.4"/><path fill="#f6efe5" d="M5 16Q1 16 1 9Q6 10 6 14Q5 6 13 2Q15 9 7 13L13 10Q15 17 7 20L14 17Q13 23 9 24Q2 24 2 17L6 20Z"/><path fill="#acb2dd" d="M7 12L12 5L12 8ZM7 18L12 12L11 16L8 19ZM10 23L13 19L12 22ZM5 22L3 19L8 23Z" stroke="none"/></g></g>
    <path fill="#ffc664" d="M12 25L16 22L20 25L16 30Z"/>
    <g transform="translate(16 14) scale(0.96)"><path fill="#fff19d" d="M0-5 1.4-1.4 5 0 1.4 1.4 0 5-1.4 1.4-5 0-1.4-1.4Z" stroke="none" strokeWidth="1"/></g>
  </g>,
  // 제국의 심장석
  "nova-imperia/5": <g>
    <g><path fill="#ffc664" d="M16 26L6 21L1 9L9 12L6 3L16 7Z"/><path fill="none" d="M4 12L10 19M10 8L8 5" stroke="#cd673e" strokeWidth="1.75"/><g transform="translate(32 0) scale(-1 1)"><path fill="#ffc664" d="M16 26L6 21L1 9L9 12L6 3L16 7Z"/><path fill="none" d="M4 12L10 19M10 8L8 5" stroke="#cd673e" strokeWidth="1.75"/></g></g>
    <path fill="#c22960" d="M16 12L21 8L26 14L24 22L16 30L8 22L6 14L11 8Z" stroke="#fff19d" strokeWidth="1.5"/>
    <path fill="#ed527e" d="M16 15L21 10L23 15L16 26L10 16L12 12Z" stroke="none"/>
    <path fill="#ffa4cc" d="M16 15L19 13L16 23L13 16Z" stroke="none"/>
    <path fill="none" d="M9 15L11 12" stroke="#fffce4" strokeWidth="1.8"/>
    <g transform="translate(16 6) scale(0.8)"><path fill="#fffce4" d="M0-5 1.4-1.4 5 0 1.4 1.4 0 5-1.4 1.4-5 0-1.4-1.4Z" stroke="none" strokeWidth="1"/></g>
  </g>,
  // 수평선 필름
  "ultima-fenestra/4": <g>
    <g transform="translate(16 16) scale(0.91) translate(-16 -16)"><g transform="rotate(-13 16 16)"><path fill="#262b49" d="M2 6H30V26H2Z" stroke="#aba5cb" strokeWidth="1.2"/><path fill="#feaa78" d="M3 11H13V21H3ZM15 11H29V21H15Z" stroke="none"/><path fill="#5372be" d="M3 11H13V14H3ZM15 11H29V14H15Z" stroke="none"/><circle fill="#fff19d" cx="20" cy="18" r="3" stroke="none"/><path fill="#594675" d="M3 15L10 19H13V21H3ZM15 18H23L29 15V21H15Z" stroke="none"/><path fill="none" d="M5 8.5h1m4 0h1m4 0h1m4 0h1m4 0h1" stroke="#f6efe5" strokeWidth="1.9"/><path fill="none" d="M5 23.5h1m4 0h1m4 0h1m4 0h1m4 0h1" stroke="#f6efe5" strokeWidth="1.9"/><path fill="none" d="M15 19H21" stroke="#fff19d" strokeWidth="1.3"/></g></g>
  </g>,
  // 황혼의 스테인드글라스
  "ultima-fenestra/5": <g>
    <path fill="#57366f" d="M4 29V15Q5 6 16 2Q27 6 28 15V29Z" stroke="#ffc664" strokeWidth="1.5"/>
    <path fill="#6757d8" d="M6 26V15Q9 7 16 5Q24 8 26 15V26Z" stroke="none"/>
    <circle fill="#ed527e" cx="16" cy="18" r="6" stroke="#40397c" strokeWidth="1.5"/>
    <path fill="#ffb769" d="M10 18Q16 8 22 18L16 24Z" stroke="none"/>
    <path fill="#5cded8" d="M6 19L13 26H6ZM26 19L19 26H26Z" stroke="none"/>
    <path fill="none" d="M16 3V11L6 17L13 27M16 11L26 17L19 27M4 27H28M9 7L11 14M23 7L21 14" stroke="#fff19d" strokeWidth="1.35"/>
    <g transform="translate(16 18) scale(1)"><path fill="#fffce4" d="M0-5 1.4-1.4 5 0 1.4 1.4 0 5-1.4 1.4-5 0-1.4-1.4Z" stroke="none" strokeWidth="1"/></g>
  </g>,
  // 성배의 손잡이
  "atrium-omnium/4": <g>
    <path fill="#ffc664" d="M7 3L16 4Q28 4 28 13Q28 19 19 21L14 26L6 29L4 22Q12 24 14 18L20 16Q26 9 15 9L6 12Z"/>
    <path fill="none" d="M10 5Q25 3 26 12M21 18L17 19L11 25L6 25" stroke="#fff19d" strokeWidth="2.4"/>
    <path fill="#c56e44" d="M5 2H11L14 7L11 13H5L3 8Z"/>
    <circle fill="#5e50d3" cx="8" cy="8" r="3.7" stroke="#fff19d" strokeWidth="1.25"/>
    <g transform="translate(8 8) scale(0.6)"><path fill="#fffce4" d="M0-5 1.4-1.4 5 0 1.4 1.4 0 5-1.4 1.4-5 0-1.4-1.4Z" stroke="none" strokeWidth="1"/></g>
    <circle fill="#ed527e" cx="9" cy="25" r="2.4" stroke="#22233f" strokeWidth="1.2"/>
    <g transform="translate(26 17) scale(0.8)"><path fill="#fff19d" d="M0-5 1.4-1.4 5 0 1.4 1.4 0 5-1.4 1.4-5 0-1.4-1.4Z" stroke="none" strokeWidth="1"/></g>
  </g>,
  // 영원의 분수
  "atrium-omnium/5": <g>
    <g><path fill="none" d="M16 15Q11 2 6 10M16 10Q12 1 9 5M13 17Q2 10 3 21" stroke="#5cded8" strokeWidth="2"/><circle fill="#9cffe7" cx="6" cy="12" r="1.6" stroke="none"/><circle fill="#9cffe7" cx="3" cy="23" r="1.6" stroke="none"/><g transform="translate(32 0) scale(-1 1)"><path fill="none" d="M16 15Q11 2 6 10M16 10Q12 1 9 5M13 17Q2 10 3 21" stroke="#5cded8" strokeWidth="2"/><circle fill="#9cffe7" cx="6" cy="12" r="1.6" stroke="none"/><circle fill="#9cffe7" cx="3" cy="23" r="1.6" stroke="none"/></g></g>
    <path fill="#8383bc" d="M8 14H24Q23 18 18 19V23H28Q24 28 18 28V30H14V28Q8 28 4 23H14V19Q9 18 8 14Z"/>
    <path fill="none" d="M9 15H23M6 24H26" stroke="#fff19d" strokeWidth="2.4"/>
    <path fill="none" d="M16 7V14M13 18V21M19 18V21" stroke="#fffce4" strokeWidth="1.6"/>
    <g transform="translate(16 6) scale(0.96)"><path fill="#fffce4" d="M0-5 1.4-1.4 5 0 1.4 1.4 0 5-1.4 1.4-5 0-1.4-1.4Z" stroke="none" strokeWidth="1"/></g>
  </g>,
  // 갈라진 적색거성
  "end-1/4": <g>
    <path fill="#de3553" d="M12 3L10 13L16 15L7 26Q0 19 5 10ZM17 3Q30 5 29 18Q27 31 11 29L20 17L16 14L21 10Z"/>
    <path fill="#ff824b" d="M9 7L8 15L12 16L7 21L5 14ZM19 5L24 9L21 14L25 13L26 21L20 26L23 17L19 14L23 10Z" stroke="none"/>
    <path fill="none" d="M13 2L12 11L17 15L11 23M18 29L24 25" stroke="#fff19d" strokeWidth="1.7"/>
    <g transform="translate(16 15) scale(1)"><path fill="#fffce4" d="M0-5 1.4-1.4 5 0 1.4 1.4 0 5-1.4 1.4-5 0-1.4-1.4Z" stroke="none" strokeWidth="1"/></g>
    <circle fill="#ed527e" cx="28" cy="5" r="1.7" stroke="none"/>
    <circle fill="#ffc664" cx="4" cy="26" r="1.6" stroke="none"/>
  </g>,
  // 최후의 섬광
  "end-1/5": <g>
    <g><path fill="#c22656" d="M16 1L20 11L27 4L23 14L31 16L21 19L25 27L19 22L16 31Z"/><g transform="translate(32 0) scale(-1 1)"><path fill="#c22656" d="M16 1L20 11L27 4L23 14L31 16L21 19L25 27L19 22L16 31Z"/></g></g>
    <g transform="translate(16 16) scale(2.9)"><path fill="#ff904b" d="M0-5 1.4-1.4 5 0 1.4 1.4 0 5-1.4 1.4-5 0-1.4-1.4Z" stroke="none" strokeWidth="1"/></g>
    <g transform="rotate(40 16 16)"><g transform="translate(16 16) scale(1.9600000000000002)"><path fill="#fff19d" d="M0-5 1.4-1.4 5 0 1.4 1.4 0 5-1.4 1.4-5 0-1.4-1.4Z" stroke="none" strokeWidth="1"/></g></g>
    <g transform="translate(16 16) scale(1.8)"><path fill="#fffce4" d="M0-5 1.4-1.4 5 0 1.4 1.4 0 5-1.4 1.4-5 0-1.4-1.4Z" stroke="none" strokeWidth="1"/></g>
    <circle fill="#fffce4" cx="16" cy="16" r="4" stroke="none"/>
    <circle fill="#fff19d" cx="5" cy="6" r="1.6" stroke="none"/>
    <circle fill="#ffc664" cx="27" cy="25" r="1.3" stroke="none"/>
  </g>,
  // 사건의 고리
  "end-2/4": <g>
    <circle fill="#270f31" cx="16" cy="16" r="11" stroke="#e13b6a" strokeWidth="2.5"/>
    <circle fill="#22233f" cx="16" cy="16" r="8.6" stroke="#ffc664" strokeWidth="1.2"/>
    <g transform="rotate(-23 16 16)"><path fill="none" d="M5 13Q0 14 2 17Q16 24 30 17Q32 14 27 13" stroke="#22233f" strokeWidth="4.3"/><path fill="none" d="M5 13Q0 14 2 17Q16 24 30 17Q32 14 27 13" stroke="#ed527e" strokeWidth="2.45"/><path fill="none" d="M4 15Q10 18 28 16" stroke="#fff19d" strokeWidth="2"/></g>
    <g transform="translate(7 10) scale(0.8400000000000001)"><path fill="#fffce4" d="M0-5 1.4-1.4 5 0 1.4 1.4 0 5-1.4 1.4-5 0-1.4-1.4Z" stroke="none" strokeWidth="1"/></g>
  </g>,
  // 멎어 버린 혜성
  "end-2/5": <g>
    <path fill="#a63660" d="M3 23L3 17L13 3L13 10L28 3L20 16L29 14L16 26L9 29Z"/>
    <path fill="#fc8a4e" d="M4 21L10 11L11 15L23 7L16 19L24 17L15 24Z" stroke="none"/>
    <path fill="#62234e" d="M3 19L9 15L15 17L17 23L11 29L4 27Z" stroke="#fff19d" strokeWidth="1.6"/>
    <path fill="none" d="M5 21L10 18L9 22L14 23" stroke="#ffc664" strokeWidth="2"/>
    <path fill="none" d="M24 24V29M29 24V29" stroke="#f6efe5" strokeWidth="2.25"/>
    <g transform="translate(23 6) scale(0.6)"><path fill="#fffce4" d="M0-5 1.4-1.4 5 0 1.4 1.4 0 5-1.4 1.4-5 0-1.4-1.4Z" stroke="none" strokeWidth="1"/></g>
  </g>,
  // 빈 별자리
  "end-3/4": <g>
    <g transform="translate(16 16) scale(0.94) translate(-16 -16)"><path fill="#26263f" d="M4 9L16 3L27 8L29 18L21 27L10 29L3 21Z" stroke="#656398" strokeWidth="1.35"/><path fill="none" d="M6 10L16 5L25 10M27 17L20 26L10 27L5 21" stroke="#b8cbff" strokeWidth="1.15"/><circle fill="#87caff" cx="6" cy="10" r="1.8" stroke="none"/><circle fill="#87caff" cx="25" cy="10" r="1.8" stroke="none"/><circle fill="#87caff" cx="27" cy="17" r="1.8" stroke="none"/><circle fill="#87caff" cx="20" cy="26" r="1.8" stroke="none"/><circle fill="#87caff" cx="10" cy="27" r="1.8" stroke="none"/><circle fill="#87caff" cx="5" cy="21" r="1.8" stroke="none"/><g transform="translate(16 5) scale(0.96)"><path fill="#fffce4" d="M0-5 1.4-1.4 5 0 1.4 1.4 0 5-1.4 1.4-5 0-1.4-1.4Z" stroke="none" strokeWidth="1"/></g><circle fill="#0c0f22" cx="16" cy="16" r="6.2" stroke="#22233f" strokeWidth="1.2"/></g>
  </g>,
  // 무명의 가면
  "end-3/5": <g>
    <path fill="#dcdde1" d="M3 5L16 8L29 5L26 20L16 30L6 20Z"/>
    <path fill="#9088bb" d="M16 8L27 7L24 20L16 28L19 19L15 16Z" stroke="none"/>
    <g><path fill="#251f37" d="M6 12L14 15L11 18L8 17Z" stroke="none"/><path fill="none" d="M6 9L10 10" stroke="#ffc664" strokeWidth="1.7"/><g transform="translate(32 0) scale(-1 1)"><path fill="#251f37" d="M6 12L14 15L11 18L8 17Z" stroke="none"/><path fill="none" d="M6 9L10 10" stroke="#ffc664" strokeWidth="1.7"/></g></g>
    <path fill="none" d="M5 7L7 17L14 25" stroke="#fffce4" strokeWidth="1.5"/>
    <path fill="#40397c" d="M16 3L19 8L16 14L13 8Z" stroke="#ffc664" strokeWidth="1.3"/>
    <g transform="translate(16 8) scale(0.4)"><path fill="#fffce4" d="M0-5 1.4-1.4 5 0 1.4 1.4 0 5-1.4 1.4-5 0-1.4-1.4Z" stroke="none" strokeWidth="1"/></g>
  </g>,
  // 영점의 시곗바늘
  "end-4/4": <g>
    <circle fill="#221a36" cx="15" cy="16" r="11.8" stroke="#c35777" strokeWidth="1.7"/>
    <path fill="none" d="M15 5V8M4 16H7M23 16H26M15 24V27" stroke="#ffc664" strokeWidth="1.8"/>
    <path fill="none" d="M6 12Q9 5 16 7M22 10Q30 21 16 26" stroke="#74588e" strokeWidth="1.3"/>
    <path fill="#fae4ac" d="M6 27L12 17L26 2L24 11L15 20Z"/>
    <path fill="#ed527e" d="M14 15L3 10L13 19Z"/>
    <circle fill="#f1477a" cx="14" cy="17" r="3.7" stroke="#fff19d" strokeWidth="1.4"/>
    <g transform="translate(24 6) scale(0.74)"><path fill="#fffce4" d="M0-5 1.4-1.4 5 0 1.4 1.4 0 5-1.4 1.4-5 0-1.4-1.4Z" stroke="none" strokeWidth="1"/></g>
  </g>,
  // 시간의 매듭
  "end-4/5": <g>
    <g transform="translate(16 16) scale(0.84) translate(-16 -16)"><g transform="rotate(-30 16 16)"><path fill="none" d="M16 16C-2-9-3 43 16 16S35 43 16 16Z" stroke="#22233f" strokeWidth="7.1"/><path fill="none" d="M16 16C-2-9-3 43 16 16S35 43 16 16Z" stroke="#a47bee" strokeWidth="4.5"/><path fill="none" d="M4 18Q4 25 12 21L20 11Q28 5 28 16" stroke="#ffc664" strokeWidth="2.7"/><path fill="none" d="M5 13Q8 7 12 12M21 21L25 22" stroke="#fffce4" strokeWidth="1.8"/></g><g transform="translate(16 16) scale(0.9)"><path fill="#fffce4" d="M0-5 1.4-1.4 5 0 1.4 1.4 0 5-1.4 1.4-5 0-1.4-1.4Z" stroke="none" strokeWidth="1"/></g><g transform="translate(6 5) scale(0.6)"><path fill="#ffc664" d="M0-5 1.4-1.4 5 0 1.4 1.4 0 5-1.4 1.4-5 0-1.4-1.4Z" stroke="none" strokeWidth="1"/></g><circle fill="#5cded8" cx="26" cy="25" r="1.5" stroke="none"/></g>
  </g>,
  // 새벽의 성냥
  "end-5/4": <g>
    <path fill="#fbba7c" d="M3 26L17 11L21 16L7 30Z"/>
    <path fill="none" d="M6 26L14 17" stroke="#fff19d" strokeWidth="1.9"/>
    <path fill="#ff7b61" d="M16 18Q5 9 20 2L20 7L26 3Q25 10 29 12Q26 22 16 18Z"/>
    <path fill="#ffc664" d="M17 17Q13 10 18 6L18 13L24 9Q28 16 21 18Z" stroke="none"/>
    <path fill="#fffce4" d="M18 16L23 13L22 18Z" stroke="none"/>
    <circle fill="#ba4870" cx="17" cy="16" r="3.8"/>
    <g transform="translate(8 8) scale(0.8)"><path fill="#fff19d" d="M0-5 1.4-1.4 5 0 1.4 1.4 0 5-1.4 1.4-5 0-1.4-1.4Z" stroke="none" strokeWidth="1"/></g>
    <circle fill="#ffc664" cx="25" cy="23" r="1.7" stroke="none"/>
  </g>,
  // 첫 빛의 왕관
  "end-5/5": <g>
    <g><path fill="#f7e9b9" d="M16 6L20 15L25 7L24 17L30 13L26 26L16 29Z"/><path fill="#7cb9ef" d="M20 24L24 19L23 25Z" stroke="#cd673e" strokeWidth="1"/><path fill="none" d="M17 28L26 25M21 18L23 16" stroke="#ffc664" strokeWidth="1.7"/><circle fill="#ffc664" cx="25" cy="6" r="2.1" stroke="none"/><g transform="translate(32 0) scale(-1 1)"><path fill="#f7e9b9" d="M16 6L20 15L25 7L24 17L30 13L26 26L16 29Z"/><path fill="#7cb9ef" d="M20 24L24 19L23 25Z" stroke="#cd673e" strokeWidth="1"/><path fill="none" d="M17 28L26 25M21 18L23 16" stroke="#ffc664" strokeWidth="1.7"/><circle fill="#ffc664" cx="25" cy="6" r="2.1" stroke="none"/></g></g>
    <path fill="#fcba50" d="M16 7L22 20L16 29L10 20Z"/>
    <path fill="#f6efe5" d="M16 9L18 20L16 27L14 20Z" stroke="none"/>
    <g transform="translate(16 6) scale(1)"><path fill="#fffce4" d="M0-5 1.4-1.4 5 0 1.4 1.4 0 5-1.4 1.4-5 0-1.4-1.4Z" stroke="#cd673e" strokeWidth="1.05"/></g>
    <g transform="translate(7 19) scale(0.6)"><path fill="#fffce4" d="M0-5 1.4-1.4 5 0 1.4 1.4 0 5-1.4 1.4-5 0-1.4-1.4Z" stroke="none" strokeWidth="1"/></g>
  </g>,
  // 창세의 꽃받침
  "end-6/4": <g>
    <g><path fill="#53b5a5" d="M16 30L12 24Q2 23 2 11L10 16L8 7L16 18Z"/><path fill="#ffeab3" d="M16 24Q5 19 5 6Q15 8 16 16Z"/><path fill="#a2ffe7" d="M12 23L5 17L6 21Z" stroke="none"/><path fill="none" d="M8 10L11 15" stroke="#ffc664" strokeWidth="1.25"/><g transform="translate(32 0) scale(-1 1)"><path fill="#53b5a5" d="M16 30L12 24Q2 23 2 11L10 16L8 7L16 18Z"/><path fill="#ffeab3" d="M16 24Q5 19 5 6Q15 8 16 16Z"/><path fill="#a2ffe7" d="M12 23L5 17L6 21Z" stroke="none"/><path fill="none" d="M8 10L11 15" stroke="#ffc664" strokeWidth="1.25"/></g></g>
    <path fill="#fffce4" d="M10 17L16 2L22 17L16 26Z"/>
    <path fill="#8dcefe" d="M13 16L16 10L19 16L16 21Z" stroke="#5197ce" strokeWidth="1.2"/>
    <g transform="translate(16 8) scale(0.72)"><path fill="#fff19d" d="M0-5 1.4-1.4 5 0 1.4 1.4 0 5-1.4 1.4-5 0-1.4-1.4Z" stroke="none" strokeWidth="1"/></g>
    <g transform="translate(26 5) scale(0.62)"><path fill="#fffce4" d="M0-5 1.4-1.4 5 0 1.4 1.4 0 5-1.4 1.4-5 0-1.4-1.4Z" stroke="none" strokeWidth="1"/></g>
  </g>,
  // 하늘을 품은 열매
  "end-6/5": <g>
    <path fill="#61a4e9" d="M16 9Q25 5 28 15Q31 24 20 29H12Q2 24 4 14Q7 6 16 9Z"/>
    <path fill="#9ce5fc" d="M5 15Q8 7 16 11Q27 6 27 20L18 22L8 25Z" stroke="none"/>
    <path fill="#fffce4" d="M4 20Q5 15 10 17Q14 11 18 18Q22 17 23 21L10 22L7 24Z" stroke="none"/>
    <path fill="#4884c9" d="M13 24Q16 19 20 23L27 19L24 24L19 27Z" stroke="none"/>
    <path fill="#9cffe7" d="M15 8Q18 1 27 2Q26 9 15 8Z"/>
    <path fill="none" d="M16 11L12 4" stroke="#945051" strokeWidth="2.7"/>
    <g transform="translate(21 14) scale(0.9)"><path fill="#fff19d" d="M0-5 1.4-1.4 5 0 1.4 1.4 0 5-1.4 1.4-5 0-1.4-1.4Z" stroke="none" strokeWidth="1"/></g>
    <circle fill="#fffce4" cx="10" cy="12" r="1.55" stroke="none"/>
  </g>,
  // 푸른 전파탑
  "end-7/4": <g>
    <g><path fill="none" d="M8 29L16 9M13 15L21 24L11 24L17 20" stroke="#22233f" strokeWidth="4.8"/><path fill="none" d="M8 29L16 9M13 15L21 24L11 24L17 20" stroke="#6394ed" strokeWidth="2"/><path fill="none" d="M9 4Q4 9 9 14M5 2Q-1 9 5 16" stroke="#5cded8" strokeWidth="1.65"/><g transform="translate(32 0) scale(-1 1)"><path fill="none" d="M8 29L16 9M13 15L21 24L11 24L17 20" stroke="#22233f" strokeWidth="4.8"/><path fill="none" d="M8 29L16 9M13 15L21 24L11 24L17 20" stroke="#6394ed" strokeWidth="2"/><path fill="none" d="M9 4Q4 9 9 14M5 2Q-1 9 5 16" stroke="#5cded8" strokeWidth="1.65"/></g></g>
    <circle fill="#ed527e" cx="16" cy="9" r="4.5"/>
    <circle fill="#fffce4" cx="15" cy="8" r="1.7" stroke="none"/>
    <path fill="#bdddf3" d="M6 27H26V30H6Z"/>
    <path fill="none" d="M16 14L14 19" stroke="#fffce4" strokeWidth="1.45"/>
  </g>,
  // 지구에서 온 엽서
  "end-7/5": <g>
    <g transform="translate(16 16) scale(0.92) translate(-16 -16)"><g transform="rotate(12 16 16)"><path fill="#ffc664" d="M3 7H29V28H3Z"/><path fill="#fff0c7" d="M2 4H29V25H2Z"/><path fill="#325f9f" d="M4 7H16V22H4Z" stroke="#40397c" strokeWidth="1.1"/><circle fill="#62b9ed" cx="10" cy="16" r="5.2" stroke="#fffce4" strokeWidth="1.1"/><path fill="#9cffe7" d="M6 14L10 11L11 13L9 15L12 16L11 20L8 17L9 15Z" stroke="none"/><path fill="none" d="M19 15H26M19 18H25M19 21H22" stroke="#a16c52" strokeWidth="1.35"/><path fill="#ed527e" d="M21 6H27V12H21Z" stroke="#cd673e" strokeWidth="1.1"/><g transform="translate(24 9) scale(0.5599999999999999)"><path fill="#fffce4" d="M0-5 1.4-1.4 5 0 1.4 1.4 0 5-1.4 1.4-5 0-1.4-1.4Z" stroke="none" strokeWidth="1"/></g><g transform="translate(7 10) scale(0.52)"><path fill="#fffce4" d="M0-5 1.4-1.4 5 0 1.4 1.4 0 5-1.4 1.4-5 0-1.4-1.4Z" stroke="none" strokeWidth="1"/></g></g></g>
  </g>,
  // 기억을 새긴 나무패
  "end-8/4": <g>
    <path fill="#ce8652" d="M6 13L15 2H18L27 13Z" stroke="#22233f" strokeWidth="2.4"/>
    <path fill="none" d="M6 13L16 3L26 13" stroke="#fff19d" strokeWidth="1.9"/>
    <path fill="#b66e49" d="M3 14L16 8L29 14V28H3Z"/>
    <path fill="#edbd79" d="M3 11L16 6L29 11V25H3Z"/>
    <path fill="none" d="M5 14H10M24 22H27M24 16H26M7 22H5M6 18H9" stroke="#b26c48" strokeWidth="1.5"/>
    <circle fill="#643440" cx="16" cy="10" r="1.6" stroke="#22233f" strokeWidth="0.9"/>
    <path fill="#795444" d="M15 22V19L10 18L13 15L12 15L16 12L20 15L19 15L22 18L17 19L18 22Z" stroke="none"/>
    <path fill="none" d="M5 12L11 10" stroke="#fffce4" strokeWidth="1.7"/>
    <g transform="translate(24 12) scale(0.8)"><path fill="#fff19d" d="M0-5 1.4-1.4 5 0 1.4 1.4 0 5-1.4 1.4-5 0-1.4-1.4Z" stroke="none" strokeWidth="1"/></g>
  </g>,
  // 첫 나무의 심장
  "end-8/5": <g>
    <g><path fill="#71456c" d="M16 9Q9 1 4 8Q-1 13 6 21L16 30Z" stroke="#ffc664" strokeWidth="1.6"/><path fill="#50d5bf" d="M4 14Q4 3 12 8L9 11L13 10L14 17L10 12L8 17Z" stroke="none"/><path fill="#b4fbce" d="M4 12L7 8L11 9L8 11ZM7 16L11 19L13 21L8 19Z" stroke="none"/><path fill="none" d="M9 13L16 20M16 22L8 19M16 26L11 23" stroke="#ffc664" strokeWidth="1.3"/><g transform="translate(32 0) scale(-1 1)"><path fill="#71456c" d="M16 9Q9 1 4 8Q-1 13 6 21L16 30Z" stroke="#ffc664" strokeWidth="1.6"/><path fill="#50d5bf" d="M4 14Q4 3 12 8L9 11L13 10L14 17L10 12L8 17Z" stroke="none"/><path fill="#b4fbce" d="M4 12L7 8L11 9L8 11ZM7 16L11 19L13 21L8 19Z" stroke="none"/><path fill="none" d="M9 13L16 20M16 22L8 19M16 26L11 23" stroke="#ffc664" strokeWidth="1.3"/></g></g>
    <path fill="#f89d65" d="M16 28L13 24L16 17L19 24Z" stroke="#fff19d" strokeWidth="1.2"/>
    <g transform="translate(16 13) scale(1.4)"><path fill="#fffce4" d="M0-5 1.4-1.4 5 0 1.4 1.4 0 5-1.4 1.4-5 0-1.4-1.4Z" stroke="#ffe882" strokeWidth="0.8"/></g>
    <g transform="translate(16 13) scale(0.6799999999999999)"><path fill="#cd673e" d="M0-5 1.4-1.4 5 0 1.4 1.4 0 5-1.4 1.4-5 0-1.4-1.4Z" stroke="none" strokeWidth="1"/></g>
    <circle fill="#ffc664" cx="16" cy="3" r="1.45" stroke="none"/>
  </g>,
};
