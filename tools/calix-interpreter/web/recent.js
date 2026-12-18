import { $, button, glyph, invoke } from "./ui.js";

import { incoming } from "./progress.js";
export async function recent(open, dialog, hint) {
  let data;
  try {
    data = await invoke("list_recent");
  } catch {
    return;
  }
  await incoming(open, new Set((data || []).map((x) => x.id)));
  const items = $("recent-items");
  items.replaceChildren();
  $("recent").hidden = !data?.length;
  for (const { id, name } of data || []) {
    const row = document.createElement("div");
    const reconnect = () => open("pick_pdf", {}, id);
    const link = button(
      name,
      async () => {
        const failed = await open("open_recent", { id }, id);
        if (
          failed &&
          (await dialog(
            "새 위치 지정",
            name + " 파일을 찾을 수 없습니다. 옮긴 파일을 선택하세요.",
            "파일 찾기",
          ))
        )
          await reconnect();
      },
      "recent-link",
      "file",
    );
    link.title = name;
    row.append(
      link,
      glyph("folder", "새 위치 지정", reconnect),
      glyph("x", "목록에서 제거", async () => {
        try {
          await invoke("remove_recent", { id });
          row.remove();
          $("recent").hidden = !items.children.length;
        } catch {
          hint("최근 문서에서 제거하지 못했습니다.");
        }
      }),
    );
    items.append(row);
  }
}
