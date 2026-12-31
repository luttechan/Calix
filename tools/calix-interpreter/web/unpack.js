import { trn } from "./language-ui.js";
// A book is never mounted as HTML. Only bounded XML members of the package are
// expanded, in a worker. No archive path becomes a file or a network request.
import { unzipSync } from "./fflate.js";
const limit = 36 * 1024 * 1024;
const tooBig = trn("전자책 안의 본문이 너무 큽니다. 장을 나눠 다시 여세요.");
self.onmessage = ({ data: { kind, bytes } }) => {
  try {
    let count = 0,
      total = 0;
    const names = new Set();
    const documents = unzipSync(bytes, {
      filter(entry) {
        if (++count > 9000) throw Error(tooBig);
        const file = entry.name;
        const wanted =
          kind === "docx"
            ? file === "word/document.xml" || file === "[Content_Types].xml"
            : /(?:^mimetype$|\.(?:xml|opf|xhtml|htm|html)$)/i.test(file);
        if (!wanted) return false;
        if (
          !file ||
          file.length > 1800 ||
          file.includes("\\") ||
          file.includes("\0") ||
          file.split("/").some((s) => s === ".." || s === "." || s === "") ||
          names.has(file)
        )
          throw Error(trn("전자책의 내부 경로를 확인할 수 없습니다."));
        names.add(file);
        total += entry.originalSize;
        if (
          !Number.isSafeInteger(total) ||
          total > limit ||
          entry.originalSize > 18 * 1024 * 1024 ||
          entry.originalSize < 0
        )
          throw Error(tooBig);
        return true;
      },
    });
    const entries = Object.entries(documents);
    if (entries.reduce((n, [, item]) => n + item.length, 0) !== total) throw Error();
    self.postMessage(
      { entries },
      entries.map(([, item]) => item.buffer),
    );
  } catch (e) {
    self.postMessage({
      error:
        e.message === tooBig
          ? tooBig
          : trn("본문 추출 실패. 문서 형식과 암호 설정을 확인하세요."),
    });
  } finally {
    self.close();
  }
};
