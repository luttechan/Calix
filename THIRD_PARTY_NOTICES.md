# Calix Aurora 2.0.0 Beta 5 외부 구성 요소

## Calix Memoria

- Calix Memoria is an independent application from Lutein Studio. It is not a release of the Anki project. The Calix Memoria icon is original.
- [Anki 26.11](https://apps.ankiweb.net/) / Copyright Anki Software, LLC and contributors. The unmodified Python/Rust engine is distributed under AGPL-3.0-or-later, with additional attributions in the [upstream license](https://github.com/ankitects/anki/blob/3bd448040c3dd432134fa2e0284dd9a703b0b726/LICENSE) and [contributors](https://github.com/ankitects/anki/blob/3bd448040c3dd432134fa2e0284dd9a703b0b726/CONTRIBUTORS). The new profile defaults in `tools/calix-memoria/engine/profiles.py` adapt Anki's `qt/aqt/profiles.py`.
- [Exact upstream source](https://github.com/ankitects/anki/archive/3bd448040c3dd432134fa2e0284dd9a703b0b726.zip) / [Python distribution](https://pypi.org/project/anki/26.11/) / [Memoria build instructions](tools/calix-memoria/README.md). The installed `_internal/memoria/` directory contains LICENSE.txt, Anki-LICENSE.txt, Anki-CONTRIBUTORS.txt and NOTICES.txt, including notices for Python and the pinned Python dependencies.
- Memoria adapts the WebView and reviewer styles, the image occlusion viewer and the credits list from [Anki Desktop 26.11](https://github.com/ankitects/anki/tree/3bd448040c3dd432134fa2e0284dd9a703b0b726), under the same upstream license. The optional Memoria Link add-on is distributed with Python source in its archive. KaTeX is used to render MathML. Its MIT notice is included in NOTICES.txt.
- AnkiWeb is accessed by the user's own official Anki desktop installation. AnkiConnect, when available, is an optional local integration. Neither Anki Desktop nor AnkiConnect is bundled.


각 구성 요소의 저작권은 원저작자에게 있습니다. 라이선스 원문과 저작권 표시는 앱 크레딧, Interpreter의 사용권 화면 및 아래 경로에서 확인할 수 있습니다. 이전 Calix 코드의 고지는 [LICENSES/MIT.txt](LICENSES/MIT.txt)에 별도로 보관합니다.

## Windows 앱과 편집기

| 구성 요소 | 사용권 및 고지 |
| --- | --- |
| [Tauri](https://github.com/tauri-apps/tauri) 2.12.7, API 2.12.4, plugin-shell 2.6.0 | Tauri Programme. MIT 또는 Apache-2.0. 크레딧 및 `_internal/licenses/Tauri-Installer/` |
| [discord-rich-presence](https://crates.io/crates/discord-rich-presence/1.2.0) 1.2.0, uuid 0.8.2, getrandom 0.2.17 | MIT. 원문은 이 문서 하단에 수록 |
| [React 및 React DOM](https://github.com/facebook/react) 19.3.1 | Meta Platforms, Inc. and affiliates. MIT |
| [Lucide](https://github.com/lucide-icons/lucide) 1.64.0 | Lucide 및 Feather 기여자. ISC, MIT |
| [Tiptap](https://github.com/ueberdosis/tiptap) 3.32.1 | Tiptap GmbH. MIT. Interpreter의 writer-LICENSE.txt 포함 |
| [DOMPurify](https://github.com/cure53/DOMPurify) 3.4.17 | Cure53. MPL-2.0 또는 Apache-2.0 |
| [PDF.js](https://github.com/mozilla/pdf.js) 6.5.438 | Mozilla 및 기여자. Apache-2.0. CMaps, 표준 글꼴, ICC, WASM 고지는 Interpreter에 별도 수록 |
| [pdf-lib](https://github.com/Hopding/pdf-lib) 1.17.1, [@pdf-lib/fontkit](https://github.com/Hopding/fontkit) 1.1.1, [fflate](https://github.com/101arrowz/fflate) 0.8.2 | MIT. 원문은 Interpreter의 라이선스 목록 |
| [Tesseract.js](https://github.com/naptha/tesseract.js) 6.0.1, core 6.0.0, [학습 데이터](https://github.com/tesseract-ocr/tessdata_fast) | Apache-2.0. 언어 패키지 eng, kor, jpn, jpn_vert 1.0.0의 패키지 고지는 MIT |
| KaTeX 0.19.1, Complex.js 2.4.3, ml-matrix 6.15.1, Papa Parse 5.7.2 | MIT. [Scholar 출처](docs/scholar/notices/README.md) 및 [패키지별 고지](desktop/public/licenses/Scholar.txt) |

패키지별 버전과 출처는 [화면](desktop/pnpm-lock.yaml), [앱](desktop/src-tauri/Cargo.lock), [설치기](tools/aurora-installer/Cargo.lock), [Interpreter](tools/calix-interpreter/Cargo.lock), [편집 및 OCR 라이브러리](tools/calix-interpreter/packages.json)에 고정합니다. [크레딧 원문 참조](desktop/src/CreditNotices.tsx).

## 로컬 엔진과 데이터

- [Python](https://www.python.org/) 3.14, [PySide6 및 Shiboken](https://pypi.org/project/PySide6/) 6.12.0. Python Software Foundation 및 Qt Project 기여자. Qt 모듈별 고지와 사용권은 설치 폴더의 `_internal/licenses/PySide6*` 및 `shiboken6`에 있습니다.
- [Requests](https://pypi.org/project/requests/) 2.34.2, [urllib3](https://pypi.org/project/urllib3/) 2.8.0, [keyring](https://pypi.org/project/keyring/) 25.7.0, [cryptography](https://pypi.org/project/cryptography/) 50.0.2, [tzdata](https://pypi.org/project/tzdata/) 2026.5, [olefile](https://pypi.org/project/olefile/) 0.47. [빌드 목록](requirements-build.txt)과 [실행 의존성](requirements.txt)을 참조하세요.
- [SQLCipher](asset/licenses/SQLCipher-LICENSE.txt), sqlcipher3 0.6.5, [OpenSSL](asset/licenses/OpenSSL-LICENSE.txt), [Project Nayuki QR Code generator](asset/licenses/qrcodegen-MIT.txt) 1.8.0. 원문은 `asset/licenses/`와 `_internal/licenses/`에 있습니다.
- [공휴일 데이터](asset/calendar/HOLIDAYS-MIT.txt)는 Vacanza 및 기여자의 Holidays 기반입니다. 선택 기능인 날씨와 지명 검색은 [Open-Meteo](https://open-meteo.com/) 및 [GeoNames](https://www.geonames.org/)를 이용합니다.
- 홈 날씨의 국내 행정구역 검색과 위치 판별에는 [admdongkor ver20261001](https://github.com/vuski/admdongkor/tree/078ef4ac13b8bfeb215d2eabace49f4fdea71d5e/ver20261001)을 사용합니다. Calix에서 행정동 경계를 시군구별로 병합하고 좌표를 소수점 다섯 자리로 변환해 검색용 지명과 경계 자료를 만들었습니다. [공공누리 제1유형](https://www.kogl.or.kr/info/licenseType1.do) / [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)
  - 본 데이터는 통계청 통계지리정보서비스(SGIS, https://sgis.kostat.go.kr)에서 공공누리 제1유형으로 개방한 행정동 경계를 가공한 것이며(가공: vuski/admdongkor, https://github.com/vuski/admdongkor), CC BY 4.0으로 배포됩니다.

## 서체 및 소리

- Pretendard, Pretendard JP, Noto Sans CJK, Noto Serif KR, Allura, Galmuri11, Jua, Gowun Batang, Instrument Serif, Wanted Sans, Cinzel, Charis. 각 서체의 SIL OFL 고지는 앱 크레딧과 [서체 폴더](asset/style/), [공개 고지](desktop/public/licenses/)에 있습니다.
- [CSAT Simulator](asset/sound/korean_sat/LICENSE.txt) © 2023 알파. MIT. 기본 알림음과 부팅음은 Universfield, 바이노럴 비트는 PureBinaural 및 RadioOAF의 자료입니다. 개별 음원에 적용되는 이용 조건을 따릅니다.

## 졸업식 엔딩

- 졸업식 주제곡은 제작자가 제공한 “Until Tomorrow”입니다.
- [Lutein Studio](https://lutein-studio.org/) 심벌, [Calix Aurora, Calix Companion 및 Calix Vesper](https://lutein-studio.org/brand/) 로고는 Lutein Studio의 브랜드 자료입니다. 스튜디오 서명에 쓰인 Wanted Sans의 사용권은 위 서체 항목에 수록했습니다.
- [OpenAI](https://openai.com/brand/)의 Codex 및 ChatGPT 로고는 제작에 사용한 프로그래밍 도구를 식별합니다. 제품 표장은 각 권리자에게 귀속됩니다.
- [구성 요소별 사용권 목록](desktop/src/ending/creditLicenses.json)은 졸업식 및 앱 크레딧에서 확인할 수 있습니다. 개별 저작권 표시와 라이선스 원문은 위의 구성 요소별 고지에 수록했습니다.

## Discord 활동 표시 구성 요소의 저작권과 사용권

### discord-rich-presence 1.2.0

```text
MIT License

Copyright (c) 2025 vionya

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

### uuid 0.8.2

```text
Copyright (c) 2014 The Rust Project Developers
Copyright (c) 2018 Ashley Mannix, Christopher Armstrong, Dylan DPC, Hunar Roop Kahlon

Permission is hereby granted, free of charge, to any
person obtaining a copy of this software and associated
documentation files (the "Software"), to deal in the
Software without restriction, including without
limitation the rights to use, copy, modify, merge,
publish, distribute, sublicense, and/or sell copies of
the Software, and to permit persons to whom the Software
is furnished to do so, subject to the following
conditions:

The above copyright notice and this permission notice
shall be included in all copies or substantial portions
of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF
ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED
TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A
PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT
SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY
CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION
OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR
IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER
DEALINGS IN THE SOFTWARE.
```

### getrandom 0.2.17

```text
Copyright (c) 2018-2024 The rust-random Project Developers
Copyright (c) 2014 The Rust Project Developers

Permission is hereby granted, free of charge, to any
person obtaining a copy of this software and associated
documentation files (the "Software"), to deal in the
Software without restriction, including without
limitation the rights to use, copy, modify, merge,
publish, distribute, sublicense, and/or sell copies of
the Software, and to permit persons to whom the Software
is furnished to do so, subject to the following
conditions:

The above copyright notice and this permission notice
shall be included in all copies or substantial portions
of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF
ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED
TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A
PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT
SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY
CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION
OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR
IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER
DEALINGS IN THE SOFTWARE.
```
