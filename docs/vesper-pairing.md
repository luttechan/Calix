# Vesper QR

```text
calix-vesper://pair?v=1&token=<base64url>&expires=<unix-seconds>
```

- `v` 형식 버전
- `token` 패딩 없는 24바이트 난수
- `expires` Unix 초(UTC)

표시용 QR입니다. 최대 5분 동안 표시하며, 재발급·닫기·잠금 시 화면에서 제거합니다.
