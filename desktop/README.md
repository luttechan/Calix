# Calix Aurora 1.9.11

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

## 동기화

[Calix Account와 CalixCloud](../docs/CALIX_CLOUD.md)
