# Calix Aurora 1.10.1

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
python desktop/tools/build_engine.py
cd desktop
pnpm install --frozen-lockfile
pnpm tauri dev
```

빌드: `pnpm tauri build`.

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

Windows 탐색기에서 PDF를 우클릭한 후 **연결 프로그램 → Calix Interpreter**를 선택합니다. 연구실에서 **PDF 열기**를 선택하거나 미리보기에서 **Calix Interpreter**로 전환해 같은 쪽부터 읽을 수 있습니다. 시작 메뉴에서도 독립 실행이 가능합니다.

- Ctrl+O 열기, Ctrl+F 검색, F3 다음 결과, Ctrl+G 쪽 이동, Ctrl+R 회전, F11 전체 화면
- Ctrl+D 책갈피, Ctrl+H 선택 영역 형광펜, Ctrl+Shift+C 파일명과 쪽수를 붙여 복사
- 읽던 위치, 책갈피, 형광펜은 이 PC에 저장합니다. 원본 PDF는 변경하지 않습니다.
- Alt+← 이전 위치, Alt+→ 다음 위치, Ctrl+P 원본 인쇄(한 번에 최대 100쪽)
- `tools/calix-interpreter`는 독립 Tauri 2 앱입니다. Rust에서 선택한 파일을 확인하고 WebView2에서 Mozilla PDF.js 6.5.438로 문서를 표시합니다. 인터넷 연결 없이 열람할 수 있습니다.
- 데스크톱 빌드 중 `tools/aurora-installer/prepare_maintenance.py`가 열람기도 함께 빌드합니다. 열람기만 빌드하려면 데스크톱 리소스를 준비한 뒤 저장소 루트에서 `python -B tools/calix-interpreter/prepare.py`를 실행합니다. `CALIX_PDFJS_PACKAGE` 환경 변수에 `pdfjs-dist-6.5.438.tgz` 경로를 지정하면 내려받은 배포본의 SHA-512를 확인한 뒤 사용합니다.

## 설치와 제거

`tools/aurora-installer`의 Tauri 화면을 설치기와 `uninstall.exe`가 함께 사용합니다. Windows 설정의 앱 제거도 이 화면을 엽니다. `calix-remove-core.exe`는 프로그램 파일을 정리하는 내부 실행 파일입니다. 앱을 제거해도 일정, 학습 기록과 개인 설정은 PC에 남습니다.

## 동기화

[Calix Account와 CalixCloud](../docs/CALIX_CLOUD.md)
