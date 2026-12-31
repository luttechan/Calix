import type { Page } from "./types";
import { inlineText, type Language } from "./i18n";

export type GuideText = readonly [string, string, string, string, string];
export function phrase(text: GuideText, language: Language) {
  return inlineText(language, ...text);
}
export type GuideStep = {
  selector: string;
  text: GuideText;
  event: "click" | "input";
};
const tip = (selector: string, ...text: GuideText): GuideStep => ({selector, text, event: "click"});
const type = (selector: string, ...text: GuideText): GuideStep => ({selector, text, event: "input"});

export const archiveSteps = [
  tip(".orchard-rebuilding [data-archive=open]",
    "‘기록 속 과수원 열기’를 눌러 지난 과수원을 둘러보세요.", "Open the orchard from your records to revisit it.", "「記録の中の果樹園を開く」を押して、以前の果樹園を訪ねましょう。", "点击“打开记录中的果园”，重访过去的果园。", "點選「開啟紀錄中的果園」，重訪過去的果園。"),
  tip(".orchard-rebuilding [data-archive=map]",
    "‘지도’에서 다음 목적지를 확인하세요.", "Check the map for your next destination.", "「地図」で次の目的地を確認しましょう。", "点开“地图”，查看下一个目的地。", "點開「地圖」，查看下一個目的地。"),
] as const;

const eventSearch = type(".event-list-search input",
  "제목이나 과목 이름을 입력해 보세요.", "Type a title or course name.", "件名や科目名を入力してみましょう。", "输入标题或科目名称。", "輸入標題或科目名稱。");
const day = tip(".plan-day .date-field",
  "날짜를 눌러 지난 기록도 볼 수 있어요.", "Pick a date to see an earlier entry.", "日付を選ぶと過去の記録も確認できます。", "点击日期查看之前的记录。", "點選日期查看過去的紀錄。");
const projectSearch = type(".lab-record-tools input",
  "찾고 싶은 기록의 제목을 입력해 보세요.", "Enter the title of a record.", "記録のタイトルを入力してみましょう。", "输入要查找的记录标题。", "輸入要尋找的紀錄標題。");
const notes = tip(".lab-tabs [data-lab=linked-notes]",
  "서로 관련 있는 글은 ‘연결 노트’에서 묶을 수 있어요.", "Group related ideas in Linked notes.", "関連する内容はリンクノートにまとめられます。", "在关联笔记中整理相关内容。", "在連結筆記中整理相關內容。");
const goalFilter = tip(".plan-filters",
  "진행 중인 목표와 달성한 목표를 나눠 보세요.", "Switch between active and completed goals.", "進行中と達成済みの目標を切り替えましょう。", "切换查看进行中和已完成的目标。", "切換查看進行中和已達成的目標。");
const review = tip(".study-view-switch button:last-child",
  "공부한 시간은 ‘학습 기록’에서 확인하세요.", "See time spent studying in Study history.", "勉強した時間は学習履歴で確認できます。", "在学习记录中查看学习时长。", "在學習紀錄中查看學習時間。");
const history = tip(".exam-tabs button:last-child",
  "풀어 본 시험과 점수는 ‘응시 기록’에 모여요.", "See past exams and scores in your exam history.", "受験履歴で試験と点数を確認できます。", "在考试记录中查看考过的试卷和分数。", "在應試紀錄中查看考過的試卷和分數。");

// The tap is always the user's. Nothing in this plan simulates input, saves
// changes, starts a timer or consumes inventory. Targets are scoped per page.
export const menuSteps = {
  home: [
    tip(".workspace-search-trigger",
      "위쪽 검색창을 눌러 보세요. 메뉴와 일정을 한곳에서 찾을 수 있어요.", "Select the search bar to find menus and events.", "上の検索欄からメニューや予定を探してみましょう。", "点击上方搜索框，查找菜单和日程。", "點選上方搜尋列，尋找選單和行程。"),
    type(".workspace-search-field input",
      "‘시간표’를 입력해 보세요. 아래에 바로 가기가 떠요.", "Type “Timetable” to see a shortcut below.", "「時間割」と入力すると下に候補が出ます。", "输入“课程表”，下方会显示入口。", "輸入「課表」，下方會顯示捷徑。"),
  ],
  calendar: [
    tip(".calendar-navigation button:nth-of-type(2):enabled, .calendar-navigation button:first-child:enabled",
      "화살표를 눌러 다른 달로 이동해 보세요.", "Select an arrow to see another month.", "矢印で別の月を表示してみましょう。", "点击箭头切换月份。", "點選箭頭切換月份。"),
    tip(".calendar-navigation > button:last-child",
      "‘오늘’을 누르면 이번 달로 돌아와요.", "Select Today to return to this month.", "「今日」で今月に戻れます。", "点击今天回到本月。", "點選今天回到本月。"),
    tip(".month-grid .day-selected [data-calendar-add], .month-grid .day-cell:not(.outside) [data-calendar-add]",
      "날짜 숫자를 누르면 그날의 일정을 추가할 수 있어요.", "Select a date number to add an event for that day.", "日付の数字を押すと、その日に予定を追加できます。", "点击日期数字即可添加当天的日程。", "點選日期數字即可新增當天的行程。"),
  ],
  deadlines: [
    tip(".deadline-kinds button:nth-child(2)",
      "‘과제’를 눌러 제출할 과제만 모아 보세요.", "Choose Assignments to see just the work you owe.", "「課題」で未提出の課題だけを表示します。", "点击作业，只看待交的作业。", "點選作業，只看待交的作業。"),
    tip(".deadline-kinds button:first-child",
      "‘전체 유형’을 누르면 영상도 함께 보여요.", "Select all types to include videos again.", "すべての種類に戻すと動画も表示されます。", "选择全部类型，再次显示视频。", "選擇全部類型，再次顯示影片。"),
  ],
  timetable: [
    tip(".session-create",
      "수업을 하나씩 넣을 때는 ‘수업 추가’를 누르세요.", "Add a class to enter its time and room.", "「授業を追加」で時間や教室を入力します。", "点击添加课程，填写上课时间和教室。", "點選新增課程，填寫上課時間和教室。"),
    tip(".ep-entry",
      "수강신청 전에는 여기서 시간표를 여러 개 짜 볼 수 있어요.", "Try different timetables before you register.", "履修登録の前に複数の時間割を試せます。", "选课前可在这里试排多份课表。", "選課前可在這裡試排多份課表。"),
  ],
  checklist: [
    tip(".check-groups [role=group] button:nth-child(2)",
      "‘오늘’을 누르면 오늘이 기한인 일만 보여요.", "Select Today to see tasks due today.", "「今日」で今日が期限のタスクを確認しましょう。", "点击今天，查看今天到期的待办事项。", "點選今天，查看今天到期的待辦事項。"),
    tip(".check-groups [role=group] button:first-child",
      "기한이 없는 일까지 보려면 ‘전체’를 누르세요.", "Choose All to include tasks without a due date.", "期限のないタスクは「すべて」で見られます。", "选择全部，也能看到没有截止日期的任务。", "選擇全部，也能看到沒有期限的任務。"),
    tip(".page-heading-actions .primary",
      "새로 할 일은 이 버튼으로 추가해요.", "Add a new task here.", "新しいタスクはここから追加します。", "在这里添加待办事项。", "在這裡新增待辦事項。"),
  ],
  assignments: [
    tip(".event-status-filters button:nth-child(2)",
      "‘미완료’를 누르면 아직 끝내지 않은 과제만 보여요.", "Choose Incomplete to see unfinished assignments.", "「未完了」で残りの課題を表示します。", "选择未完成，查看还没做完的作业。", "選擇未完成，查看還沒做完的作業。"),
    eventSearch,
  ],
  videos: [
    tip(".event-status-filters button:nth-child(2)",
      "‘미완료’를 눌러 덜 본 강의를 찾아보세요.", "Select Incomplete to find videos left to watch.", "「未完了」で見終わっていない動画を探しましょう。", "点击未完成，查找还没看完的课程。", "點選未完成，尋找還沒看完的課程。"),
    eventSearch,
  ],
  courses: [
    type(".overview-tools input[type=search]",
      "과목 이름을 입력해 보세요. 수업별로 진도를 볼 수 있어요.", "Type a course name to see your progress.", "科目名を入力して進み具合を確認しましょう。", "输入科目名称查看进度。", "輸入科目名稱查看進度。"),
    tip(".overview-checkbox",
      "여기를 체크하면 할 일이 남은 과목만 보여요.", "Check this to show only courses with unfinished work.", "チェックすると未完了の項目がある科目だけ表示されます。", "勾选后只显示还有待办事项的课程。", "勾選後只顯示還有待辦事項的課程。"),
  ],
  study: [
    tip(".study-presets",
      "정해 둔 시간만큼 집중하려면 ‘뽀모도로’를, 공부한 시간을 재려면 ‘개인 학습’을 누르세요.", "Pick Pomodoro for timed rounds or Personal study to count up.", "時間を区切るならポモドーロ、経過時間を測るなら個人学習を選びます。", "番茄钟分段计时，个人学习从零开始计时。", "番茄鐘分段計時，個人學習從零開始計時。"),
    review,
  ],
  planner: [
    type(".plan-quick input",
      "오늘 할 일을 한 가지 적어 보세요. Enter를 누르면 저장돼요.", "Type a task for today. Press Enter to save it.", "今日の予定を入力しましょう。Enterで保存します。", "写下今天的任务，按 Enter 保存。", "寫下今天的任務，按 Enter 儲存。"),
    tip(".agenda-tools .date-field",
      "다른 날의 계획은 날짜를 눌러 확인하세요.", "Select a date to see that day’s plan.", "日付を押すと別の日の計画も見られます。", "点击日期查看其他天的计划。", "點選日期查看其他天的計畫。"),
  ],
  practice: [
    type(".exam-search input",
      "시험 이름을 입력해 보세요. 예를 들어 TOEIC을 검색할 수 있어요.", "Search for an exam, such as TOEIC.", "試験名を入力します。例えば TOEIC を検索できます。", "输入考试名称，如 TOEIC。", "輸入考試名稱，如 TOEIC。"),
    history,
  ],
  research: [
    tip(".lab-paper-actions button.primary",
      "읽을 논문이 있다면 ‘파일 추가’로 한 편씩 불러오세요.", "Use Add file to bring in a paper.", "「ファイルを追加」から論文を1本ずつ取り込めます。", "点击添加文件，导入一篇论文。", "點選新增檔案，匯入一篇論文。"),
    notes,
  ],
  orchard: [
    tip(".hud-switch button[data-hud=levels]",
      "‘성장 단계’를 눌러 과일이 어떻게 달라지는지 보세요.", "Select Growth stages to see how your fruit changes.", "成長段階を開いて果物の変化を見てみましょう。", "点击成长阶段，看看水果会变成什么样。", "點選成長階段，看看水果會變成什麼樣。"),
    tip(".hud-switch button[data-hud=care]",
      "‘돌보기’로 돌아가면 먹이나 물을 줄 수 있어요.", "Go back to Care to feed or water your fruit.", "お世話に戻ると、ごはんや水をあげられます。", "回到照料页面可以喂食或浇水。", "回到照顧頁面可以餵食或澆水。"),
  ],
  "orchard-home": [
    tip(".studio-tabs [data-panel=book]",
      "책 모양의 ‘도감’을 눌러 모은 아이템을 살펴보세요.", "Open the book to see your item collection.", "本のアイコンから集めたアイテムを確認できます。", "点击图鉴，查看收集的物品。", "點選圖鑑，查看收集的物品。"),
    tip(".studio-tabs [data-panel=studio]",
      "‘꾸미기’로 돌아가면 가구를 바꾸거나 옮길 수 있어요.", "Return to Decorate to change or move furniture.", "模様替えに戻ると家具の変更や移動ができます。", "回到装饰页面，可以更换或移动家具。", "回到佈置頁面，可以更換或移動家具。"),
  ],
  grades: [
    tip(".grades-toolbar > label:first-child, .grades-toolbar > label",
      "성적을 적을 학기가 맞는지 먼저 확인하세요.", "Check the semester before entering grades.", "成績を入力する前に学期を確認しましょう。", "先确认要录入成绩的学期。", "先確認要輸入成績的學期。"),
    tip(".grade-toolbar-actions [data-add-course]",
      "‘과목 추가’를 누르고 과목명, 학점, 성적을 적어 보세요.", "Use Add course to enter the name, credits and grade.", "科目の追加から科目名、単位数、成績を入力できます。", "点击添加科目，填写科目名、学分和成绩。", "點選新增科目，填寫科目名稱、學分和成績。"),
  ],
  attendance: [
    type(".learning-toolbar .search input",
      "수업 이름을 입력해 출결을 찾아보세요.", "Type a class name to find its attendance records.", "授業名で出欠を検索してみましょう。", "输入课程名称查找出勤记录。", "輸入課程名稱查找出缺勤紀錄。"),
    tip(".attendance-summary",
      "출석과 결석 횟수는 여기서 확인해요. 숫자가 있으면 눌러 보세요.", "This shows attendance totals. Select a nonzero count to see the dates.", "ここで出席と欠席の回数を確認できます。数字を押すと日付が表示されます。", "在这里查看出勤和缺勤次数，点击非零数字可查看日期。", "在這裡查看出席與缺席次數，點選非零數字可查看日期。"),
  ],
  diary: [
    tip(".journal-title",
      "여기에 일기 제목을 적어요. 먼저 입력칸을 눌러 보세요.", "Select the title field for your diary entry.", "日記のタイトル欄を押してみましょう。", "点击日记标题栏。", "點選日記標題欄。"),
    tip(".journal-editor",
      "본문은 여기에 적고 Ctrl + S로 저장하세요.", "Write here and press Ctrl + S to save.", "本文はここに書き、Ctrl + Sで保存します。", "在这里写正文，按 Ctrl + S 保存。", "在這裡寫內文，按 Ctrl + S 儲存。"),
  ],
  settings: [
    tip("#settings-tab-appearance",
      "‘화면’을 눌러 글자와 배경 설정을 찾아보세요.", "Open Appearance for text and background settings.", "画面設定で文字や背景の項目を探しましょう。", "打开显示设置，查看文字和背景选项。", "開啟顯示設定，查看文字和背景選項。"),
    tip(".settings-find",
      "설정 이름이 기억나지 않으면 ‘알림’처럼 한 단어로 찾아보세요.", "Search with just one word, like “sound”.", "「通知」などのキーワードでも検索できます。", "试着用“通知”等关键词搜索设置。", "試著用「通知」等關鍵字搜尋設定。"),
  ],
  "my-page": [
    tip(".my-page-links button:first-child",
      "‘나의 학습’에서 공부한 시간과 기록을 볼 수 있어요.", "Open My study to see study time and history.", "学習時間と記録はマイ学習から見られます。", "在我的学习中查看学习时间和记录。", "在我的學習中查看學習時間和紀錄。"),
    tip(".my-page-edit",
      "닉네임과 사진은 ‘프로필 편집’에서 바꿔요.", "Edit your profile to change your name and picture.", "プロフィール編集から名前や写真を変更できます。", "在编辑个人资料中修改昵称和照片。", "在編輯個人資料中修改暱稱和相片。"),
  ],
  enroll: [
    tip(".ep-variants",
      "A, B, C 중 하나를 골라 시간표를 따로 짜 보세요.", "Choose A, B or C to work on a separate timetable.", "A・B・Cから時間割の案を選んでみましょう。", "选择 A、B 或 C，分别试排课表。", "選擇 A、B 或 C，分別試排課表。"),
    tip(".ep-wizard",
      "학교 시간표 파일이 있다면 도우미에서 불러오세요.", "Use the assistant to import your school’s timetable file.", "大学の時間割ファイルをアシスタントで読み込めます。", "使用助手导入学校的课表文件。", "使用小幫手匯入學校的課表檔案。"),
  ],
  records: [
    type(".record-filter input",
      "과목 이름으로 공부한 기록을 찾아보세요.", "Find past sessions by subject.", "科目名で学習履歴を探しましょう。", "按科目名称查找学习记录。", "按科目名稱尋找學習紀錄。"),
    tip(".study-view-switch button:first-child",
      "타이머로 돌아가려면 ‘집중’을 누르세요.", "Select Focus to return to the timer.", "「集中」でタイマーに戻ります。", "点击专注返回计时器。", "點選專注返回計時器。"),
  ],
  "exam-log": [
    tip(".exam-section-heading .exam-group button:last-child",
      "이미 풀어 본 시험도 ‘기록 추가’로 점수를 남길 수 있어요.", "Add scores from exams you’ve already taken.", "以前受けた試験の点数も追加できます。", "在这里补记考过的试卷分数。", "在這裡補記考過的試卷分數。"),
    tip(".exam-tabs button:first-child",
      "새 시험을 고르려면 ‘시험 준비’로 돌아가세요.", "Go back to exam setup to choose another test.", "試験準備に戻って次の試験を選べます。", "返回考试准备，选择新的考试。", "返回考試準備，選擇新的考試。"),
  ],
  cloud: [
    tip(".cloud-panel input[name=email], .cloud-head .cloud-actions .primary, .cloud-head",
      "다른 PC에서도 같은 계정으로 로그인하면 기록을 동기화할 수 있어요.", "Use the same account on your other PC to sync records.", "他のPCでも同じアカウントでログインして記録を同期できます。", "在另一台电脑登录同一账号即可同步记录。", "在另一台電腦登入同一帳號即可同步紀錄。"),
  ],
  scholar: [
    tip(".navrail nav:first-of-type",
      "왼쪽에서 계산기나 그래프처럼 필요한 도구를 골라 보세요.", "Choose a tool on the left, such as the calculator or graph.", "左側で電卓やグラフなどのツールを選びましょう。", "在左侧选择计算器或图表等工具。", "在左側選擇計算機或圖表等工具。"),
    tip(".navrail nav:last-of-type button:nth-child(2)",
      "과목별 작업은 ‘프로젝트’에서 따로 관리할 수 있어요.", "Use Projects to separate work by subject.", "科目ごとの作業はプロジェクトで管理できます。", "在项目中按科目管理作业。", "在專案中按科目管理作業。"),
  ],
  memos: [
    type(".memo-search input",
      "메모에 적은 단어로 찾아보세요.", "Search for a word from a memo.", "メモに書いた言葉で検索できます。", "搜索备忘录中的词。", "搜尋備忘錄中的字詞。"),
    tip(".memo-add",
      "짧게 기억할 내용은 ‘메모 추가’로 적어 두세요.", "Use Add memo for a quick note.", "ちょっとした覚え書きはメモの追加から。", "点击添加备忘录，随手记下想法。", "點選新增備忘錄，隨手記下想法。"),
  ],
  goals: [
    goalFilter,
    tip(".plan-tools .primary",
      "‘목표 추가’에서 기간과 목표량을 정해요.", "Set a period and target when you add a goal.", "目標を追加して期間と目標量を決めます。", "添加目标时设置期限和目标量。", "新增目標時設定期限和目標量。"),
  ],
  daily: [
    tip(".moment-strip .day-weather:first-child",
      "오늘 날씨를 직접 고를 수 있어요.", "Choose today’s weather yourself.", "今日の天気を自分で選べます。", "手动选择今天的天气。", "手動選擇今天的天氣。"),
    day,
  ],
  nutrition: [
    day,
    tip(".diet-log .diet-row",
      "먹은 끼니를 누르고 음식과 양을 적어 보세요.", "Choose a meal to enter the food and portion.", "食事を選んで料理と量を入力できます。", "选择一餐，填写食物和分量。", "選擇一餐，填寫食物和份量。"),
  ],
  ledger: [
    tip(".ledger-tabs [data-tab=workPay]",
      "근무 시간을 입력하면 수당과 공제액을 계산할 수 있어요.", "Enter shifts to estimate pay after deductions.", "勤務時間から手取り額を試算できます。", "填入工时即可估算实发工资。", "填入工時即可估算實領薪資。"),
    tip(".ledger-tabs [data-tab=awards]",
      "장학금 신청과 서류 마감일은 달력에도 표시됩니다.", "Scholarship deadlines also appear in the calendar.", "奨学金の締切をカレンダーでも確認できます。", "奖学金截止日期也会显示在日历中。", "獎學金截止日期也會顯示在日曆中。"),
  ],
  workPay: [
    tip(".work-new-job",
      "근무지와 급여 조건을 등록하세요. 최저시급은 근무일에 맞춰 바뀝니다.", "Add a workplace and pay terms. The minimum rate follows each shift date.", "勤務先と給与条件を登録します。最低時給は勤務日に合わせます。", "添加工作地点和薪资条件。最低时薪按工作日期计算。", "新增工作地點和薪資條件。最低時薪按工作日期計算。"),
    tip(".work-add-shift",
      "근무일을 추가하세요. 달력에서 날짜를 우클릭해도 됩니다.", "Add shifts here or right-click a date on the calendar.", "ここで勤務を追加するか、カレンダーの日付を右クリックします。", "在这里添加班次，也可以右键单击日历日期。", "在這裡新增班次，也可以在日曆日期上按右鍵。"),
  ],
  insights: [
    tip(".plan-filters button:nth-child(2)",
      "‘학습 횟수’를 눌러 하루에 몇 번 공부했는지 확인하세요.", "Choose Sessions to see how often you studied each day.", "学習回数で日ごとの回数を確認できます。", "点击学习次数，查看每天学习了几次。", "點選學習次數，查看每天學習了幾次。"),
    tip(".plan-filters button:first-child",
      "‘집중 시간’으로 바꾸면 하루 공부량을 시간으로 볼 수 있어요.", "Switch to Focus time to compare daily study time.", "集中時間に切り替えると毎日の勉強時間がわかります。", "切换到专注时间，比较每天的学习时长。", "切換到專注時間，比較每天的學習時間。"),
  ],
  library: [
    tip(".plan-filters button:nth-child(2)",
      "‘읽는 중’을 누르면 읽다 만 책만 보여요.", "Select Reading to see books in progress.", "「読書中」で読みかけの本を表示します。", "点击在读，只看正在读的书。", "點選閱讀中，只看正在讀的書。"),
    tip(".plan-tools .primary",
      "책을 추가할 때 표지 사진도 함께 넣을 수 있어요.", "Add a book and a cover image here.", "本を追加するときに表紙も登録できます。", "添加书籍时也可以上传封面。", "新增書籍時也可以上傳封面。"),
  ],
  anki: [
    tip(".anki-review-header",
      "PC에서 Anki를 열고 여기서 연결하세요. 덱별로 남은 카드를 확인할 수 있어요.", "Open Anki on your PC and connect here to see cards due by deck.", "PCでAnkiを開いて接続すると、デッキごとの残り枚数を確認できます。", "在电脑上打开 Anki 并连接，查看各牌组剩余卡片。", "在電腦上開啟 Anki 並連線，查看各牌組剩餘卡片。"),
  ],
  manuscripts: [
    tip(".ms-header button.primary",
      "쓸 논문을 등록한 뒤 참고할 자료를 연결해 보세요.", "Add your manuscript, then link your references.", "執筆する論文を登録して参考文献を関連付けましょう。", "添加要写的论文，再关联参考文献。", "新增要寫的論文，再連結參考文獻。"),
  ],
  projects: [
    projectSearch,
    tip(".lab-shell > .lab-bar button.primary",
      "연구 과제별로 해야 할 일을 추가하세요.", "Add a task to a research project.", "研究課題ごとにタスクを追加できます。", "按研究项目添加待办事项。", "依研究專案新增待辦事項。"),
  ],
  "research-notes": [
    projectSearch,
    tip(".lab-shell > .lab-bar button.primary",
      "연구 중 떠오른 생각은 ‘노트 쓰기’에 적어 두세요.", "Write down a research idea in a new note.", "研究中のアイデアは新しいノートに書き留めましょう。", "点击写笔记，记下研究思路。", "點選撰寫筆記，記下研究想法。"),
  ],
  "linked-notes": [
    type(".kn-search input",
      "키워드로 노트를 검색해 보세요.", "Find a note by keyword.", "キーワードでノートを探しましょう。", "输入关键词查找笔记。", "輸入關鍵字尋找筆記。"),
    tip(".kn-toolbar .primary",
      "새 노트에 [[제목]]을 적으면 다른 노트와 연결돼요.", "Type [[title]] in a new note to link another note.", "新しいノートに[[タイトル]]と入力すると別のノートにリンクできます。", "在新笔记中输入[[标题]]即可关联其他笔记。", "在新筆記中輸入[[標題]]即可連結其他筆記。"),
  ],
  graduate: [
    tip(".lab-shell > .lab-bar button.primary, .lab-degree-title",
      "학위 과정과 논문 주제를 등록하는 곳이에요.", "Enter your degree program and thesis topic here.", "学位課程と論文のテーマを登録します。", "在这里登记学位课程和论文题目。", "在這裡登記學位課程和論文題目。"),
  ],
  "research-calendar": [
    tip(".lab-dates button[data-out=false], .lab-dates button",
      "날짜를 눌러 그날의 미팅과 할 일을 확인해 보세요.", "Select a day to see meetings and tasks.", "日付を押してミーティングやタスクを確認しましょう。", "点击日期查看会议和待办事项。", "點選日期查看會議和待辦事項。"),
    tip(".lab-day .lab-line .primary",
      "그날의 미팅을 추가하려면 여기를 누르세요.", "Add a meeting on the selected day here.", "選んだ日にミーティングを追加できます。", "在选定日期添加会议。", "在選定日期新增會議。"),
  ],
  "room-box": [
    tip(".home-treasure-odds summary",
      "상자를 열기 전에 어떤 아이템이 나올지 확률을 확인해 보세요.", "Check item chances before opening a chest.", "箱を開ける前にアイテムの出現確率を確認できます。", "开箱前先查看物品出现的概率。", "開箱前先查看物品出現的機率。"),
  ],
  "room-fusion": [
    tip(".fusion-tiers button",
      "등급을 고르면 만들 수 있는 세트가 보여요.", "Pick a tier to see available sets.", "ランクを選ぶと作れるセットを確認できます。", "选择等级查看可合成的套装。", "選擇等級查看可合成的套裝。"),
    tip(".fusion-sets button",
      "세트를 눌러 필요한 재료를 확인하세요.", "Select a set to check the materials you need.", "セットを押すと必要な素材がわかります。", "点击套装查看所需材料。", "點選套裝查看所需材料。"),
  ],
  "room-stars": [
    tip(".star-filters button:last-child",
      "‘재료함’에서 지금까지 모은 강화 재료를 확인해 보세요.", "Open Materials to see what you’ve gathered.", "素材入れで集めた強化素材を確認しましょう。", "打开材料箱查看收集的强化材料。", "開啟材料箱查看收集的強化材料。"),
    tip(".star-filters button:first-child",
      "‘강화’로 돌아가면 별을 올릴 아이템을 고를 수 있어요.", "Return to Upgrades to choose an item.", "強化に戻ってアイテムを選べます。", "返回强化界面选择物品。", "返回強化畫面選擇物品。"),
  ],
  "room-journal": [
    tip(".studio-flip",
      "화살표로 지역을 바꿔 가며 수집품을 확인하세요.", "Use the arrows to browse each region’s collectibles.", "矢印で地域を切り替えて収集品を確認できます。", "用箭头切换地区，查看收集品。", "用箭頭切換地區，查看收藏品。"),
  ],
  "orchard-gate": [
    tip(".orchard-content-gate .primary",
      "과수원을 켜면 공부할 때마다 과일을 키울 수 있어요.", "Enable the orchard to grow fruit as you study.", "果樹園を有効にすると勉強しながら果物を育てられます。", "开启果园，边学习边培育水果。", "開啟果園，邊學習邊培育水果。"),
  ],
} satisfies Record<Page, GuideStep[]> & Record<string, GuideStep[]>;

export type GuideId = keyof typeof menuSteps;
