<h1 align="center">Calix Aurora</h1>

<p align="center">부산외국어대학교 Canvas 일정 관리와 스터디 플래너</p>

<p align="center"><a href="https://github.com/luttechan/Calix/releases/tag/v1.10.1"><strong>Windows 다운로드</strong></a>　<a href="https://luttechan.github.io/calix/guide/">사용 설명서</a>　<a href="https://luttechan.github.io/calix/">공식 사이트</a></p>

<p align="center">Windows 10 / 11 x64　|　1.10.1</p>

<p align="center"><img src="docs/images/aurora-198.webp" alt="Calix Aurora 홈과 스터디 플래너" width="1040"></p>

## 주요 기능

| 영역 | 기능 |
| --- | --- |
| Canvas | 과목별 과제, 영상, 제출 상태, 교수 코멘트, 출결 동기화, 학기별 기록 보관 |
| 일정 | 달력, 마감 보드, 체크리스트, 학기별 시간표, 사용자 카테고리 |
| 학습 | 집중 타이머, 학점 계산, Anki 자동 기록과 복습량 예측 |
| 플래너 | 공부 계획, 메모장, 오늘의 한 줄, 목표, 생활 기록, 학습 통계, 내 서재 |
| [연구실](https://luttechan.github.io/calix/guide/#research) | 논문 폴더, 자주 보는 논문, PDF 검색과 인용, 문헌 비교, 연구 과제와 미팅 |
| [Calix Interpreter](https://luttechan.github.io/calix/guide/#research-interpreter) | Windows 연결 프로그램, PDF 본문 검색, 쪽 이동, 책갈피, 형광펜, 출처 복사 |
| 대학원 Beta | 학부와 과정 전환, 학위 요건, 논문 목차별 집필 현황 |
| 실전 모의고사 | 수능, 어학 시험, 자격시험, 사용자 시간표, 가채점, 응시 기록, 학습 시간 반영 |
| 별빛 과수원 | 과일 키우기, 소꿉집 꾸미기, 아이템 합성, 별빛 강화, 학습 기록 이미지 저장 |
| 보관 | 일기장, 저장 데이터 암호화, 백업과 복원 |
| [CalixCloud](docs/CALIX_CLOUD.md) | Calix Account로 Windows PC 간 기록 동기화 |

학습 기록은 PC에 저장됩니다. 다른 PC와의 동기화는 **설정 → 기기 연동 → Calix Account**에서 시작합니다. 다른 PC에서 복원하려면 첫 동기화 때 표시되는 복구 키가 필요합니다.

AnkiConnect 설치 후 **설정 → 앱 관리 → 외부 연동 → Anki 동기화**와 **Anki 학습 자동 기록**을 켜면 첫 카드부터 시간을 잽니다. 학습 화면을 벗어나거나 Anki를 닫으면 타이머가 멈춥니다. 학습 기록에서 파란색 **Anki** 배지와 덱 이름을 확인할 수 있습니다.

Anki 덱의 오늘 분량을 모두 끝내면 덱마다 하루 한 번 달빛 상자 3개를 받습니다. 그날 해당 덱에서 완료한 카드 100장마다 1개가 더해집니다. 집중 시간 30분당 상자 1개도 별도로 지급됩니다.

**소꿉집 → 별빛 강화**에서 지역별 재료로 아이템을 최대 10성까지 강화할 수 있습니다. 재료는 학습을 시작한 지역에서 한 번의 학습당 30분마다 추첨해 종료 시 지급합니다.

**학기 기록**　홈에서 현재 학기를 눌러 다음 학기를 선택하고 **저장하고 전환**을 누르세요. 과목, 과제, 영상과 출결, 학습 내역은 이 PC에 남습니다. **과목별 현황 → 학기 기록**에서 지난 학기를 열 수 있습니다. 다른 PC로 옮길 때는 로컬 백업을 사용하세요.

**연구실**　학부와 대학원 모두 사용합니다. **논문 폴더**에서 자료가 있는 폴더를 등록하면 하위 폴더의 문서도 서재에 표시됩니다. 같은 파일이 여러 곳에 있으면 한 항목에서 원본 위치를 확인할 수 있습니다. 논문 파일은 따로 백업하세요.

[변경 이력](https://github.com/luttechan/Calix/releases)

[Full Pack](https://github.com/luttechan/Calix/releases/download/v1.10.1/Calix-1.10.1-Setup-x64.exe)에는 별빛 과수원이 포함됩니다. [Light Pack](https://github.com/luttechan/Calix/releases/download/v1.10.1/Calix-1.10.1-Lite-Setup-x64.exe)은 앱에서 과수원을 별도로 설치할 수 있습니다.

<details>
<summary>소스 실행</summary>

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

Pretendard 기반 Calix Sans. © 2021 Kil Hyung-jin. [SIL OFL 1.1](asset/style/Pretendard-OFL.txt)

Noto Sans SC / TC. © 2014–2021 Adobe. [SIL OFL 1.1](asset/style/NotoSansCJK-OFL.txt)

Cinzel. © 2020 The Cinzel Project Authors. [SIL OFL 1.1](desktop/public/fonts/cinzel/OFL.txt)
