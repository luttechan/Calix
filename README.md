<h1 align="center">Calix Aurora</h1>

<p align="center">부산외국어대학교 Canvas 일정 관리와 스터디 플래너</p>

<p align="center"><a href="https://github.com/luttechan/Calix/releases/tag/v1.9.8"><strong>Windows 다운로드</strong></a>　<a href="https://luttechan.github.io/calix/guide/">사용 설명서</a>　<a href="https://luttechan.github.io/calix/">공식 사이트</a></p>

<p align="center">Windows 10 / 11 x64　|　1.9.8</p>

<p align="center"><img src="docs/images/aurora-198.webp" alt="Calix Aurora 1.9.8 홈과 스터디 플래너" width="1040"></p>

## 주요 기능

| 영역 | 기능 |
| --- | --- |
| Canvas | 과목별 과제, 영상, 제출 상태, 교수 코멘트, 출결 동기화 |
| 일정 | 달력, 마감 보드, 체크리스트, 학기별 시간표, 사용자 카테고리 |
| 학습 | 집중 타이머, 학점 계산, Anki 복습량 예측 |
| 플래너 | 공부 계획, 목표, 생활 기록, 학습 통계, 내 서재 |
| 실전 모의고사 | 수능, 어학 시험, 자격시험, 사용자 시간표, 가채점, 응시 기록 |
| 별빛 과수원 | 과일 키우기, 소꿉집 꾸미기, 아이템 합성, 학습 기록 이미지 저장 |
| 보관 | 일기장, 저장 데이터 암호화, 백업과 복원 |

[변경 이력](https://github.com/luttechan/Calix/releases)

[Full Pack](https://github.com/luttechan/Calix/releases/download/v1.9.8/Calix-1.9.8-Setup-x64.exe)에는 별빛 과수원이 포함됩니다. [Light Pack](https://github.com/luttechan/Calix/releases/download/v1.9.8/Calix-1.9.8-Lite-Setup-x64.exe)은 앱에서 과수원을 별도로 설치할 수 있습니다.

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
