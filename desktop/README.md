# Calix Aurora 1.10.7

React + TypeScript / Tauri. Python 엔진은 표준 입출력으로 연결합니다.

## 코드 위치

```text
desktop/
  src/                 React 화면과 스타일
  src-tauri/src/       창, 로그인 WebView2, 트레이, 파일 선택
  engine_*.py          데이터 API, 세션, 동기화 연결, 업데이트
  tools/               빌드와 패키지 검사
learning_calendar/     기존 수집 엔진과 저장소
tests/                 Python 회귀 검사
```


## 실행

`main.py`와 `run_source.bat`는 Tauri 개발 모드를 실행합니다.
Rust 및 Windows C++ 빌드 도구가 필요합니다.

React 화면만 편집: `python main.py --preview`.
미리보기에서는 로그인, 파일 선택과 설치 기능을 사용할 수 없습니다.

```text
python -m pip install -r requirements-build.txt brotli==1.2.1
python tools/prepare_assets.py
python desktop/tools/prepare_web_assets.py
python desktop/tools/prepare_companion.py
python desktop/tools/build_engine.py
cd desktop
pnpm install --frozen-lockfile
pnpm tauri dev
```

정식 패키지는 저장소 루트에서 `build_desktop.bat`로 빌드합니다. `desktop/.build/packages/`에 Aurora Full Pack과 Light Pack, 과수원 콘텐츠가 생성됩니다.

Companion 설치기는 [별도 저장소](https://github.com/luttechan/Calix-Companion)에서 빌드합니다. Aurora 개발에 필요한 원본은 `tools/companion-media.json`에 고정된 태그에서 가져옵니다. 로컬 사본이 있으면 저장소 루트에서 `python desktop/tools/prepare_companion.py --source ../Calix-Companion`을 실행합니다. 기존 파일과 내용이 다르면 덮어쓰지 않고 중단합니다.

Pretendard © 2021 Kil Hyung-jin. [SIL OFL 1.1](../asset/style/Pretendard-OFL.txt).

Growth scenes use Noto Serif KR and Allura. [Noto Serif KR OFL](../asset/style/growth/NotoSerifKR-OFL.txt) · [Allura OFL](../asset/style/growth/Allura-OFL.txt).

## 과수원 리소스

배포용 웹 빌드는 `pnpm exec vite build --configLoader runner --mode orchard-slim` 다음에 `python tools/pack_orchard.py`를 실행합니다. `CALIX_FFMPEG`에 libwebp 인코더를 포함한 FFmpeg 실행 파일 경로를 지정하면 큰 배경을 원본 해상도의 WebP로 묶습니다. 지정하지 않으면 원본 PNG를 사용합니다.

Full Pack과 Light Pack에는 동일한 웹 빌드와 `orchard-pack.json`을 사용합니다. Full Pack은 `CALIX_ORCHARD_FULL=1`로 준비한 `calix-orchard.zip`을 포함합니다. 배포 전에 전체 설치기가 기존 업데이트 한도인 220 MiB를 넘지 않는지 확인합니다.

## 연구실

- `desktop/src/Research.tsx`에서 서재, 연구 과제, 노트, 학위 과정, 일정을 엽니다.
- `learning_calendar/research.py`에서 연구 기록을 관리합니다. `learning_calendar/paper_library.py`는 사용자가 선택한 폴더에서 논문을 찾아 같은 파일을 한 항목으로 정리합니다.
- `desktop/engine_papers.py`에서 PDF 미리보기와 본문 검색을 처리합니다.

## Calix Interpreter

연구실의 **PDF 열기**, 미리보기의 **Calix Interpreter**, Windows 시작 메뉴에서 실행합니다. 탐색기에서 PDF, Markdown, EPUB, TXT, DOCX 파일을 우클릭하고 **연결 프로그램 → Calix Interpreter**를 선택해도 됩니다. 설치 시 기본 앱은 바꾸지 않습니다.

**Ctrl+N** 새 문서, **Ctrl+E** 본문 편집, **Ctrl+S** 사본 저장. PDF는 페이지 수정과 현재 쪽의 텍스트 편집을 구분합니다.

- Ctrl+O 열기, Ctrl+F 검색, F3 다음 결과, Ctrl+G 쪽 또는 장 이동, F11 전체 화면
- PDF에서 Ctrl+0 폭 맞춤, Ctrl+9 한 쪽 맞춤, Ctrl+R 회전, Ctrl+P 인쇄 범위와 주석 선택
- Ctrl+D 책갈피, Ctrl+H 형광펜, Ctrl+Z 표시 삭제 취소, Ctrl+Shift+C 출처와 함께 복사
- 구절을 선택한 뒤 **번역**, **수형도**, **단어장**을 엽니다. 오른쪽 위 **더 보기**에서 **문서 도구**, **문자 인식**, **문서 분석**, **단어장과 복습**을 엽니다.
- **학습 시작**은 실행 중인 Aurora 타이머에 연결됩니다. 이미 진행 중인 집중 시간과 포인트는 중복으로 집계하지 않습니다.
- 문서의 원본은 그대로 둡니다. PDF 진도 동기화를 선택하면 Vesper와 문서 식별자, 위치, 수정 시각과 충돌 판정용 버전만 교환합니다.

[열람기 빌드, 데이터 처리와 시험 방법](../tools/calix-interpreter/README.md)

## 설치와 제거

`tools/aurora-installer`의 Tauri 화면을 설치기와 `uninstall.exe`가 함께 사용합니다. Windows 설정의 앱 제거도 이 화면을 엽니다. `calix-remove-core.exe`는 프로그램 파일을 정리하는 내부 실행 파일입니다. 앱을 제거해도 일정, 학습 기록과 개인 설정은 PC에 남습니다.

## 동기화

[Calix Account와 CalixCloud](../docs/CALIX_CLOUD.md)
