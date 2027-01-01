import { Arc, EmptyDesk } from "./DeskReadouts";
import { TermEditor } from "./SemesterSettings";
import { inProgram, programTerms, sortedTerms } from "./academicProgram";
import { semesterName, t, useLanguage } from "./i18n";
import { ChangedNumber } from "./ChangedNumber";
import { invalidateMenuReads, peekMenuRead, readMenu, rememberMenuRead } from "./menuReads";
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Download,
  Link2,
  Plus,
  Save,
  Search,
  Trash2,
  Undo2,
} from "lucide-react";
import { Modal, useAutoSave, useCalix } from "./App";
import { rpc } from "./bridge";
import {
  applyGradeSave,
  changeCount,
  gradeChanges,
  changedItems,
  createSheet,
  emptyGradeDrafts,
  newManualGrade,
  creditValue,
  gradeOptions,
  previewGrades,
  validateSheet,
  type GradeData,
  type GradeDraft,
  type GradeErrors,
  type GradeField,
  type GradeSheet,
} from "./gradeState";
import "./security-grades.css";

const EMPTY_ERRORS: GradeErrors[string] = {};
const collator = new Intl.Collator("ko", {
  numeric: true,
  sensitivity: "base",
});
const GradeRow = memo(function GradeRow({
  item,
  options,
  errors,
  changed,
  focus,
  saving,
  onField,
  onDelete,
}: {
  item: GradeDraft;
  options: string[];
  errors: GradeErrors[string];
  changed: boolean;
  focus: boolean;
  saving: boolean;
  onField: (id: string, key: GradeField, value: string | number) => void;
  onDelete: (id: string) => void;
}) {
  useLanguage();
  const field = (key: GradeField, value: string | number) =>
    onField(item.id, key, value);
  const error = (key: GradeField) =>
    errors[key] && (
      <span className="grade-field-error" id={`${item.id}-${key}-error`}>
        {t(errors[key])}
      </span>
    );
  const attrs = (key: GradeField) => ({
    "data-field": key,
    "aria-invalid": !!errors[key],
    "aria-describedby": errors[key] ? `${item.id}-${key}-error` : undefined,
  });
  return (
    <div
      className={`grade-row ${item.excluded ? "excluded" : ""} ${changed ? "modified" : ""}`}
      data-grade-id={item.id}
    >
      <label className="grade-course grade-field">
        <span className="grade-field-label">{t("과목")}</span>
        <span className="grade-course-input">
          {item.linked && <Link2 size={14} aria-label={t("Canvas 연결")} />}
          <input
            {...attrs("title")}
            aria-label={t("{0} 과목명", [item.title || t("새 과목")])}
            title={item.title}
            value={item.title}
            readOnly={item.linked}
            maxLength={200}
            autoFocus={focus}
            onChange={(event) => field("title", event.target.value)}
          />
        </span>
        {error("title")}
      </label>
      <label className="grade-field">
        <span className="grade-field-label">{t("학점")}</span>
        <input
          {...attrs("credits")}
          type="text"
          inputMode="decimal"
          maxLength={8}
          aria-label={t("{0} 학점", [item.title || t("새 과목")])}
          value={item.credits}
          onFocus={(event) => {
            if (creditValue(item.credits) === 0) event.currentTarget.select();
          }}
          onChange={(event) =>
            field(
              "credits",
              event.target.value.replace(",", ".").replace(/^0+(?=\d)/, ""),
            )
          }
        />
        {error("credits")}
      </label>
      <label className="grade-field">
        <span className="grade-field-label">{t("성적")}</span>
        <select
          {...attrs("grade")}
            dir={item.grade ? "ltr" : undefined}
          aria-label={t("{0} 성적", [item.title || t("새 과목")])}
          value={item.grade}
          onChange={(event) => field("grade", event.target.value)}
        >
          <option value="">{t("미입력")}</option>
          {item.grade && !options.includes(item.grade) && (
            <option value={item.grade}>{item.grade}{" "}{t("(미지원)")}</option>
          )}
          {options.map((grade) => (
            <option key={grade} dir="ltr">{grade}</option>
          ))}
        </select>
        {error("grade")}
      </label>
      <label className="grade-field">
        <span className="grade-field-label">{t("분류")}</span>
        <select
          {...attrs("category")}
          aria-label={t("{0} 분류", [item.title || t("새 과목")])}
          value={item.category}
          onChange={(event) => field("category", event.target.value)}
        >
          {["전공", "교양", "일반"].map((category) => (
            <option key={category} value={category}>{t(category)}</option>
          ))}
        </select>
        {error("category")}
      </label>
      <div className="grade-actions">
        <label className="grade-exclude">
          <input
            type="checkbox"
            checked={!!item.excluded}
            onChange={(event) =>
              field("excluded", Number(event.target.checked))
            }
          />{t("제외")}{" "}</label>
        {!item.linked && (
          <button
            type="button"
            className="icon-button"
            disabled={saving}
            title={t("과목 삭제")}
            aria-label={t("{0} 삭제", [item.title || t("새 과목")])}
            onClick={() => onDelete(item.id)}
          >
            <Trash2 size={16} />
          </button>
        )}
      </div>
    </div>
  );
});

export function GradesPage() {
  useLanguage();
  const { data, notify, leave, soundError } = useCalix();
  const [addingTerm, setAddingTerm] = useState(false);
  const [semester, setSemester] = useState(
      data.mainTerm || data.timetableTerms[0]?.name || "",
    ),
    [sheet, setSheet] = useState<GradeSheet | null>(() => {
      const cached = peekMenuRead<GradeData>("grades.read", { semester });
      return cached ? createSheet(cached) : null;
    }),
    [loading, setLoading] = useState(() => !sheet),
    [pending, setPending] = useState(false);
  const [error, setError] = useState(""),
    [errors, setErrors] = useState<GradeErrors>({}),
    [query, setQuery] = useState(""),
    [renaming, setRenaming] = useState(""),
    [focus, setFocus] = useState("");
  useEffect(() => {
    if (error) soundError();
  }, [error, soundError]);
  const [remove, setRemove] = useState<string | null>(null),
    [discard, setDiscard] = useState(false),
    [importIds, setImportIds] = useState<Set<number> | null>(null),
    [reset, setReset] = useState<"semester" | "all" | null>(null),
    [order, setOrder] = useState<string[]>([]),
    [sort, setSort] = useState<{
      field: "title" | "credits" | "grade" | "category";
      desc: boolean;
    } | null>(null);
  const latest = useRef<GradeSheet | null>(sheet),
    job = useRef<Promise<void> | null>(null),
    writingRows = useRef(false),
    request = useRef(0),
    mounted = useRef(true),
    form = useRef<HTMLFormElement>(null),
    saveRef = useRef<(silent?: boolean) => Promise<void>>(async () => {});
  const update = useCallback((next: GradeSheet | null) => {
    latest.current = next;
    setSheet(next);
  }, []);
  const { count, changed } = useMemo(() => {
    const result = sheet && gradeChanges(sheet);
    return { count: result?.count ?? 0, changed: new Set(result?.items.map(row => row.id)) };
  }, [sheet]);
  const courseStamp = useMemo(() => JSON.stringify([
    data.lastSync, data.mainTerm, data.coursesByTerm ?? data.courses,
  ]), [data.lastSync, data.mainTerm, data.coursesByTerm, data.courses]);
  const { catalog, termsByCourse } = useMemo(() => {
    const termsByCourse = new Map<number, string[]>();
    const courses = data.coursesByTerm ? Object.entries(data.coursesByTerm).flatMap(([name, entries]) => {
      if (!inProgram(data.mainTerm, name)) return [];
      for (const entry of entries) {
        const terms = termsByCourse.get(entry.id);
        if (!terms) termsByCourse.set(entry.id, [name]);
        else if (terms.at(-1) !== name) terms.push(name);
      }
      return entries;
    }) : data.courses;
    return { catalog: [...new Map(courses.map(course => [course.id, course])).values()], termsByCourse };
  }, [data.mainTerm, data.coursesByTerm, data.courses]);
  const importChoices = useMemo(() => {
    const ids = new Set(sheet?.items.map((item) => item.id));
    const names = new Set(
      sheet?.items
        .filter((item) => !item.id.startsWith("course:"))
        .map((item) => item.title.trim().replace(/\s+/g, " ").toLowerCase()),
    );
    return catalog.filter(
      (course) =>
        !ids.has(`course:${course.id}`) &&
        !names.has(course.name.trim().replace(/\s+/g, " ").toLowerCase()),
    );
  }, [catalog, sheet?.items]);
  const load = useCallback(
    async (term: string) => {
      const id = ++request.current;
      setLoading(!peekMenuRead("grades.read", { semester: term }) && latest.current?.base.semester !== term);
      setError("");
      try {
        const result = await readMenu<GradeData>("grades.read", { semester: term });
        if (
          mounted.current &&
          id === request.current &&
          !(
            latest.current?.base.semester === term &&
            changeCount(latest.current)
          )
        ) {
          update(createSheet(result));
          setRenaming("");
          setErrors({});
          setOrder([]);
          setSort(null);
        }
      } catch (reason) {
        if (mounted.current && id === request.current)
          setError((reason as Error).message);
      } finally {
        if (mounted.current && id === request.current) setLoading(false);
      }
    },
    [update],
  );
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      ++request.current;
    };
  }, []);
  useEffect(() => {
    if (programTerms(data).some((term) => term.name === semester)) return;
    const next = data.mainTerm || data.timetableTerms[0]?.name;
    if (next && next !== semester) setSemester(next);
  }, [data.mainTerm, data.timetableTerms, semester]);
  useEffect(() => {
    if (
      latest.current?.base.semester === semester &&
      changeCount(latest.current)
    )
      return;
    void load(semester);
    return () => {
      ++request.current;
    };
  }, [semester, courseStamp, load]);
  const focusField = (id: string, key: GradeField) => {
    setQuery("");
    requestAnimationFrame(() => {
      const rows =
        form.current?.querySelectorAll<HTMLElement>(".grade-row") ?? [];
      const row = [...rows].find((el) => el.dataset.gradeId === id);
      const input = row?.querySelector<HTMLElement>(`[data-field="${key}"]`);
      input?.focus({ preventScroll: true });
      (row ?? input)?.scrollIntoView({ block: "center", inline: "nearest" });
    });
  };
  const save = async (silent = false) => {
    if (job.current) return job.current;
    const current = latest.current;
    if (!current || !changeCount(current)) return;
    const invalid = validateSheet(current);
    setErrors(invalid);
    setError("");
    const first = Object.entries(invalid)[0];
    if (first) {
      focusField(first[0], Object.keys(first[1])[0] as GradeField);
      soundError();
      throw new Error("입력을 확인하세요.");
    }
    writingRows.current = true;
    setPending(true);
    const task = (async () => {
      try {
        const result = await rpc<GradeData>("grades.save_all", {
          semester: current.base.semester,
          revision: current.base.revision,
          scale: current.scale,
          items: changedItems(current).map((item) => ({
            ...item,
            credits: creditValue(item.credits),
            excluded: !!item.excluded,
          })),
          deleted: current.deleted
            .filter((item) =>
              current.base.items.some((base) => base.id === item.id),
            )
            .map((item) => item.id),
        });
        rememberMenuRead("grades.read", { semester: result.semester }, result);
        if (mounted.current) {
          const next = applyGradeSave(current, latest.current ?? current, result);
          update(next);
          setErrors({});
          setFocus("");
          if (!silent && !changeCount(next)) {
            if (!form.current?.contains(document.activeElement)) setRenaming("");
            notify("전체 저장됨");
          }
        }
      } catch (reason) {
        if (mounted.current) setError((reason as Error).message);
        throw reason;
      } finally {
        writingRows.current = false;
        job.current = null;
        if (mounted.current) setPending(false);
      }
    })();
    job.current = task;
    return task;
  };
  useAutoSave(async () => {
    const current = latest.current;
    if (!current || job.current || document.querySelector("dialog[open]") || current.deleted.length ||
        !changeCount(current) || Object.keys(validateSheet(current)).length) return;
    await save(true);
  });
  const flushGrades = async () => {
    // A navigation or semester change must also commit edits typed during a save.
    if (job.current) await job.current;
    const current = latest.current;
    if (mounted.current && current) {
      const blank = emptyGradeDrafts(current);
      if (blank.length) {
        update({ ...current, items: current.items.filter(item => !blank.includes(item)) });
        setErrors({});
      }
    }
    while (mounted.current && latest.current && changeCount(latest.current)) await save(true);
  };
  saveRef.current = silent => silent ? flushGrades() : save();
  const changeCourses = async (operation: "import" | "reset") => {
    if (job.current || !latest.current) return;
    if (operation === "import") {
      try {
        await flushGrades();
      } catch {
        setImportIds(null);
        return;
      }
    }
    const current = latest.current;
    if (!current || job.current) return;
    setPending(true);
    setError("");
    const task = (async () => {
      try {
        const result = await rpc<GradeData>(
          operation === "import" ? "grades.import_courses" : "grades.reset",
          {
            semester: current.base.semester,
            ...(operation === "import"
              ? { course_ids: [...(importIds ?? [])] }
              : {
                  scope: reset,
                  revision: current.base.revision,
                }),
          },
        );
        if (operation === "reset") invalidateMenuReads("grades.read");
        rememberMenuRead("grades.read", { semester: result.semester }, result);
        if (!mounted.current) return;
        update(createSheet(result));
        setErrors({});
        setQuery("");
        setOrder([]);
        setSort(null);
        setFocus("");
        if (operation === "import") {
          const existing = new Set(current.items.map((item) => item.id));
          const added = result.items.filter(
            (item) => !existing.has(item.id),
          ).length;
          notify(
            added
              ? t("과목 {0}개를 불러왔습니다.", [String(added)])
              : t("추가 가능한 과목 없음"),
          );
        } else notify("학점 기록을 초기화했습니다.");
      } catch (reason) {
        if (mounted.current) setError((reason as Error).message);
      } finally {
        job.current = null;
        if (mounted.current) {
          setPending(false);
          setImportIds(null);
          setReset(null);
        }
      }
    })();
    job.current = task;
    return task;
  };
  useEffect(() => {
    const guard = () => saveRef.current(true);
    leave.current = guard;
    const key = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s") {
        event.preventDefault();
        if (!document.querySelector("dialog[open]"))
          void saveRef.current().catch(() => {});
      }
    };
    const unload = (event: BeforeUnloadEvent) => {
      if (latest.current && changeCount(latest.current)) {
        event.preventDefault();
        event.returnValue = "";
      }
    };
    window.addEventListener("keydown", key);
    window.addEventListener("beforeunload", unload);
    return () => {
      if (leave.current === guard) leave.current = null;
      window.removeEventListener("keydown", key);
      window.removeEventListener("beforeunload", unload);
    };
  }, [leave, remove, discard]);
  const onField = useCallback(
    (id: string, key: GradeField, value: string | number) => {
      const current = latest.current;
      if (!current || (job.current && !writingRows.current)) return;
      // Keep the edited row mounted when a new title stops matching the active search.
      if (key === "title") setRenaming(id);
      update({
        ...current,
        items: current.items.map((item) =>
          item.id === id ? { ...item, [key]: value } : item,
        ),
      });
      setErrors((previous) => {
        if (!previous[id]?.[key]) return previous;
        const next = { ...previous, [id]: { ...previous[id] } };
        delete next[id][key];
        if (!Object.keys(next[id]).length) delete next[id];
        return next;
      });
    },
    [update],
  );
  const options = useMemo(
    () => (sheet ? gradeOptions(sheet.scale) : []),
    [sheet?.scale],
  );
  const summary = useMemo(() => (sheet ? previewGrades(sheet) : null), [sheet]);
  const ordered = useMemo(() => {
    const items = sheet?.items ?? [];
    if (!order.length) return items;
    // Newly added rows that are not in the saved sort order stay at the bottom.
    const byId = new Map(items.map(row => [row.id, row]));
    const sorted: typeof items = [];
    for (const id of order) {
      const row = byId.get(id);
      if (!row) continue;
      sorted.push(row);
      byId.delete(id);
    }
    return sorted.concat([...byId.values()]);
  }, [sheet?.items, order]);
  const visible = useMemo(() => {
    const key = query.trim().toLocaleLowerCase();
    return key ? ordered.filter(item => item.id === renaming ||
      item.title.toLocaleLowerCase().includes(key)) : ordered;
  }, [ordered, query, renaming]);
  const sortBy = (field: NonNullable<typeof sort>["field"]) => {
    if (!sheet) return;
    const desc = sort?.field === field ? !sort.desc : false;
    setSort({ field, desc });
    setOrder(
      [...sheet.items]
        .sort((a, b) => {
          const result =
            field === "credits"
              ? (creditValue(a.credits) ?? -1) - (creditValue(b.credits) ?? -1)
              : collator.compare(String(a[field]), String(b[field]));
          return desc ? -result : result;
        })
        .map((item) => item.id),
    );
  };
  return (
    <>
    <PageHeading title={t("학점 계산기")}>
      <button type="button" aria-haspopup="dialog" disabled={pending || loading}
        onClick={() => void flushGrades().then(() => { if (mounted.current) setAddingTerm(true); })
          .catch((e: Error) => notify(e.message, true))}>
        <Plus size={16} aria-hidden/>{t(data.timetableConfigured ? "학기 추가" : "메인 학기 설정")}
      </button>
    </PageHeading>
    {addingTerm && <TermEditor setup={!data.timetableConfigured} onClose={() => setAddingTerm(false)}
      onSaved={name => {
        setAddingTerm(false);
        update(null);
        setSemester(name);
        setQuery("");
        setErrors({});
        setOrder([]);
        if (name === semester) void load(name);
      }}/>}
    <section className="grades-page">
      <div className="grades-toolbar">
        <label>{t("학기")}{" "}<select
            aria-label={t("학기")}
            value={semester}
            disabled={pending}
            onChange={(event) => {
              const next = event.target.value;
              void flushGrades()
                .then(() => {
                  update(null);
                  setSemester(next);
                  setQuery("");
                  setErrors({});
                })
                .catch((reason) => notify(reason.message, true));
            }}
          >
            {sortedTerms(data).map((term) => (
              <option key={term.name} value={term.name}>{semesterName(term.name)}</option>
            ))}
          </select>
        </label>
        {sheet && (
          <label>{t("평점 기준")}{" "}<select
              aria-label={t("평점 기준")}
              value={sheet.scale}
              disabled={pending}
              onChange={(event) => {
                const next = { ...sheet, scale: event.target.value };
                update(next);
                setErrors((previous) =>
                  Object.keys(previous).length ? validateSheet(next) : previous,
                );
              }}
            >
              {["4.5", "4.3", "4.0"].map((scale) => (
                <option key={scale}>{scale}</option>
              ))}
            </select>
          </label>
        )}
        <div className="grade-toolbar-actions">
          <button
            type="button"
            className="button primary"
            disabled={!sheet || pending || !importChoices.length}
            onClick={() =>
              setImportIds(new Set(importChoices.filter(course =>
                (data.coursesByTerm?.[semester] ?? data.courses).some(entry => entry.id === course.id),
              ).map((course) => course.id)))
            }
          >
            <Download size={16} aria-hidden="true" />{" "}{t("과목 일괄 가져오기")}{" "}</button>
          <button
            className="button"
            type="button"
            data-add-course=""
            disabled={!sheet || pending}
            onClick={() => {
              if (!sheet) return;
              const blank = emptyGradeDrafts(sheet)[0];
              if (blank) {
                focusField(blank.id, "title");
                return;
              }
              const id = "manual:" + crypto.randomUUID().replaceAll("-", "");
              setQuery("");
              setOrder([]);
              setSort(null);
              setFocus(id);
              focusField(id, "title");
              update({
                ...sheet,
                items: [...sheet.items, newManualGrade(id)],
              });
            }}
          >
            <Plus size={16} />{t("과목 추가")}{" "}</button>
        </div>
      </div>
      {error && (
        <div className="grade-error-banner" role="alert">
          <span>{t(error)}</span>
          <button
            type="button"
            onClick={() => (count ? setDiscard(true) : void load(semester))}
          >{t("다시 불러오기")}{" "}</button>
        </div>
      )}
      {Object.keys(errors).length > 0 && (
        <div className="grade-error-banner" role="alert">
          <strong>{t("입력을 확인하세요.")}</strong>
          <ul>
            {Object.entries(errors).flatMap(([id, fields]) =>
              Object.entries(fields).map(([field, message]) => (
                <li key={id + field}>
                  <button
                    type="button"
                    onClick={() => focusField(id, field as GradeField)}
                  >
                    {sheet?.items.find((item) => item.id === id)?.title ||
                      t("새 과목")}
                    : {t(message)}
                  </button>
                </li>
              )),
            )}
          </ul>
        </div>
      )}
      {loading && !sheet && (
        <div className="empty" role="status" data-page-loading="true">{t("불러오는 중")}{" "}</div>
      )}
      {sheet && summary && (
        <>
          <div className="grade-summary" aria-label={t("학점 계산 결과")}>
            <article>
              <span>{t("평점평균")}</span>
              <Arc value={summary.gpa===null?null:Number(summary.gpa)} total={Number(sheet.scale)}/>
              <strong>
                  <ChangedNumber value={summary.gpa} />
                <small> / {sheet.scale}</small>
              </strong>
            </article>
            <article>
              <span>{t("취득 학점")}</span>
              <Arc value={summary.earned_credits} total={summary.registered_credits}/>
              <strong>
                  <ChangedNumber value={summary.earned_credits} />
                <small>{" "}{t("학점")}</small>
              </strong>
            </article>
            <article>
              <span>{t("평점 산입")}</span>
              <Arc value={summary.graded_credits} total={summary.registered_credits}/>
              <strong>
                  <ChangedNumber value={summary.graded_credits} />
                <small>{" "}{t("학점")}</small>
              </strong>
            </article>
            <article>
              <span>{t("성적 미입력")}</span>
              <Arc value={summary.pending} total={sheet.items.filter(row=>!row.excluded).length}/>
              <strong>
                  <ChangedNumber value={summary.pending} />
                <small>{" "}{t("과목")}</small>
              </strong>
            </article>
          </div>
          <p className="grade-policy">{t("P는 취득 학점에만 산입")}</p>
          <form
            id="grade-form"
            ref={form}
            className="grades-form"
            noValidate
            onSubmit={(event) => {
              event.preventDefault();
              void save().catch(() => {});
            }}
          >
            <div className="grade-search">
              <Search size={16} />
              <input
                type="search"
                aria-label={t("과목 검색")}
                placeholder={t("과목 검색")}
                value={query}
                onChange={(event) => {
                  setRenaming("");
                  setQuery(event.target.value);
                }}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    if (!event.nativeEvent.isComposing) setRenaming("");
                  }
                }}
              />
              <span role="status"><bdi>{visible.length}</bdi>{t("과목")}</span>
            </div>
            <fieldset disabled={pending && !writingRows.current} className="grade-edit-fields">
              <div className="grade-table">
                <div className="grade-table-head">
                  {(
                    [
                      ["title", "과목"],
                      ["credits", "학점"],
                      ["grade", "성적"],
                      ["category", "분류"],
                    ] as const
                  ).map(([field, label]) => (
                    <button
                      type="button"
                      key={field}
                      title={t("{0} 정렬", [t(label)])}
                      onClick={() => sortBy(field)}
                      aria-label={t("{0} {1} 정렬", [t(label), t(sort?.field === field && !sort.desc ? "내림차순" : "오름차순")])}
                    >
                      {t(label)}
                      {sort?.field === field &&
                        (sort.desc ? (
                          <ArrowDown size={12} />
                        ) : (
                          <ArrowUp size={12} />
                        ))}
                    </button>
                  ))}
                  <span>{t("관리")}</span>
                </div>
                {visible.map((item) => (
                  <GradeRow
                    key={item.id}
                    item={item}
                    options={options}
                    errors={errors[item.id] ?? EMPTY_ERRORS}
                    changed={changed.has(item.id)}
                    focus={focus === item.id}
                    saving={pending}
                    onField={onField}
                    onDelete={setRemove}
                  />
                ))}
                {!visible.length && (
                  <div className="empty">
                    <EmptyDesk/>
                    {sheet.items.length ? t("검색 결과 없음") : t("등록된 과목 없음")}
                  </div>
                )}
              </div>
            </fieldset>
          </form>
          <div className="grade-savebar" data-dirty={!!count || pending || undefined}>
            <span role="status">
              {pending ? t("저장 중") : count ? t("변경 {0}건", [String(count)]) : t("저장됨")}
            </span>
            {sheet.deleted.length > 0 && (
              <button
                type="button"
                disabled={pending}
                onClick={() => {
                  const item = sheet.deleted[sheet.deleted.length - 1];
                  update({
                    ...sheet,
                    items: [...sheet.items, item],
                    deleted: sheet.deleted.slice(0, -1),
                  });
                }}
              >
                <Undo2 size={16} />{t("삭제 취소")}{" "}</button>
            )}
            {count > 0 && (
              <button
                type="button"
                disabled={pending}
                onClick={() => setDiscard(true)}
              >{t("변경 취소")}{" "}</button>
            )}
            <button
              className="primary"
              type="submit"
              form="grade-form"
              disabled={pending || !count}
              title={t("전체 저장 (Ctrl+S)")}
            >
              <Save size={16} />
              {pending ? t("저장 중") : t("전체 저장")}
            </button>
          </div>
          <details className="grade-sources">
            <summary>{t("계산 기준")}</summary>
            <p>{t("평점 평균 = 과목별 (학점 × 평점)의 합 ÷ 평점 산입 학점")}{" "}</p>
            {(
              [
                ["grade45", "4.5 기준 / 부산외대"],
                ["grade43", "4.3 기준 / 연세대"],
                ["grade40", "4.0 기준 / UC Berkeley"],
              ] as const
            ).map(([page, label]) => (
              <button
                type="button"
                key={page}
                className="grade-source-link"
                onClick={() =>
                  void rpc("app.open", { page }).catch((reason) =>
                    notify(reason.message, true),
                  )
                }
              >
                {t(label)}
              </button>
            ))}
          </details>
          <div className="grade-reset-actions" aria-label={t("학점 기록 초기화")}>
            <button
              type="button"
              disabled={pending}
              onClick={() => setReset("semester")}
            >{t("학기 초기화")}{" "}</button>
            <button
              type="button"
              disabled={pending}
              onClick={() => setReset("all")}
            >{t("현재 과정 초기화")}{" "}</button>
          </div>
        </>
      )}
      {remove && (
        <Modal title={t("성적표에서 과목을 삭제할까요?")} onClose={() => setRemove(null)}>
          <p>{sheet?.items.find(item => item.id === remove)?.title.trim() || t("새 과목")}</p>
          <p className="muted">{t("저장 전까지 삭제를 취소할 수 있습니다.")}</p>
          <div className="dialog-actions">
            <button autoFocus type="button" onClick={() => setRemove(null)}>{t("취소")}{" "}</button>
            <button
              type="button"
              className="danger"
              onClick={() => {
                const current = latest.current,
                  item = current?.items.find((item) => item.id === remove);
                if (current && item && !item.linked) {
                  update({
                    ...current,
                    items: current.items.filter((row) => row.id !== remove),
                    deleted: [...current.deleted, item],
                  });
                  setErrors((previous) => {
                    const next = { ...previous };
                    delete next[remove];
                    return next;
                  });
                }
                setRemove(null);
              }}
            >{t("삭제")}{" "}</button>
          </div>
        </Modal>
      )}
      {discard && (
        <Modal
          title={t("변경 사항을 취소할까요?")}
          onClose={() => setDiscard(false)}
        >
          <div className="dialog-actions">
            <button type="button" onClick={() => setDiscard(false)}>{t("계속 입력")}{" "}</button>
            <button
              type="button"
              className="danger"
              onClick={() => {
                setDiscard(false);
                update(null);
                setQuery("");
                const term = programTerms(data).some(
                  (term) => term.name === semester,
                )
                  ? semester
                  : data.mainTerm;
                if (term !== semester) setSemester(term);
                else void load(term);
              }}
            >{t("변경 취소")}{" "}</button>
          </div>
        </Modal>
      )}
      {importIds && (
        <Modal
          title={t("과목 일괄 가져오기")}
          className="grade-import-dialog"
          onClose={() => {
            if (!pending) setImportIds(null);
          }}
        >
          <div className="grade-import-list" aria-label={t("Canvas 과목")}>
            {importChoices.map((course) => (
              <label key={course.id}>
                <input
                  type="checkbox"
                  checked={importIds.has(course.id)}
                  disabled={pending}
                  onChange={(event) => {
                    const next = new Set(importIds);
                    if (event.target.checked) next.add(course.id);
                    else next.delete(course.id);
                    setImportIds(next);
                  }}
                />
                <span>{course.name}</span>
                <small>{termsByCourse.get(course.id)?.map(name => semesterName(name)).join(", ")}</small>
              </label>
            ))}
          </div>
          <div className="dialog-actions">
            <button
              type="button"
              disabled={pending}
              onClick={() =>
                setImportIds(
                  importIds.size === importChoices.length
                    ? new Set()
                    : new Set(importChoices.map((course) => course.id)),
                )
              }
            >
              {importIds.size === importChoices.length
                ? t("전체 해제")
                : t("전체 선택")}
            </button>
            <span />
            <button
              type="button"
              disabled={pending}
              onClick={() => setImportIds(null)}
            >{t("취소")}{" "}</button>
            <button
              type="button"
              className="primary"
              disabled={!importIds.size || pending}
              onClick={() => void changeCourses("import")}
            >
              {importIds.size}{t("개 가져오기")}{" "}</button>
          </div>
        </Modal>
      )}
      {reset && (
        <Modal
          title={
            reset === "all" ? t("현재 과정 학점 초기화") : t("학기 학점 기록 초기화")
          }
          onClose={() => {
            if (!pending) setReset(null);
          }}
        >
          <p>
            {reset === "all" ? t("현재 과정의 모든 학기") : semesterName(semester)}{t("에 입력한 성적과 평점 기준을 초기화합니다.")}{" "}</p>
          <p className="muted">{t("자동 연동 과목은 성적만 초기화합니다.")} {t("되돌릴 수 없습니다.")}</p>
          <div className="dialog-actions grade-confirm-actions">
            <button
              type="button"
              disabled={pending}
              onClick={() => setReset(null)}
            >{t("취소")}{" "}</button>
            <button
              type="button"
              className="danger-button"
              disabled={pending}
              onClick={() => void changeCourses("reset")}
            >{t("초기화")}{" "}</button>
          </div>
        </Modal>
      )}
    </section>
    </>
  );
}
import { PageHeading } from "./PageHeading";
