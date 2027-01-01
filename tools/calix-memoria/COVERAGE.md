# Memoria 2.0.1 기능 확인표

서재의 기본 동작, 복습, 시험 준비와 파일 관리 기능을 구분했습니다.
덱 이름을 누르면 전체 카드를 탐색할 수 있고, 카드 수를 누르면 덱 바로 아래에 하위 덱 카드까지 표시됩니다. 카드 목록과 편집은 [엔진 검사](tests/test_memoria.py)와 [Windows 화면 검사](tests/windows.cjs)에서 확인합니다.

기능별로 관련 모듈과 검사 파일을 연결했습니다. 검사 명령은 [실행 안내](README.md)에 있습니다. 이 표의 번호는 사용자가 확인할 수 있는 동작의 수입니다. 각 항목에 자동 검사가 하나씩 대응하거나, 모든 Anki 확장과 기기 조합을 시험했다는 뜻은 아닙니다.

## Anki 기반 기능 72개

### 서재

1. 기존 프로필을 선택해 같은 서재 열기
2. 독립된 새 Anki 프로필 만들기

구현　[profiles](engine/profiles.py), [library](engine/library.py)　　관련 검사　[memoria](tests/test_memoria.py)

### 덱 관리

3. 덱과 하위 덱 만들기
4. 덱 이름과 설명 변경
5. 상위 덱 변경
6. 덱 설정 복사
7. 덱 삭제 전 연결된 카드 확인
8. 덱 트리 접기 상태 저장
9. 카드의 소속 덱 변경

구현　[library](engine/library.py), [decktools](engine/decktools.py)　　관련 검사　[tools](tests/test_tools.py), [windows](tests/windows.cjs)

### 필터 덱

10. 검색식과 장수로 필터 덱 만들기
11. 필터 조건과 정렬 변경
12. 필터 덱 다시 만들기
13. 필터 덱을 비우고 원래 덱으로 돌려보내기

구현　[decktools](engine/decktools.py)　　관련 검사　[tools](tests/test_tools.py)

### 복습

14. Anki 복습 대기열에서 다음 카드 받기
15. 정답 공개 후 네 단계 평가와 다음 날짜 저장
16. 빈칸 채우기 카드 복습
17. 직접 입력한 답의 차이 표시
18. 카드 음성 재생과 다시 듣기
19. 노트의 형제 카드 숨기기 설정
20. 학습 중 카드 숨기기와 해제
21. 학습 보류와 복귀
22. 복습 평가 취소
23. 오늘만 새 카드와 복습 한도 추가

구현　[library](engine/library.py), [study_options](engine/study_options.py)　　관련 검사　[memoria](tests/test_memoria.py), [study_options](tests/test_study_options.py)

### 학습 설정

24. 덱별 하루 학습 한도
25. 공유 설정을 다른 덱에 지정
26. 덱 전용 설정 복제
27. 새 카드 학습 단계와 재학습 단계
28. 새 카드 수집 및 표시 순서
29. 복습 카드 정렬과 새 카드 혼합
30. 최대 간격과 오답 처리
31. 답변 시간 표시와 기록 상한
32. 새 학습일 시작 시간과 미리 학습할 시간
33. 카드 음성 자동 재생 설정

구현　[decktools](engine/decktools.py), [study_options](engine/study_options.py)　　관련 검사　[tools](tests/test_tools.py), [study_options](tests/test_study_options.py)

### FSRS

34. 서재 단위 FSRS 전환
35. 설정별 목표 기억률 지정
36. 복습 이력으로 매개변수 맞춤
37. 기억률 예측 오차 평가
38. 현재 이력에 맞춰 적정 목표 계산
39. 기존 복습 일정 재계산 선택

구현　[memoryplan](engine/memoryplan.py), [decktools](engine/decktools.py)　　관련 검사　[tools](tests/test_tools.py)

### 탐색과 일괄 처리

40. Anki 검색식 실행
41. 지정한 필드의 내용 검색
42. 노트 필드가 같은 중복 항목 찾기
43. 카드 앞뒷면 미리 보기
44. 카드별 깃발 지정
45. 노트에 태그 추가 및 제거
46. 필드별 찾기와 바꾸기
47. 새 카드 위치 재배치
48. 학습을 초기화해 새 카드로 전환
49. 복습일 직접 지정
50. 노트 삭제와 연결된 카드 수 확인
51. 편집 작업 실행 취소와 다시 실행

구현　[library](engine/library.py), [bulk](engine/bulk.py)　　관련 검사　[memoria](tests/test_memoria.py), [bulk](tests/test_bulk.py)

### 노트 편집

52. 노트 추가, 기존 카드 열기, 필드별 수정과 되돌리기, [선택 카드 이동과 노트 유형 변경](tests/test_edit_card.py)
53. HTML 서식 편집
54. 빈칸 번호가 붙은 문항 작성
55. 사진과 음성 첨부
56. 클립보드 이미지 붙여넣기
57. 그림 일부를 가리는 문항 작성

구현　[library](engine/library.py), [mediafiles](engine/mediafiles.py)　　관련 검사　[memoria](tests/test_memoria.py), [exchange](tests/test_exchange.py), [windows](tests/windows.cjs)

### 노트 유형

58. 노트 유형 복제와 이름 변경
59. 사용하지 않는 유형 삭제
60. 필드 추가와 삭제
61. 필드 순서와 이름 변경
62. 편집 글꼴과 오른쪽 쓰기 지정
63. 앞면과 뒷면 HTML 변경
64. 모델의 CSS 편집
65. 기본 카드 서식 추가와 삭제

구현　[decktools](engine/decktools.py)　　관련 검사　[tools](tests/test_tools.py), [windows](tests/windows.cjs)

### 파일과 이력

66. Anki 덱 패키지 가져오기
67. 덱 패키지로 복습 기록과 미디어 내보내기
68. 서재 전체 백업과 새 프로필 복원
69. CSV 열과 노트 필드 연결
70. 선택한 노트 또는 카드의 TSV 내보내기
71. 일별 학습 기록 조회
72. 개별 카드의 복습 이력 확인

구현　[library](engine/library.py), [exchange](engine/exchange.py), [study_options](engine/study_options.py)　　관련 검사　[memoria](tests/test_memoria.py), [exchange](tests/test_exchange.py), [study_options](tests/test_study_options.py)

## Memoria 추가 기능 32개

### 어휘

1. M 한 번으로 모르는 단어 표시, Anki 노트 태그로 공유
2. 모르는 단어만 모아 연습하고 아는 단어에서 표시 해제
3. 최근 7일간 틀린 카드 바로 열기
4. 덱과 하위 덱을 접힌 상태에서도 이름으로 검색
5. 선택한 카드의 복습일을 미루기 전에 적용 대상과 제외 장수 확인

구현　[library](engine/library.py), [bulk](engine/bulk.py)　　관련 검사　[memoria](tests/test_memoria.py), [bulk](tests/test_bulk.py), [windows](tests/windows.cjs)

### 시험 준비

6. 정규 복습을 끝낸 카드만 다시 나열
7. 복습일이 오지 않은 카드를 일정 변경 없이 연습
8. 여러 페이지에서 고른 카드만 한 회차로 구성
9. 반복 연습에 학습 보류 또는 숨긴 카드를 선택적으로 포함
10. 회차당 장수와 무작위 출제 설정
11. 연속 정답 기준으로 통과 관리
12. 기본 카드에서 뜻을 보고 단어 맞히기
13. 입력한 답과 원래 답을 비교하고 직접 채점
14. 연습 오답만 모아 다음 회차에 다시 풀기
15. 회차 진행 중 마지막 연습 채점 취소

구현　[rehearsal](engine/rehearsal.py), [library](engine/library.py)　　관련 검사　[tools](tests/test_tools.py), [windows](tests/windows.cjs)

### 학습량 조절

16. 목표 기억률을 다음 복습 때 기억할 장수로 설명
17. 목표에 따른 복습량을 30일 범위에서 비교
18. 설정 변경이 적용될 덱과 서재 범위 안내

구현　[memoryplan](engine/memoryplan.py), [study-tools](frontend/study-tools.js)　　관련 검사　[tools](tests/test_tools.py), [windows](tests/windows.cjs)

### 기기 전환

19. 다른 PC에서 동기화, 전체 복원, 폴더 연결 중 선택
20. 다른 PC에 있던 절대 경로를 현재 프로필의 파일명으로 해석
21. 상위 스타일 파일에 연결된 글꼴과 이미지까지 누락 검사
22. 원래 미디어 폴더에서 필요한 파일만 골라 가져오기
23. 같은 이름의 다른 파일은 보존하고 충돌 내역 제시
24. 첫 복구본을 보존하는 서재 열기 전 사본 관리

구현　[profiles](engine/profiles.py), [mediafiles](engine/mediafiles.py), [exchange](engine/exchange.py), [handoff](engine/handoff.py)　　관련 검사　[portability](tests/test_portability.py), [exchange](tests/test_exchange.py), [memoria](tests/test_memoria.py)

### 공식 앱 연동

25. Memoria Link로 실행 중인 Anki와 같은 서재 사용
26. 원본에서 서재가 바뀌면 이전 편집 화면의 저장 방지
27. [Anki 공식 로그인 창과 동기화 요청](tests/test_web_handoff.py). 서재를 선택해 동기화할 때 Memoria Link를 설치하고 [계정 입력 대기, 취소, 미디어 전송 상태](tests/test_sync_progress.py)를 구별합니다.

구현　[linking](engine/linking.py), [handoff](engine/handoff.py)　　관련 검사　[linking](tests/test_linking.py), [anki_desktop_smoke](tests/anki_desktop_smoke.py)

### 아이리스

28. 공개 덱의 첫 설치와 기존 덱 업데이트 구분
29. Deck과 Deck Gana용 개인 설치기 연결
30. 설치된 서재만 정기적으로 버전 확인
31. 공식 배포처와 원본의 파일 대조 후 설치
32. 아이리스 양식 누락 파일만 별도 확인하고 복구

구현　[irisdeck](engine/irisdeck.py), [iris](frontend/iris.js)　　관련 검사　[iris](tests/test_iris.py), [portability](tests/test_portability.py), [windows](tests/windows.cjs)

## 별도 확인이 필요한 범위

- AnkiWeb은 공식 앱에서 실행합니다. 실계정의 올리기와 내려받기, 미디어 동기화 완료는 자동 검사에서 제외합니다.
- 두 PC 이전 검사는 서로 다른 프로필 경로로 진행합니다. 백업 복원 후 기존 폴더 없이 카드 스타일과 글꼴, 이미지, 복습 이력을 확인합니다.
- 실제 배포판의 설치 검사는 임시 폴더를 사용합니다. 개인 서재에 덱 업데이트를 적용하거나 실제 프로필을 초기화하지 않습니다.
- 사용자 추가 기능, 확인되지 않은 카드 스크립트, 복잡한 이미지 가리기 편집, 서버 및 계정 관리는 완전 호환 범위에 포함되지 않습니다.
- 자동화에서 다루지 않는 입력기 조합, 화면 읽기 도구, 외부 장치와 고배율 화면은 추가 실기 검증 대상입니다.
