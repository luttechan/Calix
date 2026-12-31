export type EventItem = {
  key: string;
  course_id: number;
  course_name: string;
  kind: string;
  title: string;
  due_at: string | null;
  start_at?: string | null;
  completed: boolean;
  manually_completed?: boolean;
  source_completed?: boolean;
  url: string;
  note: string;
  type_id: number | null;
  type_name: string;
  type_color: string;
  manual: boolean;
  completion_verified: boolean;
  week: string;
  source_title: string;
  lms_data?: {
    attendance_status?: string;
    feedback_available?: boolean;
    rubric?: { title: string; text: string }[];
    status?: string;
    late?: boolean;
    grade?: string;
    submitted_at?: string;
    comments?: { text: string; author: string; created_at: string | null }[];
  };
};
export type Course = { id: number; name: string };
export type Session = {
  semester: string;
  title: string;
  is_online: number;
  id: number;
  course_id: number;
  day: number;
  start_time: string;
  end_time: string;
  professor: string;
  room: string;
  color: string;
};
export type Task = {
  id: string;
  section_id: number;
  source_key: string | null;
  title: string;
  due_at: string | null;
  category: string;
  role: string;
  professor: string;
  status_id: number;
  status_name: string;
  status_color: string;
  status_kind: string;
  note: string;
};
export type Summary = { id: string; date: string; title: string };
export type Journal = {
  date: string;
  title: string;
  body: string;
  html: string;
};
export type ReminderSettings = {
  enabled: boolean;
  startup: boolean;
  sync: boolean;
  urgent: boolean;
  urgent_minutes: number;
  urgent_unit?: "minutes" | "hours";
  general: boolean;
  general_days: number;
  assignments: boolean;
  videos: boolean;
  sound: boolean;
  track: string;
  sync_track?: string;
  volume: number;
};
export type ReminderPayload = {
  buddy?:string;
  language?: import("./i18n").Language;
  reduce_motion?: boolean;
  due_today?: boolean;
  title: string;
  message: string;
  urgent: boolean;
  theme: Preferences["theme"];
  glass: boolean;
  sound: string;
  volume: number;
  total: number;
  events: (Pick<
    EventItem,
    "key" | "title" | "course_name" | "due_at"
  > & { kind: EventItem["kind"] | "medicine"; urgent?: boolean })[];
};
export type PaletteColor = "canvas" | "surface" | "accent" | "muted";
export type ThemePalette = Partial<Record<PaletteColor, string>>;
export type ThemeId = "aurora" | "aurora-dawn" | "aurora-dusk" | "pink" | "sky" | "mint" | "purple" | "dark" | "peach" | "amber" | "olive" | "lavender";
export type Preferences = {
  attendance_visible: boolean;
  attendance_sync: boolean;
  anki_sync?: boolean;
  anki_auto_focus?: boolean;
  home_clock?: import("./clockThemes").ClockId;
  developer_mode: boolean;
  beta_updates?: boolean;
  reminders: ReminderSettings;
  theme: ThemeId;
  theme_palette?: ThemePalette;
  timetable_colors?: TimetableColors;
  glass: boolean;
  reduce_motion: boolean;
  autosave_minutes?: number;
  font_mode: string;
  language?: import("./i18n").Language;
  date_era?: import("./dateEra").DateEra;
  catholic: boolean;
  birthday: boolean;
  avatar: string;
  nickname: string;
  department?: string;
  graduation_year?: number | null;
  graduation_month?: number | null;
  greeting: string;
  onboarding_complete: boolean;
};
export type SecurityState = {
  configured: boolean;
  credential_mode?: "legacy" | CredentialMode;
  pin_supported?: boolean;
  recovery_question?: number | null;
  locked: boolean;
  policy: { main: boolean; timetable: boolean; grades: boolean; idle_minutes: number };
  unlocked: string[];
  retry_after: number;
};
export type CredentialMode = "pin4" | "pin6" | "password";
export type TimetableAppearance = {
  theme: number;
  mode: "auto" | "custom" | "manual";
  colors: Record<string, string>;
  slots: string[];
};
export type TimetableColors = {
  base: TimetableAppearance;
  terms: Record<string, TimetableAppearance>;
  presets: Record<string, TimetableAppearance>;
};
export type GraduationSnapshot = {
  nickname: string;
  department: string;
  graduated_on: string;
  first_record: string | null;
  first_use: string | null;
  focus_seconds: number;
  rest_seconds?: number | null;
  best_day: { day: string; seconds: number } | null;
  review_sessions: number;
  completed_assignments: number;
  first_assignment: string | null;
  first_timetable: string | null;
};
export type Graduation = { state: "available" } | {
  state: "unlocked" | "completed";
  scene: number;
  snapshot: GraduationSnapshot;
};
export type Snapshot = {
  legacyImport?: {
    offer: boolean;
    mode: "new" | "fresh" | "local" | "copy";
    transferable?: boolean;
    recovery?: boolean;
    cleanupPending?: boolean;
    locked: boolean;
    credential: "" | "legacy" | CredentialMode;
    error: boolean;
  } | null;
  accountSwitch?: boolean;
  guideScope?: string;
  plannerContext?: string;
  hasPractice?: boolean;
  clockStyle?: import("./clockStyle").ClockStyle;
  examStyle?: import("./clockStyle").ClockStyle;
  graduation?: Graduation | null;
  ganaReturn?: import("./ending/ganaReturn").ReturnView | null;
  security?: SecurityState;
  version: string;
  events: EventItem[];
  hiddenEvents?: EventItem[];
  courses: Course[];
  coursesByTerm?: Record<string, Course[]>;
  semesterArchives?: { name: string; savedAt: string }[];
  types: { id: number; name: string; color: string }[];
  sessions: Session[];
  timetableTerms: { name: string; offDays: number[] }[];
  mainTerm: string;
  otherProgramTerm?: string | null;
  timetableConfigured: boolean;
  sections: { id: number; name: string }[];
  statuses: { id: number; name: string; color: string; kind: string }[];
  tasks: Task[];
  offDays: number[];
  preferences: Preferences;
  lastSync: string;
  syncSummary: string;
  holidays: Record<string, string>;
  personalHolidays?: string[];
  specialDates: Record<string, string>;
  journals: Summary[];
  privateDiaryMigration?: boolean;
};
export type Page =
  | "deadlines"
  | "courses"
  | "grades"
  | "attendance"
  | "study"
  | "planner"
  | "practice"
  | "research"
  | "orchard"
  | "orchard-home"
  | "home"
  | "calendar"
  | "assignments"
  | "videos"
  | "timetable"
  | "checklist"
  | "diary"
  | "ledger"
  | "my-page"
  | "settings";
