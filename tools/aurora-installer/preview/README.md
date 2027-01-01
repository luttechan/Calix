# Calix Aurora 2.0 Windows 설치기

## 이 버전의 소스와 사용권

[2.0.1 소스](https://github.com/luttechan/Calix/archive/refs/tags/v2.0.1.zip)에서 빌드합니다. [사용권 적용 범위](../../../docs/licensing.md)와 [외부 구성 요소](../../../THIRD_PARTY_NOTICES.md)를 확인하세요. 설치와 제거 화면 오른쪽 위의 **사용권 및 소스 코드**에서 원문과 소스 주소를 열 수 있습니다.

## 소스에서 설치 폴더 준비

Python 3.14, Memoria 전용 Python 3.13 x64, Git, Node.js 24, pnpm 11, Windows C++ 빌드 도구, 안정판 Rust MSVC와 WebView2를 사용합니다. 종속성 다운로드에는 인터넷 연결이 필요합니다. 별도 작업 폴더에서 아래 명령을 순서대로 실행합니다. 기존 Calix나 Calix 계정은 필요하지 않습니다.

배포용 빌드에는 libwebp 인코더가 포함된 FFmpeg를 사용합니다. 아래의 `CALIX_FFMPEG`를 생략하면 원본 PNG를 그대로 묶습니다. 이 경우 Companion과 공유하는 이미지가 본체에 중복으로 들어가 설치 파일이 커집니다.

```powershell
python -m pip install -r requirements-build.txt brotli==1.2.1
python -B tools/prepare_assets.py
python -B desktop/tools/prepare_web_assets.py
python -B desktop/tools/prepare_companion.py
$env:CALIX_DESKTOP_PREVIEW = "1"
$env:CALIX_ORCHARD_FULL = "1"
$env:CALIX_FFMPEG = (Get-Command ffmpeg.exe -CommandType Application -ErrorAction Stop).Source
$env:CARGO_TARGET_DIR = Join-Path (Get-Location) "build/target"
Push-Location desktop
pnpm install --frozen-lockfile
pnpm run build:installer
Pop-Location
python -B desktop/tools/build_engine.py
python -B tools/aurora-installer/prepare_maintenance.py
git clone --depth 1 --branch 26.11 https://github.com/ankitects/anki.git build/anki-26.11
py -3.13 -m venv build/memoria-env
$memoria = "build/memoria-env/Scripts/python.exe"
& $memoria -m pip install -r tools/calix-memoria/requirements.txt
& $memoria -B tools/calix-memoria/build.py --engine build/anki-26.11 --app
Push-Location desktop
pnpm tauri build --no-bundle --config preview.local.json
Pop-Location
python -B tools/aurora-installer/preview/stage.py --binary build/target/release/calix-desktop.exe --output build/payload
```

`stage.py`는 새 폴더에 실행 파일, 엔진, Interpreter, Memoria, 과수원 묶음과 사용권을 복사한 뒤 파일 목록과 SHA-256을 검사합니다. 예시의 입력 폴더는 `build/payload/Aurora`, 목록은 `build/payload/SHA256SUMS.txt`입니다.

Memoria 엔진은 별도의 가상 환경에서 만듭니다. [독립 실행판과 Anki 연동 검사](../../calix-memoria/README.md)를 참조하세요.

컴패니언 미디어는 [별도 저장소의 1.0.3](https://github.com/luttechan/Calix-Companion/tree/v1.0.3)으로 고정합니다. 오프라인에서는 `prepare_companion.py --source ../Calix-Companion`으로 미디어를 복원합니다.

## 빌드

Windows x64, MSVC, Windows SDK, Rust, Python 3.12 이상, fontTools와 Brotli, NSIS가 필요하다. WebView2 런타임이 있는 Windows에서 실행한다.

1. `desktop/preview.local.json` 설정으로 Aurora를 빌드한다. 데스크톱 화면에는 `CALIX_DESKTOP_PREVIEW=1`을 지정한다. 전체 앱과 엔진, Interpreter, Memoria, 과수원 묶음, 라이선스를 같은 배포 폴더에 준비한다. `Calix.exe`의 제품명과 버전이 미리보기 설정과 일치해야 한다.
2. 배포 폴더 외부에 `SHA256SUMS.txt`를 준비한다. 각 줄은 SHA-256, 공백 두 개, 배포 폴더 이름부터 시작하는 상대 경로 순이다. 경로 구분자는 `/`다. 누락, 미등록 파일, 링크, 경로 충돌이 있으면 패키징을 중단한다.
3. 저장소 루트에서 아래 명령을 실행한다. 출력 파일과 작업 폴더는 매번 새 경로를 쓴다.

```powershell
python -B tools/aurora-installer/preview/build.py --input .\build\payload\Aurora --manifest .\build\payload\SHA256SUMS.txt --work .\build\shell-01 --output .\build\Calix-2.0.1-Setup-x64.exe
```

- Light Pack은 같은 입력과 검증 목록으로 만든다. 위 명령을 실행한 뒤 같은 작업 폴더를 지정하고 `--step package --light`를 추가한다. 출력 파일명은 `Calix-2.0.1-Lite-Setup-x64.exe`로 바꾼다. 설치본에서 빠지는 파일은 `calix-orchard.zip` 한 개다.
- 앱의 과수원 내려받기용 파일은 같은 압축 파일을 `Calix-2.0.1-Orchard.zip`으로 게시한다. 다시 압축하면 앱이 보유한 SHA-256과 일치하지 않는다.
- 기본 NSIS 경로는 `%LOCALAPPDATA%\tauri\NSIS\makensis.exe`다. 다른 위치에 설치했다면 `--makensis`로 지정한다.
- `--qa`는 별도 시험용 프로그램 이름과 경로, 등록 정보를 쓴다. `--step shell`로 화면을 준비한 후 동일한 배포 폴더, 목록, 작업 폴더를 지정해 `--step package`로 압축할 수도 있다.
- 설치와 제거 화면은 Tauri가 담당한다. 내부 NSIS 작업은 설치 파일을 임시 위치에 풀고 검사가 끝난 뒤 교체한다. 기본 설치 경로는 `%LOCALAPPDATA%\Programs\Calix Aurora 2.0`다. 2.0 베타가 등록된 PC에서는 기존 위치에 정식판을 설치한다. 1.x 설치 정보와 PDF 연결은 바꾸지 않는다.

### 1.x 실행 파일 정리

설치 직후에는 1.x를 보존한다. 설치된 2.0을 실행하면 먼저 현재 사용자의 Interpreter 연결과 문서 아이콘을 갱신한다. 1.x 기록이 있으면 이관과 재시작을 거쳐야 프로그램 정리를 시작한다. 이관 기록이 없을 때는 기존 프로필과 라이브러리가 비어 있어야 한다.

- 설치 경로, 표시 버전, 게시자, 아이콘 대상, 제거 프로그램 경로, 실행 파일의 제품 정보가 일치해야 한다. 경로 재지정이나 하드 링크가 있으면 처리하지 않는다.
- 2.0 엔진에서 복구본의 해시와 현재 프로필, 원본 정리 여부를 다시 확인한다. 설치한 2.0 관리 도구만 검증한 상태를 받아 1.x를 정리한다. 이전 앱이 실행 중이거나 파일이 잠겼으면 강제로 종료하지 않고 다음 실행에서 다시 확인한다.
- 대상은 1.x 본체, 엔진, Interpreter, 제거 도구, 과수원 패키지, 배포 목록의 런타임 파일과 해당 프로그램의 바로가기, 작업 표시줄 고정, 설치 등록이다. 미등록 파일과 사용자 문서, 독립 설치한 Companion은 남긴다. 1.x의 제거 명령은 실행하지 않는다.
- Markdown 문서는 2.0 Interpreter의 열기 명령과 아이콘을 등록한다. Windows에서 다른 앱을 명시적으로 선택한 경우 설정의 **Markdown 기본 앱 설정**에서 변경한다.
- 자동 시험에서는 `--qa`로 만든 전용 설치기에만 `/S`를 전달한다. 사용 중인 파일이 있으면 종료 코드 13, 미등록 항목이 있으면 12로 중단한다. 제거 시 배포 목록 외 파일은 보존한다.

## 기록 이관

설치기는 개인 기록을 옮기지 않는다. 2.0 앱이 시작할 때 이전 계정의 존재를 확인한다. 사용자가 **이관 시작**을 선택하고 필요한 잠금 인증을 마치면 다음 절차를 수행한다.

1. 별도 임시 위치에서 현재 기록과 복구본을 작성한다. 보관 루트는 `%LOCALAPPDATA%\LutteLaurent\Calix-2-Local\imports\<id>`다.
2. SQLite 무결성을 확인하고 2.0 엔진으로 이관본을 연다. 별도 암호로 잠긴 다른 계정은 암호화된 파일 그대로 대조한다. Interpreter 서재와 Scholar 프로젝트, Calix 전용 모의고사 저장소, 화면 설정은 계정별로 분리한다.
3. 혼합 웹 저장소는 임시 사본에서 Calix 설정 항목만 읽는다. 쿠키, 학교 로그인, CalixCloud 세션, 실행 파일, 캐시는 이관 대상에서 제외한다. 기존 웹 저장소 전체는 삭제하지 않는다.
4. `recovery-1.x`와 `manifest.json`을 대조한다. 작업 도중 원본이 바뀌거나 준비한 파일이 열리지 않으면 활성화하지 않는다.
5. 새 위치 선택이 기록된 뒤 검증에 사용한 원본 파일만 Windows 파일 핸들로 정리하고 앱을 다시 시작한다. 정리 중 오류가 나면 `cleanup-pending` 표시를 남겨 다음 실행 때 안내한다. 저장된 목록을 근거로 삭제를 재시도하지 않는다.

이관 전 베타에서 작성한 기록은 별도로 보관한다. 설정에서 계정을 전환해도 `recovery-1.x`는 변경되지 않는다. BUFS Learning Calendar의 과거 별도 저장소는 복사만 지원한다.

## 시험

- `python -m pytest tests/test_preview_upgrade.py tests/test_preview_transfer.py tests/test_preview_views.py tests/test_preview_installer.py`
- `desktop`에서 `pnpm test`, `desktop/src-tauri`에서 `cargo test --release --locked`
- Playwright가 준비된 환경에서 `node tools/aurora-installer/preview/ui.test.cjs <작업폴더>/shell/frontend <새 캡처 폴더>`

실제 개인 기록으로 이관이나 삭제 시험을 실행하지 않는다. Windows에서 1.x와 2.0 양쪽의 사용자 폴더와 브라우저 폴더를 임시 시험 위치로 분리한다. 복구본 해시, 계정별 설정, 잠금 해제, 재실행, 기존 2.0 기록으로의 전환을 함께 확인한다.
