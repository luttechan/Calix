import { t } from "./i18n";
import fontkitLicense from "../../tools/calix-interpreter/web/fontkit-LICENSE.txt?raw";
import { isTauri } from "@tauri-apps/api/core";
import { useState } from "react";
import { rpc } from "./bridge";
import project from "../../LICENSE?raw";
import earlier from "../../LICENSES/MIT.txt?raw";
import terms from "../../docs/licensing.md?raw";
import packages from "../../THIRD_PARTY_NOTICES.md?raw";
import creditLicenses from "./ending/creditLicenses.json";
import csat from "../../asset/sound/korean_sat/LICENSE.txt?raw";
import pretendard from "../../asset/style/Pretendard-OFL.txt?raw";
import pretendardJP from "../../asset/style/PretendardJP-OFL.txt?raw";
import notoSans from "../../asset/style/NotoSansCJK-OFL.txt?raw";
import notoSerif from "../../asset/style/growth/NotoSerifKR-OFL.txt?raw";
import allura from "../../asset/style/growth/Allura-OFL.txt?raw";
import galmuri from "../../asset/style/growth/Galmuri-OFL.txt?raw";
import qrcodegen from "../../asset/licenses/qrcodegen-MIT.txt?raw";
import openssl from "../../asset/licenses/OpenSSL-LICENSE.txt?raw";
import sqlcipher from "../../asset/licenses/SQLCipher-LICENSE.txt?raw";
import holidayData from "../../asset/calendar/HOLIDAYS-MIT.txt?raw";
import react from "../node_modules/react/LICENSE?raw";
import tiptap from "../node_modules/@tiptap/react/LICENSE.md?raw";
import dompurify from "../node_modules/dompurify/LICENSE-MPL?raw";
import dompurifyApache from "../node_modules/dompurify/LICENSE?raw";
import lucide from "../node_modules/lucide-react/LICENSE?raw";
import tauriMit from "../node_modules/@tauri-apps/api/LICENSE-MIT?raw";
import tauriApache from "../node_modules/@tauri-apps/api/LICENSE-APACHE-2.0?raw";


import jua from "../../asset/style/growth/Jua-OFL.txt?raw";
import gowun from "../../asset/style/growth/GowunBatang-OFL.txt?raw";

import instrument from "../../asset/style/stories/OFL-InstrumentSerif.txt?raw";
import wantedSans from "../../asset/style/stories/OFL-WantedSans.txt?raw";

import katexLicense from "../node_modules/katex/LICENSE?raw";
import complexLicense from "../node_modules/complex.js/LICENSE?raw";
import matrixLicense from "../node_modules/ml-matrix/LICENSE?raw";
import papaLicense from "../node_modules/papaparse/LICENSE?raw";
declare const __CALIX_PUBLIC_OFL__: { cinzel: string; charis: string };
const { cinzel, charis } = __CALIX_PUBLIC_OFL__;
const fonts = [
  ["Charis", "SIL International (SIL OFL 1.1)", charis],
  ["Instrument Serif", "The Instrument Serif Project Authors (SIL OFL 1.1)", instrument],
  ["Wanted Sans", "The Wanted Sans Project Authors (SIL OFL 1.1)", wantedSans],
  ["Jua", "The Jua Project Authors (SIL OFL 1.1)", jua],
  ["Gowun Batang", "The Gowun Batang Project Authors (SIL OFL 1.1)", gowun],
  ["Cinzel", "Natanael Gama (SIL OFL 1.1)", cinzel],
  ["Calix Sans / Pretendard", "Kil Hyung-jin (SIL OFL 1.1)", pretendard],
  ["Pretendard JP", "Kil Hyung-jin (SIL OFL 1.1)", pretendardJP],
  ["Noto Sans SC / TC", "Adobe (SIL OFL 1.1)", notoSans],
  ["Noto Serif KR", "Google Inc. (SIL OFL 1.1)", notoSerif],
  ["Allura", "The Allura Project Authors (SIL OFL 1.1)", allura],
  ["Galmuri11", "Lee Minseo (SIL OFL 1.1)", galmuri],
];
const components = [
  ["@pdf-lib/fontkit", "Andrew Dillon, Devon Govett / MIT", fontkitLicense],
  ["KaTeX", "Khan Academy / MIT", katexLicense],
  ["Complex.js", "Robert Eisele / MIT", complexLicense],
  ["ml-matrix", "mljs / MIT", matrixLicense],
  ["Papa Parse", "Matthew Holt / MIT", papaLicense],
  ["Lucide", "Lucide Icons and Contributors / ISC / MIT", lucide],
  ["React", "Meta Platforms, Inc. and affiliates / MIT", react],
  ["Tiptap", "Tiptap GmbH / MIT", tiptap],
  ["DOMPurify", "Cure53 / MPL 2.0 / Apache 2.0", dompurify + "\n\n" + dompurifyApache],
  ["Tauri", "Tauri Programme / MIT / Apache 2.0", tauriMit + "\n\n" + tauriApache],
  ["SQLCipher", "Zetetic LLC / BSD-3-Clause", sqlcipher],
  ["OpenSSL", "OpenSSL Project Authors / Apache 2.0", openssl],
  ["QR Code generator", "Project Nayuki / MIT", qrcodegen],
  ["Holidays", "Vacanza Team and contributors / MIT", holidayData],
  ["CSAT Simulator", "© 2023 알파 / MIT", csat],
];

function LicenseList({ entries }: { entries: string[][] }) {
  return <div className="credit-licenses">
    {entries.map(([name, attribution, license]) => <details key={name}>
      <summary><strong>{name}</strong><small>{attribution}</small></summary>
      <pre tabIndex={0}>{license}</pre>
    </details>)}
  </div>;
}

export function CreditNotices() {
  const [showSource, setShowSource] = useState(false);
  const source = `https://github.com/luttechan/Calix/archive/refs/tags/v${__CALIX_VERSION__}.zip`;
  return <section className="credit-thanks credit-notices" aria-labelledby="credit-notices-title">
    <h3 id="credit-notices-title">{t("제작 및 저작권")}</h3>
    <dl>
      <div><dt>{t("그래픽 및 연출")}</dt><dd>Calix Project, Lutein Studio</dd></div>
      <div><dt>{t("과수원, 소꿉집, 별의 항로와 엔딩")}</dt><dd>{t("Calix 제작 및 제공 자료 기반")}</dd></div>
      <div><dt>{t("졸업 엔딩 음악")}</dt><dd>“Until Tomorrow”</dd></div>
      <div><dt>Programming Tools</dt><dd>OpenAI Codex · ChatGPT</dd></div>
      <div><dt>Calix Genesis</dt><dd>Chiptune / Calix Project</dd></div>
      <div><dt>Adagio sostenuto</dt><dd>L. van Beethoven, Op. 27 No. 2<br/>Gio. Cappi 879 (1802)</dd></div>
      <div><dt>Binaural Beats</dt><dd>PureBinaural, RadioOAF</dd></div>
      <div><dt>{t("수능 시험장 방송")}</dt><dd>CSAT Simulator / 알파</dd></div>
      <div><dt>{t("기본 알림음")}</dt><dd>Universfield</dd></div>
      <div><dt>{t("부팅음")}</dt><dd>Clear Mobile Notification (Universfield)</dd></div>
    </dl>
    <LicenseList entries={[
      ["Calix Aurora", "© 2026 Lutté Laurent / AGPL-3.0-only", project],
      [t("사용권 적용 범위"), "Lutein Studio", terms],
      [t("이전 배포분의 고지"), "© 2026 Lutté Laurent / MIT", earlier],
      [t("외부 구성 요소"), "Third-party notices", packages],
    ]} />
    <div className="credit-source">
      <a href={source} target="_blank" rel="noreferrer" onClick={(event) => {
        if (!isTauri()) return;
        event.preventDefault();
        void rpc<boolean>("app.open", { page: "sourceCode" })
          .then((opened) => setShowSource(!opened))
          .catch(() => setShowSource(true));
      }}>{t("이 버전의 소스 코드")} <span>v{__CALIX_VERSION__} ↗</span></a>
      {showSource && <code role="status">{source}</code>}
    </div>
    <h3>{t("사용 서체")}</h3>
    <LicenseList entries={fonts} />
    <h3>{t("오픈 소스 및 데이터")}</h3>
    <LicenseList entries={[
      ...components,
      ["Licenses & Notices",t("외부 구성 요소"),Object.entries(creditLicenses).map(([license,items])=>
        [license, ...Object.entries(items).map(([name,versions])=>
          "    "+name+(versions.length?"   "+versions.join(", "):""))].join("\n")
      ).join("\n\n")],
    ]} />
  </section>;
}
