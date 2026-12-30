<p align="center">
  <img src="https://raw.githubusercontent.com/luttechan/Calix/v1.10.7/docs/images/aurora-1105.webp" width="980" alt="Calix Aurora">
</p>

<h1 align="center">Calix Aurora</h1>

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/code-AGPL--3.0--only-42549e" alt="Code license AGPL-3.0-only"></a>
</p>

**2.0.0 Beta 4**의 자체 코드는 [GNU AGPL 버전 3](LICENSE)을 따릅니다.
[적용 범위와 이전 배포분](docs/licensing.md)　/　[2.0 베타 빌드](tools/aurora-installer/preview/README.md)　/　[해당 버전 소스](https://github.com/luttechan/Calix/archive/refs/tags/v2.0.0-beta.4.zip)　/　[외부 구성 요소](THIRD_PARTY_NOTICES.md)

<p align="center"><strong>부산외대 수강 계획부터 논문 집필까지</strong><br>시간표, 학점, 연구 자료를 관리하는 Windows 스터디 플래너</p>

<p align="center">
  <a href="https://github.com/luttechan/Calix/releases/tag/v1.10.7"><strong>정식판 1.10.7</strong></a>　/
  <a href="https://luttechan.github.io/calix/">공식 사이트</a>　/
  <a href="https://luttechan.github.io/calix/guide/">사용 설명서</a>
</p>

## [2.0.0 Beta 4](https://github.com/luttechan/Calix/releases/tag/v2.0.0-beta.4)

[Full Pack](https://github.com/luttechan/Calix/releases/download/v2.0.0-beta.4/Calix-2.0.0-beta.4-Setup-x64.exe)　/　[Light Pack](https://github.com/luttechan/Calix/releases/download/v2.0.0-beta.4/Calix-2.0.0-beta.4-Lite-Setup-x64.exe)　/　[첫 사용과 기록 이관](docs/AURORA_2_BETA2.md)

설치와 업데이트를 마치면 **Calix Aurora 2.0 Beta**가 열립니다. Beta 1~3의 기록과 설정을 이어서 사용합니다.

[Calix Companion 1.0.3](https://github.com/luttechan/Calix-Companion/releases/tag/v1.0.3)은 별도로 배포합니다. 설치한 경우 **업데이트 확인**에서 Aurora와 Companion의 버전을 함께 확인할 수 있습니다.

- **Interpreter** · Aurora 우측 하단에서 실행하면 바로 닫히던 오류 수정
- **학교 연동** · 로그인 창과 Aurora의 브라우저 저장소 분리
- **Scholar** · 계산기와 기호 미분의 분수·근호·지수 잘림 수정
- **일정** · 주 시작 요일 선택지의 폭과 간격 조정
- **Companion** · 과수원·소꿉집에 원본 동작 시트 적용, 졸업 크레딧의 시작 위치와 사진·로고 전환 조정

> 1.x에서 **이관 시작**을 선택하면 2.0에 복구본 한 벌을 보관합니다. 검증이 끝나면 이관한 원본을 1.x 폴더에서 삭제합니다.

## Windows 10 / 11 x64

| 패키지 | 1.10.7 정식판 | 구성 |
| :--- | :--- | :--- |
| **Full Pack** | [174.16 MiB 다운로드](https://github.com/luttechan/Calix/releases/download/v1.10.7/Calix-1.10.7-Setup-x64.exe) | Aurora와 별빛 과수원 |
| **Light Pack** | [145.46 MiB 다운로드](https://github.com/luttechan/Calix/releases/download/v1.10.7/Calix-1.10.7-Lite-Setup-x64.exe) | Aurora 설치 후 과수원 추가 가능 |
| **[Companion 1.0.2](https://github.com/luttechan/Calix/releases/tag/companion-v1.0.2)** | [40.72 MiB 다운로드](https://github.com/luttechan/Calix/releases/download/companion-v1.0.2/Calix-Companion-1.0.2-Setup-x64.exe) | Aurora 1.10.7용 동료와 이야기 확장팩 |

## 1.10.7

- 이 PC에서 해금한 동료만 설정과 갤러리에 표시
- 동료 해금 상태에 따라 창세의 대사와 삽화 변경
- 해금 상태가 바뀌어도 같은 장에서 이어 보기
- Companion 1.0.0과 1.0.1의 업데이트 안내 개선

**업데이트 순서**　Aurora 1.10.7 → Companion 1.0.2. 같은 Windows 계정에서 기존 설치본 위에 업데이트하세요.

## 기능 소개

- **홈**　오늘 시간표, 할 일, 집중 타이머와 짝꿍 과일
- **체크리스트**　일정과 과제 연동, 플래너에서 진행 상황 확인
- **독서**　표지 파일 등록과 독서 기록
- **Interpreter**　Markdown, TXT, DOCX, EPUB 편집과 PDF 쪽별 수정
- **Companion**　클로네와의 대화, 추억 서랍, 소꿉집과 갤러리

<p align="center"><img src="docs/images/aurora-1105-home.webp" width="940" alt="오늘 일정과 짝꿍 과일이 보이는 Calix 홈"></p>

Aurora는 단독으로 사용할 수 있습니다. 클로네를 표시하려면 같은 Windows 계정에서 Companion을 설치하고 Aurora 설정에서 동료를 선택하세요. 공공장소 모드에서는 캐릭터를 숨깁니다.

<details>
<summary>Companion 빌드</summary>

[Companion 전용 저장소와 빌드 절차](https://github.com/luttechan/Calix-Companion). Aurora의 개발용 미디어는 [고정된 버전](desktop/tools/companion-media.json)으로 복원합니다. [Aurora 빌드 절차](desktop/README.md)

</details>

### iPhone 연동

1. PC의 **설정 → 기기 연동**에서 Calix Account로 로그인한 뒤 **Vesper 동기화**를 선택합니다.
2. iPhone의 **더 보기 → CalixCloud**에서 같은 계정으로 로그인하고 연결 키를 스캔합니다.
3. iPhone에서 수정한 기록은 PC에서 **Vesper 동기화**를 실행하면 반영됩니다.

건강 기록은 별도 동의 시에만 동기화합니다. 비밀 일기, 사진, 문서 원본과 음원은 일반 Vesper 동기화에서 제외됩니다. 캘린더 사진은 [서버 전송함 설정](supabase/migrations/202612210002_photo_transit.sql)이 완료된 환경에서 따로 보냅니다.

## 주요 기능

<table>
  <tr>
    <td width="50%"><a href="https://luttechan.github.io/calix/guide/#pdf-edit"><img src="https://raw.githubusercontent.com/luttechan/Calix/v1.10.7/docs/images/aurora-1102/pdf-edit.png" alt="페이지 순서와 쪽별 수정 결과"></a></td>
    <td width="50%"><a href="https://luttechan.github.io/calix/guide/#nutrition"><img src="https://raw.githubusercontent.com/luttechan/Calix/v1.10.7/docs/images/aurora-1102/diet.png" alt="플래너의 하루 섭취 열량과 영양성분"></a></td>
  </tr>
  <tr>
    <td valign="top"><b>Interpreter 페이지 편집</b><br>축소판을 끌어 순서 변경, 두 쪽의 위치 교환<br>텍스트와 필기 추가, 자르기, 쪽 교체 후 사본 저장</td>
    <td valign="top"><b>플래너 식단</b><br>끼니와 간식별 열량, 하루 영양성분 합계<br>성인 기초대사량 계산기</td>
  </tr>
</table>

<table>
  <tr>
    <td width="50%"><a href="https://github.com/luttechan/Calix/blob/v1.10.7/docs/bufs-academic.md"><img src="https://raw.githubusercontent.com/luttechan/Calix/v1.10.7/docs/images/aurora-1102/plan.png" alt="수강 후보 세 가지와 주간 시간표"></a></td>
    <td width="50%"><a href="https://raw.githubusercontent.com/luttechan/Calix/v1.10.7/docs/images/aurora-1102/library.png"><img src="https://raw.githubusercontent.com/luttechan/Calix/v1.10.7/docs/images/aurora-1102/library.png" alt="집필 원고별 참고문헌과 검토 중인 문헌"></a></td>
  </tr>
  <tr>
    <td valign="top"><b>수강신청 계획표</b><br>A, B, C안 비교와 시간 중복 확인<br>2016~2026학번 <a href="https://github.com/luttechan/Calix/blob/v1.10.7/docs/bufs-academic.md">부산외대 학점사정</a></td>
    <td valign="top"><b>연구실</b><br>논문 한 편부터 폴더 단위까지<br>집필 원고별 문헌 분류, arXiv 검색</td>
  </tr>
</table>

### Calix Scholar

<img align="right" src="https://raw.githubusercontent.com/luttechan/Calix/v1.10.7/docs/images/aurora-1102/scholar.png" width="45%" alt="함수 비교와 그래프 분석">

**연구실 → Calix Scholar**

- 언어학　말뭉치, 통사 수형도, 음성 분석
- 수학　함수 그래프, 미적분, 수치해석
- 통계　회귀분석, 혼합효과 모형, 교차검증
- 물리학과 공학　신호, 단위, 불확도, 제어
- 프로젝트별 입력 자료와 연구 기록

[실습 안내](https://github.com/luttechan/Calix/blob/v1.10.7/docs/scholar/Guide.md)　[계산 검증](https://github.com/luttechan/Calix/blob/v1.10.7/docs/scholar/QA.md)　[1.10.7 소스](https://github.com/luttechan/Calix/tree/v1.10.7)

<br clear="all">

## 일상 학습

| 메뉴 | 기능 |
| :--- | :--- |
| Canvas | 수강 과목, 과제, 영상, 출결, 제출 상태, 교수 의견 |
| 일정 | 달력, 마감 보드, 체크리스트, 학기별 시간표 |
| 학습 | 집중 타이머, Anki 자동 기록, 학점 계산, 실전 모의고사 |
| 플래너 | 일별 공부 계획, 시간대별 집중 기록, 오늘의 한 줄, 메모, 생활 기록, 식단, 월별 통계, 독서 기록 |
| 대학원 Beta | 학위 요건, 논문 집필 현황, 연구 과제, 미팅 |
| [Calix Interpreter](https://luttechan.github.io/calix/guide/#research-interpreter) | 페이지 편집, PDF 검색, 주석, 선택 번역, OCR, 단어장, 인쇄 |
| 별빛 과수원 | 과일 육성, 소꿉집 꾸미기, 합성, 별빛 강화, 학습 기록 공유 |
| [CalixCloud](docs/CALIX_CLOUD.md) | PC 간 동기화와 iPhone용 Vesper 연동 |

<details>
<summary>학습 기록과 보상</summary>

**Anki**　AnkiConnect 설치 후 **설정 → 앱 관리 → 외부 연동**에서 Anki 동기화와 학습 자동 기록을 켭니다. 첫 카드부터 미니 타이머가 작동합니다. 복습 화면을 나가거나 Anki를 닫으면 기록을 마칩니다.

| 조건 | 달빛 상자 |
| --- | ---: |
| 누적 집중 30분 | 1개 |
| Anki 덱의 당일 분량 완료 | 덱당 하루 1회, 3개 |
| 완료한 덱의 당일 학습 카드 100장당 | 1개 추가 |

**소꿉집 → 별빛 강화**　한 세션에서 30분을 채울 때마다 시작 지역의 재료를 추첨합니다. 종료 시 지급한 재료로 최대 10성까지 강화할 수 있습니다.

</details>

<details>
<summary>학기 보관과 기기 변경</summary>

- 홈에서 학기를 선택한 뒤 **저장하고 전환**을 누릅니다. 지난 학기는 **과목별 현황 → 학기 기록**에서 조회합니다.
- **Aurora 1.10.7**에서 PC 대수와 관계없이 같은 계정으로 우측 상단 **CalixCloud → 동기화**를 선택합니다. 학기 기록, 화면 설정, 아이템 보유량을 동기화합니다. 사진, 음원, 문서 원본은 제외합니다.
- 두 PC에서 따로 작성한 기록은 합칩니다. 일정과 메모는 직접 삭제한 경우에만 다른 PC에서도 삭제됩니다. 충돌한 항목에 한해 PC 또는 클라우드 기록을 선택합니다. [동기화 기준과 구버전 전환](docs/CALIX_CLOUD.md)

</details>

<details>
<summary>소스 실행</summary>

[1.10.7 소스](https://github.com/luttechan/Calix/tree/v1.10.7)　[데스크톱 빌드](https://github.com/luttechan/Calix/blob/v1.10.7/desktop/README.md)

Python 3.14.10, Node.js 24, pnpm 11, Rust, Windows C++ 빌드 도구가 필요합니다.

```powershell
pymanager install --update 3.14.10
pymanager exec -V:3.14.10 -m venv --upgrade .venv
.venv\Scripts\python -m pip install --only-binary=:all: -r requirements-build.txt brotli==1.2.1
npm install -g pnpm@11.25.0
.venv\Scripts\python main.py
```

React 미리보기는 `.venv\Scripts\python main.py --preview`로 실행합니다.

</details>

Lutté Laurent, Lutein Studio

Pretendard 기반 Calix Sans. © 2021 Kil Hyung-jin. [SIL OFL 1.1](https://github.com/luttechan/Calix/blob/v1.10.7/asset/style/Pretendard-OFL.txt)

Wanted Sans. [SIL OFL 1.1](https://github.com/luttechan/Calix/blob/v1.10.7/asset/style/OFL-WantedSans.txt)

Noto Sans SC / TC. © 2014–2021 Adobe. [SIL OFL 1.1](https://github.com/luttechan/Calix/blob/v1.10.7/asset/style/NotoSansCJK-OFL.txt)

Cinzel. © 2020 The Cinzel Project Authors. [SIL OFL 1.1](https://github.com/luttechan/Calix/blob/v1.10.7/desktop/public/fonts/cinzel/OFL.txt)

[Scholar 고지문](https://github.com/luttechan/Calix/blob/v1.10.7/docs/scholar/notices/README.md)　[전체 릴리즈](https://github.com/luttechan/Calix/releases)
