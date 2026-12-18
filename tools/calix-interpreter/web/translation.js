import {
  $,
  button,
  copyText,
  define,
  el,
  fieldset,
  fitText,
  glyph,
  input,
  invoke,
  label,
  reason,
  row,
  select,
} from "./ui.js";

const languages = [
  ["KO", "한국어"],
  ["EN", "영어"],
  ["JA", "일본어"],
  ["ZH", "중국어"],
  ["DE", "독일어"],
  ["FR", "프랑스어"],
  ["ES", "스페인어"],
  ["IT", "이탈리아어"],
  ["RU", "러시아어"],
  ["PT", "포르투갈어"],
  ["NL", "네덜란드어"],
  ["PL", "폴란드어"],
  ["ID", "인도네시아어"],
  ["TR", "튀르키예어"],
  ["UK", "우크라이나어"],
  ["AR", "아랍어"],
];
const names = Object.fromEntries(languages);
const hosts = { free: "api-free.deepl.com", pro: "api.deepl.com" };
const labelFor = (s) => s.spans.map((m) => [m.page, m.from, m.to].join(":")).join("/");
export const modelName = () => {
  try {
    return localStorage.getItem("local-model") || "qwen3:4b";
  } catch {
    return "qwen3:4b";
  }
};
export function rememberModel(model) {
  try {
    localStorage.setItem("local-model", model.trim());
  } catch {}
}
export class Translation {
  constructor(ctx, desk) {
    this.ctx = ctx;
    this.desk = desk;
    this.accepted = new Set();
    this.serial = 0;
    desk.add("translate", "번역", "translate", (page) => this.build(page));
  }
  build(page) {
    const src = (this.source = define(el("textarea"), "source-text"));
    src.spellcheck = false;
    src.maxLength = 16000;
    src.placeholder = "본문을 선택하거나 원문을 입력하세요.";
    const output = (this.output = define(el("div", "translated"), "translation-result"));
    output.setAttribute("role", "region");
    output.setAttribute("aria-label", "번역문");
    output.tabIndex = 0;
    const source = (this.from = define(
      select([["", "자동 감지"], ...languages]),
      "source-language",
    ));
    source.ariaLabel = "원문 언어";
    const target = (this.to = define(select(languages, "KO"), "target-language"));
    target.ariaLabel = "번역 언어";
    const swap = glyph("swap", "언어 맞바꾸기", () => {
      const code = source.value || this.detected;
      if (!code || !names[code]) {
        this.ctx.hint("원문 언어를 선택하세요.");
        return;
      }
      if (output.textContent) src.value = output.textContent;
      source.value = target.value;
      target.value = code;
      this.invalidate();
      fitText(src);
    });
    const provider = (this.provider = define(
      select([
        ["free", "DeepL Free"],
        ["pro", "DeepL Pro"],
        ["local", "Ollama (이 PC)"],
      ]),
      "provider",
    ));
    const key = (this.key = define(input("이 창에서만 사용", "", "password"), "translation-key"));
    key.autocomplete = "new-password";
    key.maxLength = 512;
    const model = (this.model = define(input("설치된 모델", modelName()), "translation-model"));
    const credentials = label("API 키", key),
      local = label("로컬 모델", model);
    const details = el("details", "access");
    const title = el("summary");
    const form = fieldset();
    form.append(label("번역 서비스", provider), credentials, local);
    details.append(title, form);
    details.open = true;
    const locator = (this.locator = el("span", "source-locator"));
    const status = (this.status = define(el("p", "notice"), "translation-status"));
    status.setAttribute("role", "status");
    const send = (this.send = define(
      button("번역하기", () => this.run(), "primary", "translate"),
      "send-translation",
    ));
    const stop = (this.stop = define(
      button("취소", () => this.cancel(true)),
      "cancel-translation",
    ));
    stop.hidden = true;
    const languageTitle = (this.languageTitle = el("strong", "", "번역문"));
    const copy = (this.copy = button(
      "복사",
      () => copyText(output.textContent, this.ctx.hint),
      "quiet",
      "copy",
    ));
    copy.disabled = true;
    const setting = () => {
      const isLocal = provider.value === "local";
      credentials.hidden = isLocal;
      local.hidden = !isLocal;
      title.textContent = provider.selectedOptions[0]?.textContent || "번역 서비스";
      this.invalidate();
    };
    provider.onchange = setting;
    for (const node of [source, target, key, model]) node.oninput = () => this.invalidate();
    src.oninput = () => {
      this.invalidate();
      fitText(src);
    };
    const head = row(el("strong", "", "원문"), locator);
    const directions = row(source, swap, target);
    directions.classList.add("directions");
    const lower = row(languageTitle, copy);
    const resultActions = (this.actions = el("div", "row"));
    this.resultPane = el("section", "result-pane");
    this.resultPane.append(lower, output, resultActions);
    this.resultPane.hidden = true;
    const body = fieldset();
    body.append(directions, head, src, details, row(send, stop), status, this.resultPane);
    page.append(body);
    setting();
  }
  get active() {
    return this.desk.current === "translate";
  }
  onSelect(item) {
    if (!item || !this.source) return;
    const stamp = labelFor(item);
    if (stamp === this.stamp && this.item?.text === item.text) return;
    this.cancel();
    if (this.active) this.fill(item);
  }
  open(item) {
    this.desk.show("translate");
    if (item) this.fill(item);
    else if (
      !this.source.value &&
      this.ctx.view.tiles.get(this.ctx.view.current)?.node.dataset.text === "no"
    )
      this.status.textContent = "이 쪽은 이미지로 되어 있어 선택할 본문이 없습니다.";
  }
  fill(item) {
    this.invalidate();
    this.item = item;
    this.stamp = labelFor(item);
    this.source.value = item.text.slice(0, 16000);
    const first = item.spans[0].page,
      last = item.spans.at(-1).page;
    this.locator.textContent = this.ctx.view.flow
      ? this.ctx.view.label(first, item.spans[0].from)
      : first + (last !== first ? "–" + last : "") + "쪽";
    this.status.textContent =
      item.text.length > 16000 ? "처음 16,000자만 가져왔습니다. 전송할 부분을 확인하세요." : "";
    fitText(this.source);
    this.source.closest(".desk-page").scrollTop = 0;
  }
  invalidate() {
    this.cancel(false);
    this.output.textContent = "";
    this.copy.disabled = true;
    this.detected = null;
    this.status.textContent = "";
    this.send.lastChild.textContent = "번역하기";
    this.resultPane.hidden = true;
  }
  cancel(user = false) {
    this.serial++;
    const old = this.ticket;
    this.ticket = null;
    if (old) void invoke("cancel_language", { ticket: old }).catch(() => {});
    if (this.stop) {
      this.stop.hidden = true;
      this.send.disabled = false;
    }
    if (user) this.status.textContent = "번역을 취소했습니다.";
  }
  async run() {
    const { dialog, hint, info } = this.ctx;
    const text = this.source.value.trim();
    const provider = this.provider.value;
    const local = provider === "local";
    if (!text) {
      this.status.textContent = "번역할 문장을 선택하세요.";
      this.source.focus();
      return;
    }
    if (!local && !this.key.value.trim()) {
      this.key.closest("details").open = true;
      this.status.textContent = "DeepL API 키를 입력하거나 이 PC의 Ollama를 선택하세요.";
      this.key.focus();
      return;
    }
    if (this.from.value === this.to.value) {
      this.status.textContent = "번역할 언어를 바꾸세요.";
      return;
    }
    const serial = ++this.serial;
    const stamp = this.stamp;
    const id = info.id;
    if (!local && !this.accepted.has(provider)) {
      const body = el("div", "consent");
      body.append(
        el("strong", "", hosts[provider]),
        el(
          "p",
          "",
          "원문 칸의 텍스트와 언어 설정을 DeepL에 보냅니다. 파일과 경로, 메모는 보내지 않습니다.",
        ),
        el("p", "", text.length.toLocaleString() + "자 전송 예정"),
        el("blockquote", "", text),
      );
      if (!(await dialog("이 원문을 전송할까요?", body, "전송 후 번역")) || serial !== this.serial)
        return;
      this.accepted.add(provider);
    }
    if (local) rememberModel(this.model.value);
    const ticket = (this.ticket = id + "-" + crypto.randomUUID());
    this.send.disabled = true;
    this.stop.hidden = false;
    this.status.textContent = "번역 중";
    this.resultPane.hidden = true;
    const stillCurrent = () =>
      this.ticket === ticket && serial === this.serial && id === info.id && stamp === this.stamp;
    try {
      const result = await invoke("translate", {
        ticket,
        request: {
          text,
          provider,
          source: this.from.value,
          target: this.to.value,
          key: local ? "" : this.key.value.trim(),
          model: local ? this.model.value.trim() : "",
        },
      });
      if (!stillCurrent()) return;
      this.detected = result.source;
      this.languageTitle.textContent = names[this.to.value] + " 번역";
      this.status.textContent =
        !this.from.value && names[result.source] ? names[result.source] + " 감지" : "";
      this.output.textContent = result.text;
      this.resultPane.hidden = false;
      this.key.closest("details").open = false;
      this.copy.disabled = false;
      this.actions.replaceChildren();
      if (this.ctx.word && this.item)
        this.actions.append(
          button("단어장에 추가", () => this.ctx.word(this.item, result.text), "quiet", "book"),
        );
      this.resultPane.scrollIntoView({ block: "nearest" });
    } catch (e) {
      if (!stillCurrent()) return;
      this.status.textContent = reason(e, "번역 서비스에 연결하지 못했습니다.");
      this.send.lastChild.textContent = "다시 시도";
    } finally {
      if (stillCurrent()) {
        this.ticket = null;
        this.stop.hidden = true;
        this.send.disabled = false;
      }
    }
  }
}
