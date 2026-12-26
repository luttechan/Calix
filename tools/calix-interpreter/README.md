# Calix Interpreter

Windows용 Tauri 2 문서 열람기와 편집기. Aurora 연구실에서 현재 쪽을 넘겨받거나 별도로 실행할 수 있다. 같은 문서의 기준은 파일 전체의 SHA-256이다.

## 사용

1. **Ctrl+O** 또는 파일 끌어 놓기. 파일이 이동했다면 최근 문서에서 새 위치를 지정한다. 내용이 다르면 이전 표시를 가져오지 않는다.
2. **Ctrl+F**로 검색하고 **F3**, **Shift+F3**로 앞뒤 결과를 찾는다. **Esc**로 검색을 닫는다. **Ctrl+P**에서 전체, 현재 쪽 또는 `1, 4-6`과 같은 범위, Calix 주석 포함 여부를 고른다.
3. 구절을 선택해 형광펜, 밑줄, 메모를 남긴다. 왼쪽 **표시**에서 수정, 삭제, 원문 이동. 삭제 직후에는 **Ctrl+Z**로 복구한다. 저장 오류가 보이면 창을 닫기 전에 **다시 시도**를 누른다.
4. **번역**에서 원문과 언어를 확인한 후 실행한다. 다단 편집이나 세로쓰기에서는 원문을 먼저 고칠 수 있다. DeepL Free 또는 Pro는 해당 요금제의 API 키가 필요하다. 키는 현재 창에서만 쓴다. 첫 전송 시 서버 주소와 보낼 본문을 확인한다. 자동 감지와 직접 지정을 모두 지원한다.
5. **수형도**에서 구절을 눌러 하위 구조를 접거나 펼친다. **한글 표기**, **괄호식 복사**, **PNG 저장**을 사용할 수 있다. 기본 분석은 영어, 한국어, 일본어의 어순과 형태에 따른 추정이다. 복문과 동형어는 검토가 필요하다. 한 문장당 최대 128토큰.
6. **더 보기 → 문서 분석**에서 선택 구절, 현재 쪽, 범위 또는 문서 전체를 지정한다. 기본 분석은 핵심 구절과 빈칸 문제를 만든다. 로컬 모델은 문장별 구조 설명, 요약, 문제와 해설을 생성한다. 원문 버튼은 모델이 지정한 출처 번호를 요청 범위 안에서 확인한 뒤 해당 구절을 연다. 번호 확인만으로 답의 정오가 보장되지는 않는다.
7. **더 보기 → 문자 인식**에서 한국어, 영어, 일본어, 일본어 세로쓰기 또는 혼합 언어를 고른다. 가로쓰기 영문이 있는 한글 문서는 **한국어 + 영어**가 유용하다. 기존 본문은 가리고 인식한다. 교정한 문장을 저장하면 검색, 복사, 번역에 쓸 수 있다. 취소해도 완료한 쪽은 남는다.
8. **단어장**에 단어와 뜻, 예문을 저장한다. 같은 단어에 다른 예문을 추가할 수 있다. **더 보기 → 단어장과 복습**에서 원문으로 돌아가거나 Anki용 TSV를 내보낸다. Anki에서 구분자는 탭, HTML은 허용으로 두고 앞면과 뒷면을 연결한다.
9. Aurora 실행 후 하단 **학습 시작**을 누른다. 이미 집중 중이면 같은 세션을 사용한다. **연결 해제**는 Aurora에서 시작한 시간을 멈추지 않는다. 열람기에서 직접 시작한 문서 학습은 마지막 참여자가 나가면 종료한다.
10. **더 보기 → 문서 도구**에서 원본별 쪽 범위, 순서와 방향, 주석 처리 방식을 정한다. **결과 미리보기**에서 사본의 순서, 크기와 화질을 확인한다. 분할 결과는 ZIP이다. **텍스트와 이미지 내보내기**에서 내장 이미지와 영역 캡처를 구분한다.

## 본문 편집

- **Ctrl+N** 새 문서, **Ctrl+E** 본문 편집, **Ctrl+S** 사본 저장, **Ctrl+P** 인쇄 또는 PDF로 저장
- **Markdown**　`.md`와 `.markdown` 지원. Markdown 구문을 그대로 보존하려면 원문 모드에서 편집한다.
- **TXT, DOCX, EPUB**　한 번에 160만 자까지 편집한다. DOCX의 본문과 표, EPUB의 본문을 가져온다. 원본의 이미지, 복잡한 서식과 지면 배치는 사본에서 달라질 수 있다.
- **PDF**　본문 편집은 현재 쪽에서 추출한 텍스트로 새 문서를 만든다. 원본 지면은 페이지 수정에서 편집한다. 다른 글자 위에 표시를 덧씌워도 기존 텍스트를 검색하거나 복사할 수 있다.

## 저장과 전송

| 대상 | 처리 |
|---|---|
| 문서, 메모, 단어장 | 원본 파일을 변경하지 않는다. 같은 WebView2 프로필의 IndexedDB `calix-interpreter/papers`에 위치, 표시, OCR 교정문, 예문, 학습 연결을 저장한다. 문서별 주석 한도는 2,000개다. |
| 번역 | 외부 요청은 사용자가 확인한 원문 칸의 텍스트와 언어 설정만 본문에 넣는다. DeepL 키는 인증 헤더에만 사용한다. 경로, PDF, 다른 구절은 전송하지 않는다. |
| 로컬 모델 | 별도 설치한 Ollama의 `127.0.0.1:11434`만 호출한다. 시험 모델은 `qwen3:4b`다. 구조화된 응답을 지원하는 모델을 지정한다. 문서 전체 분석은 별도로 확인한다. 긴 로컬 번역은 문단으로 나눠 요청한다. |
| 학습 | Aurora가 시간, 과수원 포인트와 보상을 계산한다. 같은 Windows 사용자 계정의 로컬 파이프에서 시작, 상태, 종료와 세션 정보만 교환한다. |
| PDF 이어 읽기 | Aurora에서 Vesper 연동 화면을 열고 Vesper의 PDF 진도 연동에서 QR을 스캔한 후 승인한다. 전용 경로는 SHA-256, 0부터 세는 쪽 번호, 쪽 안의 상대 위치, 수정 시각과 기기별 버전만 보낸다. 파일명, 경로, 원문, 주석은 제외한다. 원본이 없는 기기에서 같은 PDF를 선택한다. 양쪽을 따로 읽은 경우 시각을 비교해 위치를 직접 고른다. |

## 범위

- 로컬 PDF는 512 MiB 및 20,000쪽까지, EPUB, TXT, Markdown, DOCX는 각각 64 MiB까지 지원한다. 전자책과 워드 문서는 장과 문단 중심으로 다시 배치한다. 외부 리소스와 매크로를 실행하지 않는다. DRM, 복잡한 표와 수식, 원본 지면의 완전한 재현은 지원하지 않는다.
- PDF 인쇄와 이미지 압축은 쪽별 렌더링을 사용한다. 압축하면 검색용 본문, 링크 등이 유지되지 않을 수 있다. 일반 사본도 서명, 양식, 링크, 목차, 외부 주석의 보존을 보장하지 않는다. 편집 가능한 주석의 지원 범위는 열람기마다 다르다. 페이지에 고정하면 표시가 본문에 남는다. 원문을 영구 삭제하는 기능은 없다.
- JPEG, JPEG 2000은 지원되는 스트림을 직접 추출한다. 다른 지원 형식의 화소는 PNG로 저장한다. 벡터 도표는 영역 캡처를 쓴다.
- 파일을 열 때 PDF.js 문서 스크립트는 실행하지 않는다. 암호는 저장하지 않는다. 다른 문서를 열 때 렌더링과 검색, 번역, 분석은 각각 해당 창에 귀속된다.

## 빌드

Windows x64에서 Aurora 데스크톱과 같은 MSVC, Windows SDK, WebView2, Python, Cargo 환경을 쓴다. 저장소 루트에서 다음 명령을 실행한다.

```powershell
python -B desktop/tools/prepare_web_assets.py
python -B tools/calix-interpreter/prepare.py
cargo test --release --locked --manifest-path tools/calix-interpreter/Cargo.toml
```

- 산출물은 `desktop/src-tauri/engine/Calix-Interpreter.exe`다. Aurora 설치기는 `tools/aurora-installer/prepare_maintenance.py`에서 같은 열람기를 빌드한다.
- PDF.js는 `CALIX_PDFJS_PACKAGE`로 지정한 npm 압축 파일을, 다른 웹 의존성은 `INTERPRETER_VENDOR` 디렉터리를 우선한다. 처음 내려받을 때와 캐시 사용 시 SHA-512를 확인한다. 배포본에는 필요한 언어 데이터와 워커가 포함된다.
- `Cargo.lock`, `packages.json`, `prepare.py`에 도입 버전과 빌드 입력이 있다. 앱에서 **더 보기 → 오픈소스 라이선스**로 확인한다.

## 시험

시험 파일은 `desktop/.build/interpreter-qa` 아래에 생성한다. Python에는 reportlab, Pillow, pypdf와 Poppler 명령이 필요하다. 예제 자료는 Windows의 맑은 고딕, Noto Sans JP, Arial을 쓴다. Node에서 Playwright를 불러올 수 있어야 한다. 필요하면 `PLAYWRIGHT_MODULE`에 모듈 URL, `BROWSER_PATH`에 Edge 실행 파일을 지정한다.

```powershell
$reader = "tools/calix-interpreter"
python -B "$reader/prepare.py" --assets-only
python -B "$reader/tests/fixtures.py"
foreach ($case in "p0","p1","p2","positions","flow","layout") {
    node "$reader/tests/$case.mjs"
    if ($LASTEXITCODE) { throw $case }
}
python -B "$reader/tests/verify_output.py" desktop/.build/interpreter-qa/tauri-pdf
python -B "$reader/tests/anki_roundtrip.py" desktop/.build/interpreter-qa/tauri-pdf/anki.tsv
python -B -m pytest tests/test_interpreter.py tests/test_interpreter_study.py tests/test_interpreter_progress.py tests/test_vesper_transfer.py
```

- Anki 가져오기 시험에는 별도 Python 환경의 `anki`가 필요하다. 시험은 임시 컬렉션을 생성한다.
- 10분 실시간 시험은 위 Rust 테스트 바이너리 경로를 인수로 `tests/live_timer.py`에 전달한다. 임시 Aurora 프로필과 로컬 파이프를 사용한다.
- `analysis::tests::local_provider`는 로컬 Ollama를 실행한 환경에서 `CALIX_QA_MODEL`을 지정하고 Rust 시험 바이너리의 `--ignored --exact analysis::tests::local_provider`로 실행한다. 생성 품질은 모델과 원문에 따라 달라진다.
