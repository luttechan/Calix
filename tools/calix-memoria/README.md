# Calix Memoria 2.0.3

Windows 10과 11의 x64 환경에서 동작합니다. 독립 실행판의 압축을 새 폴더에 풀고 `Calix-Memoria.exe`를 실행하세요. 실행 파일 옆의 `_internal` 폴더도 필요합니다. 이미 실행 중인 Memoria가 있으면 먼저 종료하세요. Aurora의 바로가기는 해당 설치본에 포함된 Memoria를 엽니다.

## 덱에서 카드 수정

**오늘의 학습**과 **덱과 카드**에서 덱 이름 옆의 **전체 카드 수**를 누르면 그 자리에서 8장씩 펼쳐집니다. 다시 누르면 접힙니다.

1. 카드 내용이나 **수정**을 누릅니다. 눈 모양 버튼을 누르면 앞뒷면을 미리 볼 수 있습니다.
2. **필드 이동**에서 고칠 항목을 선택합니다. **되돌리기**를 누르면 해당 칸만 저장 전 내용으로 돌아갑니다.
3. **덱**을 바꾸면 선택한 카드만 이동합니다. 필터 덱에서는 원래 덱을 표시합니다.
4. **노트 유형**을 바꿀 때는 **필드 연결**에서 새 양식에 가져올 항목을 확인하세요. 같은 노트의 다른 카드에도 적용됩니다. 사라지는 필드나 복습 기록이 있으면 저장 전에 알려 줍니다.
5. **변경 사항 저장**이나 Ctrl+Enter로 저장합니다. 덱 이동과 유형 변경, 필드 편집은 한 번에 되돌릴 수 있습니다.

덱 이름을 누르면 하위 덱까지 모두 검색할 수 있습니다. 오늘 학습을 끝낸 카드, 보류한 카드, 일시 중단한 카드도 표시합니다. 덱 왼쪽 화살표로 하위 덱만 접거나 펼칠 수 있습니다.

일본어와 영어로 된 기본 필드 이름은 편집창에 한국어로 표시합니다. 이름 위에 마우스를 올리면 원래 이름이 보입니다. 원본 노트와 템플릿은 유지됩니다.

## 다른 PC에서 이어서 공부하기

| 새 PC의 상태 | 첫 화면에서 할 일 |
| --- | --- |
| 이미 Anki에서 공부 중 | Anki를 닫고 같은 프로필을 선택합니다. 두 앱을 동시에 쓸 때는 아래의 Memoria Link를 설치합니다. |
| AnkiWeb에 동기화한 상태 | **AnkiWeb 동기화**에서 기존 서재를 선택하거나 새 서재를 만듭니다. **Anki로 동기화**를 누르고 공식 Anki에서 같은 계정으로 로그인합니다. |
| 인터넷 없이 서재 전체를 옮길 때 | 기존 PC의 **파일 관리 → 서재 전체 백업**에서 만든 `.colpkg`를 새 PC로 복사합니다. **전체 백업 복원**에서 새 서재 이름을 지정하고 파일을 선택합니다. |
| 별도 드라이브나 사용자 지정 경로 | **기존 Anki 연결**에서 Anki2 폴더, 개별 프로필 폴더 또는 해당 프로필의 `collection.media`를 선택합니다. `collection.anki2 열기`로 직접 지정할 수도 있습니다. |
| 덱 파일만 있을 때 | **새 서재 만들기 → 파일 관리 → Anki 덱 가져오기**를 선택합니다. 덱에 포함되지 않은 파일은 이전 PC에서 별도로 가져옵니다. |

기존 PC에만 남은 변경 사항은 먼저 동기화하거나 백업하세요. 동기화 중 한쪽 기록 전체를 덮어쓰라는 안내가 나오면 가장 최근 기록이 있는 쪽을 확인하세요. 양쪽 모두 새 기록이 있다면 각 PC에 전체 백업을 먼저 만드세요.

**카드 양식은 선택한 프로필의 `collection.anki2`에서, 양식에 사용한 글꼴과 사진, 음성은 같은 프로필의 `collection.media`에서 읽습니다.** 글꼴을 Windows에 등록하거나 Memoria에 따로 저장할 필요가 없습니다. 프로필 자동 검색은 이 PC의 `%APPDATA%\Anki2`와 절대 경로로 지정한 `ANKI_BASE`를 사용합니다. 이름이 같은 프로필이 여러 개면 경로를 확인하세요.

- **파일 관리 → 양식 파일 확인**에 누락된 이름과 해당 노트 유형이 표시됩니다. **누락 파일 가져오기**에서 원래 미디어 폴더를 선택하면 필요한 파일만 현재 Anki 프로필에 복사합니다. 같은 이름의 기존 파일은 유지합니다.
- 아이리스 화면의 **파일 확인**은 아이리스 양식만 검사합니다. 다른 덱의 미디어는 가져오지 않습니다.
- 카드에 직접 첨부한 사진과 음성이 빠졌다면 해당 카드에서 파일명을 확인합니다. Anki의 미디어 동기화를 마치거나 **파일 관리 → 미디어 가져오기**에서 원래 폴더를 선택하세요. 하위 폴더, 연결된 파일, 100 MB 초과 파일은 폴더 가져오기에서 제외됩니다.
- 템플릿에서 운영체제의 글꼴 이름만 지정했다면 해당 서체가 없는 PC에서는 대체 글꼴이 보일 수 있습니다. 외부 서버에만 있는 파일은 자동 다운로드하지 않습니다.

## 복습과 시험 준비

**오늘의 학습**에서 평가한 결과는 Anki 복습 기록과 다음 복습일에 반영됩니다. 답을 확인한 뒤 1~4 키로 평가하고, R로 음성을 다시 듣거나 M으로 모르는 단어를 표시합니다.

**다시 복습 → 시험 모드**에서는 오늘 공부를 끝냈어도 같은 카드를 계속 풀 수 있습니다. 정규 복습 일정과 FSRS 학습 기록은 유지됩니다. 예를 들어 유럽지역통상학 덱에서 이미 공부한 카드를 선택하고, 시험 모드에서 틀린 카드만 다시 풀 수 있습니다. 연습 회차는 창을 닫으면 사라집니다.

**모르는 단어**는 Anki의 노트 태그입니다. 같은 노트에서 나온 앞뒤 카드에 함께 표시됩니다. 특정 카드 한 장만 구분하려면 깃발을 사용하세요.

**카드 탐색**에서 필드를 지정해 검색합니다. Ctrl+K로 검색하고 Ctrl+N으로 노트를 추가합니다. 여러 카드를 선택해 복습을 미룰 때는 날짜가 바뀌는 장수와 제외되는 장수를 먼저 확인합니다. 이미 그 날짜 이후에 예정된 카드, 새 카드, 학습 중인 카드와 필터 덱의 카드는 미루지 않습니다.

**덱과 카드 → 복습 간격 맞춤 (FSRS)**에서 희망 기억률과 예상 학습량을 비교합니다. 예를 들어 90%는 다음 복습 때 카드 열 장 중 아홉 장 정도를 기억하는 것을 목표로 한다는 뜻입니다. 높게 잡으면 대체로 복습량이 늘어납니다. FSRS 사용 여부는 서재 전체에 적용되며, 같은 설정을 공유하는 덱은 함께 바뀔 수 있습니다. 예상치는 실제 정답률을 보장하지 않습니다.

## Anki와 함께 쓰기

Memoria는 Anki 26.11 엔진을 사용합니다. **같은 서재를 편집하면 공식 Anki에도 그 변경 사항이 남습니다.** 두 앱을 번갈아 쓰는 경우 확장 프로그램이 필요하지 않습니다. 다른 프로그램이 서재를 사용 중이면 종료 후 다시 열거나, 다음 절차로 동시에 연결하세요.

1. 첫 화면이나 왼쪽 메뉴의 **AnkiWeb 동기화**에서 서재를 선택합니다.
2. **Anki로 동기화**를 누르면 등록된 Anki 폴더에 Memoria Link를 설치하고 같은 프로필을 엽니다. **Anki만 열기**를 선택하면 설치하지 않습니다. 확장 프로그램은 해당 폴더의 프로필이 함께 사용합니다.
3. [Windows용 Anki](https://apps.ankiweb.net/)에서 로그인합니다. 이미 로그인했다면 곧바로 동기화를 시작합니다. 계정과 비밀번호는 공식 앱에서 관리합니다.
4. Anki가 서재와 미디어의 동기화 완료를 알리면 Memoria가 같은 서재를 다시 엽니다. 마지막 서재 동기화 시각은 카드 전송 기준입니다. 취소하거나 결과를 확인할 수 없는 경우 자동으로 재시도하지 않습니다.

설치한 확장이 검증된 구버전이면 이전 사본을 보관하고 교체합니다. 사용자가 끄거나 수정한 확장은 유지합니다. 구버전이 Anki에 이미 로드된 경우 Anki를 종료한 뒤 Memoria에서 다시 동기화하세요.

직접 설치하려면 첫 화면의 **Anki와 함께 쓰기**에서 설치 폴더를 엽니다. Anki 26.11의 **도구 → 확장 프로그램 → 파일에서 설치**에서 `_internal/memoria/Memoria-Link.ankiaddon`을 선택한 뒤 Anki를 다시 시작합니다. Memoria에서 **다시 찾기**를 누르고 **Anki 연결**이 표시된 서재를 엽니다.

로그인 창이 열리지 않으면 Anki에서 같은 프로필을 열고 **Y**를 누르세요. AnkiConnect가 있다면 열린 프로필과 미디어 경로가 일치할 때 동기화를 직접 요청할 수 있습니다. 서재 전체 백업과 아이리스 설치 전에는 Anki를 닫고 Memoria에서 서재를 다시 엽니다.

카드와 미디어의 전송 완료 여부는 공식 Anki에서 확인하세요. 전체 동기화를 선택하면 한쪽의 기록이 덮어써집니다. 화면 색상, 최근 서재 목록, PC의 경로, 설치한 확장 프로그램은 전송되지 않습니다. [AnkiWeb 연동 범위](https://forums.ankiweb.net/t/is-a-self-hosted-sync-client-built-on-the-official-anki-package-allowed-with-ankiweb/74944)와 [동기화 안내](https://docs.ankiweb.net/manual/syncing)를 참고하세요.

## 아이리스

**아이리스**에서 공개 덱을 받거나 업데이트를 확인합니다. 기존 사용자는 공개판 설치기 또는 **Deck / Deck Gana**용 개인 설치기를 선택합니다. 버전 확인과 파일 받기, 실제 설치는 분리되어 있습니다. 업데이트 시 설치기에 표시되는 백업 경로와 변경할 카드를 확인하세요. 자동 확인은 같은 화면에서 끌 수 있습니다. 배포처는 [Lutein Studio](https://lutein-studio.org/iris/)입니다.

## 기록 보관과 호환 범위

- 서재 선택 기록과 Memoria 설정은 `%LOCALAPPDATA%\Lutein Studio\Calix Memoria`에 저장됩니다. 새로 만든 서재는 그 아래의 `libraries`에, 기존 서재는 원래 위치에 있습니다.
- 단독 실행으로 기존 서재를 열기 전 데이터베이스 사본을 만듭니다. 첫 사본과 최근 두 사본을 보관합니다. **파일 관리 → 열기 전 복구본**으로 위치를 확인합니다. 미디어는 이 사본에 포함되지 않으므로 PC 이전에는 전체 백업을 사용합니다.
- `.apkg`로 선택 항목을 내보내면 같은 노트에서 만들어진 카드가 함께 들어갑니다. 특정 카드의 앞뒷면만 필요하면 TSV를 선택합니다. `.colpkg` 복원은 새 서재에만 가능합니다.
- Anki 확장 프로그램을 Memoria 안에서 실행하지 않습니다. 외부 스크립트나 확인되지 않은 자바스크립트가 필요한 양식에는 일부 동작이 제한됩니다. 기본 양식과 확인한 아이리스 상호작용은 분리된 화면에 표시됩니다. 기존 이미지 가리기 양식의 복잡한 도형 일부는 공식 Anki에서 편집해야 합니다.
- [구현 항목과 검사 범위](COVERAGE.md) / [Anki 사용 설명서](https://docs.ankiweb.net/) / [소스 코드](https://github.com/luttechan/Calix/tree/v2.0.3/tools/calix-memoria)

## 소스와 빌드

[Memoria 2.0.3을 포함한 소스](https://github.com/luttechan/Calix/archive/refs/tags/v2.0.3.zip)는 AGPL-3.0-only입니다. [Anki 26.11](https://github.com/ankitects/anki/tree/3bd448040c3dd432134fa2e0284dd9a703b0b726)은 AGPL-3.0-or-later입니다. Anki 프로젝트의 공식 배포판은 [공식 사이트](https://apps.ankiweb.net/)에서 제공합니다. Memoria는 Lutein Studio가 독립적으로 개발했습니다. 원저작자 명단과 고지는 앱 왼쪽 하단의 **Anki 제작진** 및 `_internal/memoria/`에 있습니다.

Windows x64에서 Git, Visual Studio C++ 도구와 Windows SDK, MSVC 대상 Rust, WebView2, Node 24, pnpm 11과 Python 3.13 x64를 사용합니다. 저장소 최상위 폴더에서 다음 명령을 실행합니다. 가상 환경과 출력 폴더는 새로 준비합니다.

```powershell
$ErrorActionPreference = "Stop"
$env:CARGO_TARGET_DIR = Join-Path (Get-Location) "build/target"
pnpm --dir desktop install --frozen-lockfile
git clone --depth 1 --branch 26.11 https://github.com/ankitects/anki.git build/anki-26.11
py -3.13 -m venv build/memoria-env
$memoria = "build/memoria-env/Scripts/python.exe"
& $memoria -m pip install -r tools/calix-memoria/requirements.txt
& $memoria -B tools/calix-memoria/build.py --engine build/anki-26.11 --app
& $memoria -B tools/calix-memoria/build.py --portable build/dist
```

빌드 도구가 Anki 26.11 소스의 고정 커밋과 라이선스 원문을 대조합니다. 빌드에는 사용자의 Anki 서재가 필요하지 않습니다. 실행 파일과 엔진은 `desktop/src-tauri/engine`에, 독립 실행판은 `build/dist`에 생성됩니다.

```powershell
py -3.13 -m venv build/memoria-tests
$test = "build/memoria-tests/Scripts/python.exe"
& $test -m pip install -r tools/calix-memoria/requirements.txt pytest aqt==26.11
& $test -B -m pytest -q tools/calix-memoria/tests
& $test -B tools/calix-memoria/tests/anki_desktop_smoke.py
$env:MEMORIA_COLD_TEST = "1"
& $test -B tools/calix-memoria/tests/anki_desktop_smoke.py
Remove-Item Env:MEMORIA_COLD_TEST
cargo test --manifest-path tools/calix-memoria/Cargo.toml --release --locked
npm install --prefix build/memoria-test-ui --no-save playwright
$env:NODE_PATH = Join-Path (Get-Location) "build/memoria-test-ui/node_modules"
$env:TEST_EDGE = "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe"
node tools/calix-memoria/tests/windows.cjs build/memoria-test-ui/output
```

위 검사는 임시 프로필만 씁니다. 아이리스 공개판 통합 검사는 `MEMORIA_TEST_IRIS=1`로 실행합니다. 네트워크 연결이 필요하며 공개판의 버전과 카드 수가 바뀌면 검사 기준도 함께 갱신합니다. AnkiWeb 계정으로 데이터를 올리거나 받는 과정은 이 검사에 포함되지 않습니다.
