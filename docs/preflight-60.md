# Calix Aurora 출시 전 수정 60건

기준은 2.0.0 Beta 6 소스 `df0a15d3`이다. 아래 60개 사례는 수정 전 실패를 재현하고 같은 조건에서 수정 후 통과를 확인했다. 각 절의 검사 파일 링크에서 입력값과 기대 결과를 볼 수 있다. 금액은 계산기 검사용 예시다.

## 추가로 확인한 항목

- [Memoria의 카드 수정과 공식 Anki 로그인](../tools/calix-memoria/README.md). 덱 아래에서 기존 카드를 열어 필드별로 수정한다. 복습을 마친 카드와 하위 덱도 표시하며 `current`와 `filtered`라는 이름의 덱을 구분한다.
- 메모리아의 카드 로딩, 작은 창의 채점 버튼, 이미지 가리기 필드 표시를 [Windows 검사](../tools/calix-memoria/tests/windows.cjs)로 확인했다. [공식 Anki 연동 검사](../tools/calix-memoria/tests/anki_desktop_smoke.py)는 임시 서재로 로그인 창을 열고 취소한다. 실제 계정으로 서버에 전송하지 않는다.
- [Aurora의 메뉴 로딩](../desktop/src/entryLoading.test.ts)은 빠른 전환과 연속 클릭, 최소화 시의 대기와 정리를 검사했다.
- [Scholar 검사 200건](scholar/review-200.md) 중 42개는 제품 수정이 필요했고 1개는 검사 기준을 정정했다. 60건과 별도로 검토했다.

## 검사 결과

| 범위 | 확인 결과 |
|---|---|
| Aurora 화면 로직 | 138개 파일에서 1,204개 통과. 타입 검사와 배포용 화면 빌드 통과 |
| Aurora 엔진 | 분할 실행 1,724개 통과. 브라우저 데이터 검사 27개와 새 모의고사 저장 검사 2개도 통과 |
| Interpreter | 파일 변환 10개, 편집창 동작 3개 통과. Markdown, DOCX, EPUB, TXT, PDF 편집 확인 |
| Memoria | 엔진 104개와 Windows 미디어 검사 4개 통과. Anki 26.11의 임시 프로필로 연동 확인 |
| Scholar | 수치 검사 200개는 화면 로직 검사에 포함된다. 12개 언어에서 각각 탭 49개를 열어 화면 넘침 확인 |

공개 배포, 사용 중인 프로그램 교체, 실계정 동기화는 진행하지 않았다. 임시 데이터에서 통과한 결과이며 개인별 덱 양식, 모든 확장 프로그램과 모든 수식에 대한 보증은 포함하지 않는다.

## 급여와 가계부

[검사 파일](../desktop/src/payrollRegression.test.ts)

| 번호 | 메뉴 | 수정 전 증상 | 변경 사항 | 구현 파일 |
|---|---|---|---|---|
| RC01 | 아르바이트 | 자정을 넘긴 근무의 수업 충돌 날짜가 전날로 표시됨 | 수업이 있는 실제 날짜를 표시하고 그날 수업 종료 시각으로 이동 | [WorkPayDialogs.tsx](../desktop/src/WorkPayDialogs.tsx) |
| RC02 | 급여 내역 | 전날 시작한 야간 근무의 금액만 집계되고 횟수와 날짜가 빠짐 | 휴게 시간을 제외한 유급 구간으로 목록과 기간 집계를 통일 | [workPay.ts](../desktop/src/workPay.ts) |
| RC03 | 급여 환산 | 같은 조건에서 주급으로 바꾸면 월 환산액이 2,156,880원에서 2,152,457원으로 줄어듦 | 주휴를 포함한 주급에도 기존 209시간 기준 적용 | [workPay.ts](../desktop/src/workPay.ts) |
| RC04 | 대출 | 첫 회 이자 13.5원이 13원으로 표시됨 | 잔액에 이율을 곱한 뒤 나눠 14원으로 반올림 | [ledgerMath.ts](../desktop/src/ledgerMath.ts) |
| RC05 | 적금 | 매월 5만 원을 3회 납입한 단리 이자가 387원으로 표시됨 | 납입 기간을 누적해 이자를 산출하고 합계와 회차별 합을 388원으로 일치 | [ledgerMath.ts](../desktop/src/ledgerMath.ts) |
| RC06 | 금융 달력 | 상환액 없는 무이자 거치 기간에도 상환일이 표시됨 | 첫 납부 회차부터 표시하고 달력 응답에서 금융 금액 제외 | [ledgerSchedule.ts](../desktop/src/ledgerSchedule.ts) |

## 시각 입력과 날짜

[검사 파일](../desktop/src/clockRegression.test.ts)

| 번호 | 메뉴 | 수정 전 증상 | 변경 사항 | 구현 파일 |
|---|---|---|---|---|
| RC07 | 시간 입력 | 독일어 등에서 화면에 나온 오전과 오후를 입력하면 거부됨 | 12개 인터페이스 언어로 오전과 오후를 입력하고 재확인 | [TimeField.tsx](../desktop/src/TimeField.tsx) |
| RC08 | 시간 입력 | 아랍 숫자 키보드와 전각 키보드로 입력한 정상 시각이 거부됨 | 숫자와 구분자를 정규화하고 24시 이상 및 60분 이상은 거부 | [TimeField.tsx](../desktop/src/TimeField.tsx) |
| RC09 | 일정 가져오기 | 2027년 2월 29일이 3월 1일로 자동 이동 | 유효하지 않은 월과 일을 걸러내고 윤년은 유지 | [dates.ts](../desktop/src/dates.ts) |
| RC10 | 일정 시간대 | 시차 정보 없는 자료의 마감 시각이 PC마다 변경됨 | 저장 엔진 기준인 UTC로 해석해 서울 시각으로 표시 | [dates.ts](../desktop/src/dates.ts) |
| RC11 | 학습 현황 | 공결 영상이 미완료와 기한 경과 항목에 남음 | 학습 필터와 시간표, 플래너, 과목별 현황에서 동일한 완료 기준 사용 | [eventFilters.ts](../desktop/src/eventFilters.ts) |
| RC12 | 플래너 | 해외 PC에서 한국 기준 같은 날의 마감 세 건이 서로 다른 날짜로 분리됨 | 예정일이 몰린 날짜를 서울 기준으로 집계 | [planningState.ts](../desktop/src/planningState.ts) |

## Interpreter의 파일 저장

[검사 파일](../tools/calix-interpreter/tests/writer-roundtrip.mjs)

| 번호 | 메뉴 | 수정 전 증상 | 변경 사항 | 구현 파일 |
|---|---|---|---|---|
| RC13 | Interpreter | 7번이나 0번부터 시작한 번호 목록을 1번으로 재설정 | 읽기와 편집, Markdown, DOCX, EPUB에서 시작 번호 유지 | [writer-model.js](../tools/calix-interpreter/web/writer-model.js) |
| RC14 | Interpreter | 빈 코드 블록이 사라지고 인접한 블록과 언어 표지가 합쳐짐 | 블록 경계와 언어를 개별 보존 | [writer-markdown.js](../tools/calix-interpreter/web/writer-markdown.js) |
| RC15 | Interpreter | 더 긴 닫기 기호 뒤 본문도 코드로 처리됨 | 동일한 기호로 길이를 늘려 닫은 경우도 정상 종료 | [writer-markdown.js](../tools/calix-interpreter/web/writer-markdown.js) |
| RC16 | Interpreter | 열이 하나인 표를 저장하고 열면 본문으로 바뀜 | 한 열짜리 표와 셀 내부의 세로줄 유지 | [writer-markdown.js](../tools/calix-interpreter/web/writer-markdown.js) |
| RC17 | Interpreter | 괄호가 든 링크와 밑줄이 든 제목이 깨짐 | 링크 대상과 표기 문구를 각각 보존 | [writer-markdown.js](../tools/calix-interpreter/web/writer-markdown.js) |
| RC18 | Interpreter | 백틱이 들어간 인라인 코드가 잘리거나 사라짐 | 본문보다 긴 구분자를 선택하고 가장자리 문자 보존 | [writer-output.js](../tools/calix-interpreter/web/writer-output.js) |
| RC19 | Interpreter | 일반 문단이 제목과 인용문, 번호 목록으로 변함 | 문단 앞의 문법 기호를 저장할 때 보호 | [writer-output.js](../tools/calix-interpreter/web/writer-output.js) |
| RC20 | Interpreter | 굵게와 기울임을 함께 적용한 텍스트의 서식이 풀림 | 두 서식을 동시에 보존 | [writer-markdown.js](../tools/calix-interpreter/web/writer-markdown.js) |
| RC21 | Interpreter | 할 일 목록을 편집해 저장하면 체크 상자가 문자로 바뀜 | 체크 여부를 Markdown 작업 목록 형식으로 저장 | [writer-output.js](../tools/calix-interpreter/web/writer-output.js) |
| RC22 | Interpreter | 강제 줄바꿈이 공백을 포함한 새 문단으로 나뉨 | 기존 문단 안의 줄바꿈으로 복원 | [writer-model.js](../tools/calix-interpreter/web/writer-model.js) |

## Interpreter의 입력과 전환

[검사 파일](../tools/calix-interpreter/tests/writer-input.mjs)

| 번호 | 메뉴 | 수정 전 증상 | 변경 사항 | 구현 파일 |
|---|---|---|---|---|
| RC23 | Interpreter | 문단 서식을 바꾸자마자 키를 누르면 본문 대신 메뉴가 조작됨 | 서식 변경이 끝나는 즉시 본문 선택과 입력 위치 복원 | [writer.js](../tools/calix-interpreter/web/writer.js) |
| RC24 | Interpreter | 원문 저장 후 서식 보기로 돌아오면 다시 편집 중 표시 | 화면 전환만으로 문서가 수정됐다고 판단하지 않도록 처리 | [writer.js](../tools/calix-interpreter/web/writer.js) |
| RC25 | Interpreter | 저장 대화상자가 늦게 닫히면 키보드 입력 위치가 사라짐 | 저장 직전 커서와 선택 구간 복원 | [writer.js](../tools/calix-interpreter/web/writer.js) |

## Memoria의 일괄 처리와 미디어

[검사 파일](../tools/calix-memoria/tests/test_preflight.py)

| 번호 | 메뉴 | 수정 전 증상 | 변경 사항 | 구현 파일 |
|---|---|---|---|---|
| RC26 | Memoria | 중첩 빈칸의 정답이 잘려 바깥쪽과 안쪽 모두 채점 오류 | 기존 Anki 엔진에서 카드 순서에 맞는 정답을 추출 | [mediafiles.py](../tools/calix-memoria/engine/mediafiles.py) |
| RC27 | Memoria | 노트를 수정하거나 일괄 치환할 때 마지막 빈칸까지 사라져도 저장됨 | 카드 생성에 필요한 빈칸 표기를 저장 전 검사해 원본 유지 | [bulk.py](../tools/calix-memoria/engine/bulk.py) |
| RC28 | Memoria | HTML 줄바꿈과 표의 셀 경계에서 단어가 붙음 | 블록 경계에 공백을 두고 글자 서식은 그대로 유지 | [mediafiles.py](../tools/calix-memoria/engine/mediafiles.py) |
| RC29 | Memoria | 기호 표기를 두 번 해석해 HTML 예문의 정답이 달라짐 | 문자 참조를 한 번만 해석 | [mediafiles.py](../tools/calix-memoria/engine/mediafiles.py) |
| RC30 | Memoria | 서식만 남은 뒷면을 역방향 연습에 출제하면 빈 문제 표시 | 뒷면에 표시할 내용이 없으면 기본 방향 유지 | [mediafiles.py](../tools/calix-memoria/engine/mediafiles.py) |
| RC31 | Memoria | 시험 연습을 섞으면 카드 검색 결과 순서까지 변경됨 | 선택 목록을 별도로 복사해 연습 순서만 섞음 | [library.py](../tools/calix-memoria/engine/library.py) |
| RC32 | Memoria | 중복 항목이 줄면 존재하지 않는 페이지에 머물러 목록이 비어 보임 | 남은 마지막 페이지로 이동 | [bulk.py](../tools/calix-memoria/engine/bulk.py) |
| RC33 | Memoria | 이동할 덱에 이미 있는 카드까지 변경 예상 수에 포함 | 실제로 덱을 바꾸는 카드만 계산하고 이동 | [library.py](../tools/calix-memoria/engine/library.py) |

## Scholar의 계산과 그래프

[검사 파일](../desktop/src/scholar/tests/preflight.test.ts)

| 번호 | 메뉴 | 수정 전 증상 | 변경 사항 | 구현 파일 |
|---|---|---|---|---|
| RC34 | Scholar 계산기 | 밑이 0인 로그에 숫자 0을 반환 | 유효하지 않은 밑을 거부 | [expressions.ts](../desktop/src/scholar/math/expressions.ts) |
| RC35 | Scholar 계산기 | 계산 가능한 조합 1024C512가 중간 곱셈에서 범위 초과 | 곱이 넘칠 때 나눗셈을 먼저 적용 | [expressions.ts](../desktop/src/scholar/math/expressions.ts) |
| RC36 | Scholar 삼각함수 | 0에 가까운 정상 각도에서 코시컨트와 코탄젠트를 거부 | 정의되지 않은 각도와 작은 유효 각도 구분 | [expressions.ts](../desktop/src/scholar/math/expressions.ts) |
| RC37 | Scholar 미분 | 음수에서 음의 정수 거듭제곱의 도함수가 계산되지 않음 | 상수 지수의 미분 결과인 0을 정리해 거듭제곱 미분 규칙 적용 | [expressions.ts](../desktop/src/scholar/math/expressions.ts) |
| RC38 | Scholar 미분 | 부호 함수의 불연속점에서 유한한 기울기 표시 | 간격을 줄여도 좌우 차가 유지되는지 확인 | [numeric.ts](../desktop/src/scholar/math/numeric.ts) |
| RC39 | Scholar 방정식 | 함숫값이 매우 작은 계단 함수에서 존재하지 않는 해를 반환 | 반복 중 잔차가 줄지 않는 지점 제외 | [numeric.ts](../desktop/src/scholar/math/numeric.ts) |
| RC40 | Scholar 통계 | 큰 양수와 음수 사이에 낀 작은 값이 합계와 평균에서 누락 | 덧셈 중 잃은 자릿수를 누적 보정 | [numeric.ts](../desktop/src/scholar/math/numeric.ts) |
| RC41 | Scholar 히스토그램 | 0.3과 같은 경곗값을 앞 구간에 잘못 분류 | 부동소수점 오차 범위 안의 경곗값만 보정 | [stats.ts](../desktop/src/scholar/statistics/stats.ts) |
| RC42 | Scholar 자료 입력 | 가수와 지수에 음수 기호를 함께 쓴 숫자를 거부 | 두 위치의 빼기 기호를 모두 인식 | [numeric.ts](../desktop/src/scholar/math/numeric.ts) |
| RC43 | Scholar 계산기 | 실수 모드에서 2ans 입력 시 복소수인 이전 결과의 허수부가 사라짐 | 수식에서 실제 이전 결과 참조를 판별해 경고 | [compute.ts](../desktop/src/scholar/calculator/compute.ts) |
| RC44 | Scholar 그래프 | 표시 가능한 큰 양 끝값 사이에서 눈금이 무한대로 계산됨 | 비율을 먼저 계산해 구간 안의 유한한 좌표 유지 | [numeric.ts](../desktop/src/scholar/math/numeric.ts) |

## 일정과 통합 검색

[검사 파일](../desktop/src/searchRegression.test.ts)

| 번호 | 메뉴 | 수정 전 증상 | 변경 사항 | 구현 파일 |
|---|---|---|---|---|
| RC45 | 일정 검색 | 오늘 시간이 지난 과제가 기한 지남 검색에서 제외됨 | 마감 시각까지 비교하고 날짜만 있는 일정은 당일 유지 | [agendaSearch.ts](../desktop/src/agendaSearch.ts) |
| RC46 | 통합 검색 | 따옴표로 감싼 날짜를 검색해도 날짜가 일치하는 다른 일정까지 표시 | 따옴표 검색은 제목과 과목명에서만 검색 | [agendaSearch.ts](../desktop/src/agendaSearch.ts) |
| RC47 | 일정 검색 | 완료 검색에 제목이 ‘미완료’인 열린 과제가 섞임 | 완료 조건을 먼저 적용하고 수동 완료와 출석 인정도 일관되게 처리 | [agendaSearch.ts](../desktop/src/agendaSearch.ts) |
| RC48 | 날짜 검색 | 06/12에 2006년 12월 31일이 검색됨 | 연도 끝자리와 월이 섞이지 않도록 날짜 필드 단위로 비교 | [quickFind.ts](../desktop/src/quickFind.ts) |

## 연구실 논문 가져오기

[검사 파일](../desktop/src/researchRegression.test.ts)

| 번호 | 메뉴 | 수정 전 증상 | 변경 사항 | 구현 파일 |
|---|---|---|---|---|
| RC49 | 연구실 논문 | 여러 링크 중 뒤에 있는 DOI와 arXiv PDF 주소를 인식하지 못함 | 발행처 링크와 논문 식별자를 확인해 저장하고 중복 판정에 사용 | [researchIO.ts](../desktop/src/researchIO.ts) |
| RC50 | 연구실 논문 | RIS의 AU와 A1을 함께 사용한 자료에서 일부 공동 저자가 사라짐 | 제1저자 필드를 순서대로 합치고 편집자는 분리 | [researchIO.ts](../desktop/src/researchIO.ts) |
| RC51 | 연구실 논문 | 제목이나 저자에 세로줄이 들어가면 다른 문헌까지 중복으로 폐기 | 제목, 저자, 연도 경계를 보존해 중복 비교 | [researchIO.ts](../desktop/src/researchIO.ts) |
| RC52 | 연구실 내보내기 | 한글 저자 목록과 전각 구분자를 통째로 한 저자처럼 내보냄 | RIS 및 BibTeX에 저자별로 나눠 기록하고 영문 성명 쉼표는 보존 | [researchIO.ts](../desktop/src/researchIO.ts) |
| RC53 | 연구실 저장 | RIS의 이어진 줄에 보이지 않는 문자가 있으면 저장 거부 | 첫 줄과 이어진 줄에 동일한 문자 규칙 적용 | [researchIO.ts](../desktop/src/researchIO.ts) |

## 모의고사 편집과 채점

[검사 파일](../desktop/src/practiceRegression.test.ts)

| 번호 | 메뉴 | 수정 전 증상 | 변경 사항 | 구현 파일 |
|---|---|---|---|---|
| RC54 | 모의고사 기준 | 영역별로 전환해도 숨겨진 이전 총점 기준으로 통과 여부 판정 | 전환 때 총점 기준을 해제하고 기존 영역별 기록은 영역 기준만 적용 | [practiceScore.ts](../desktop/src/practiceScore.ts) |
| RC55 | 모의고사 점수 | 59.999점이 60점으로 표시돼 기준 미달 판정과 모순 | 입력과 판정에 쓰는 소수 셋째 자리까지 표시 | [practiceScore.ts](../desktop/src/practiceScore.ts) |
| RC56 | 모의고사 답안 | 아라비아 문자권의 같은 답과 배점이 오답 또는 오류로 처리됨 | 숫자와 기호를 채점 과정에서 변환하고 입력 원문 보존 | [practiceScore.ts](../desktop/src/practiceScore.ts) |
| RC57 | 모의고사 평균 | 50점과 100점이 만점인 두 영역을 평균으로 계산하면 만점이 100점으로 표시됨 | 실제 평균 만점 75점을 표시하고 초과 입력 차단 | [practiceScore.ts](../desktop/src/practiceScore.ts) |
| RC58 | 모의고사 일부 응시 | 교시명에 이모지가 포함되면 시험 이름이 중간에서 깨져 저장 실패 | 문자 단위로 길이 제한 | [practiceModel.ts](../desktop/src/practiceModel.ts) |

## 모의고사 저장

[검사 파일](../tests/test_practice_preflight.py)

| 번호 | 메뉴 | 수정 전 증상 | 변경 사항 | 구현 파일 |
|---|---|---|---|---|
| RC59 | 모의고사 저장 | 0.3점과 0.6점 합산 시험에서 만점 0.9점 기록이 저장되지 않음 | 총점 상한을 저장 정밀도로 맞춰 검증 | [practice.py](../learning_calendar/practice.py) |
| RC60 | 모의고사 저장 | 스프레드시트의 여러 열에서 붙여 넣은 답과 배점이 저장되지 않음 | 표 구분자를 공백으로 통일하고 저장 및 재조회 확인 | [practice.py](../learning_calendar/practice.py) |
