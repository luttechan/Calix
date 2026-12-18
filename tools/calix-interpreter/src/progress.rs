//! Local PDF progress shared with Aurora's approved Vesper exchange.
//! No text, names, absolute paths or annotations are part of this record.
use super::*;
use serde::Deserialize;
use std::{
    collections::BTreeMap,
    time::{SystemTime, UNIX_EPOCH},
};
const STORE: &str = "reading-v1.json";
const INVALID: &str = "다른 기기에서 읽던 위치를 확인할 수 없습니다.";
const WRITE: &str = "기기 연동용 위치를 저장하지 못했습니다. 이 PC의 독서 기록은 따로 보관합니다.";
const LIMIT: usize = 2048;

#[derive(Debug, Clone, Eq, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(super) struct Point {
    page_index: u32,
    // Millionths, counted from the top edge of the visible page.
    offset: u32,
    updated_at: u64,
    aurora: u32,
    vesper: u32,
}
impl Point {
    fn valid(&self) -> bool {
        self.page_index < 20000
            && self.offset <= 1_000_000
            && (1..=32_503_680_000_000).contains(&self.updated_at)
            && self.aurora.max(self.vesper) > 0
            && self.aurora.max(self.vesper) <= 1_000_000_000
    }
    fn same(&self, other: &Point) -> bool {
        (self.page_index, self.offset) == (other.page_index, other.offset)
    }
    fn dominates(&self, other: &Point) -> bool {
        self.aurora >= other.aurora
            && self.vesper >= other.vesper
            && (self.aurora > other.aurora || self.vesper > other.vesper)
    }
}
type Book = BTreeMap<String, Vec<Point>>;
fn reduce(mut points: Vec<Point>) -> Outcome<Vec<Point>> {
    if points.iter().any(|p| !p.valid()) {
        return Err(INVALID);
    }
    // Edits that have seen the other version may replace it. Timestamps
    // only label alternatives, never arbitrate between two positions.
    let all = points.clone();
    points.retain(|p| !all.iter().any(|q| q.dominates(p)));
    points.sort_by_key(|p| (p.page_index, p.offset));
    let mut rows: Vec<Point> = vec![];
    for p in points {
        if let Some(last) = rows.last_mut().filter(|last| last.same(&p)) {
            last.aurora = last.aurora.max(p.aurora);
            last.vesper = last.vesper.max(p.vesper);
            last.updated_at = last.updated_at.max(p.updated_at);
        } else {
            rows.push(p);
        }
    }
    if rows.len() > 2 {
        return Err(INVALID);
    }
    rows.sort_by_key(|p| {
        (
            std::cmp::Reverse(p.aurora),
            p.vesper,
            p.page_index,
            p.offset,
        )
    });
    Ok(rows)
}
fn read(dir: &Path) -> Outcome<Book> {
    let mut f = match File::open(dir.join(STORE)) {
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => return Ok(Book::new()),
        Err(_) => return Err(INVALID),
        Ok(f) => f,
    };
    if f.metadata().map_err(|_| INVALID)?.len() > 1_048_576 {
        return Err(INVALID);
    }
    let mut bytes = vec![];
    f.read_to_end(&mut bytes).map_err(|_| INVALID)?;
    let items: Book = serde_json::from_slice(&bytes).map_err(|_| INVALID)?;
    if items.len() > LIMIT
        || items.iter().any(|(k, v)| {
            !recent::valid_key(k)
                || k.bytes().any(|c| c.is_ascii_uppercase())
                || v.is_empty()
                || v.len() > 2
                || v.iter().any(|p| !p.valid())
        })
    {
        return Err(INVALID);
    }
    Ok(items)
}
fn persist(dir: &Path, items: &Book) -> Outcome<()> {
    if items.len() > LIMIT {
        return Err("기기 연동 한도는 PDF 2,048개입니다.");
    }
    let bytes = serde_json::to_vec(items).map_err(|_| WRITE)?;
    recent::atomic(dir, STORE, &bytes).map_err(|_| WRITE)
}
#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(super) struct Change {
    base: Vec<Point>,
    page_index: u32,
    offset: u32,
    resolve: bool,
    forget: bool,
}

fn advance(rows: &[Point], change: Change, now: u64) -> Outcome<Vec<Point>> {
    let base = change.base;
    if base.len() > 2 || base.iter().any(|p| !p.valid()) {
        return Err(INVALID);
    }
    if change.forget {
        if base != rows {
            return Err("다른 기기의 위치가 도착했습니다. 확인 후 다시 지워 주세요.");
        }
        return Ok(vec![]);
    }
    if change.resolve
        && (base.as_slice() != rows
            || rows.len() != 2
            || !rows
                .iter()
                .any(|p| p.page_index == change.page_index && p.offset == change.offset))
    {
        return Err("읽던 위치가 바뀌었습니다. 두 위치를 다시 확인하세요.");
    }
    if !change.resolve && base.len() > 1 {
        return Ok(rows.to_vec());
    }
    if rows.is_empty() && !base.is_empty() {
        return Ok(vec![]);
    }
    // A newer incoming version may have arrived while this window was
    // offline. Build the revision on the version actually read in the UI.
    let mut p = Point {
        page_index: change.page_index,
        offset: change.offset,
        updated_at: now,
        aurora: base.iter().map(|e| e.aurora).max().unwrap_or(0) + 1,
        vesper: base.iter().map(|e| e.vesper).max().unwrap_or(0),
    };
    if !p.valid() {
        return Err(INVALID);
    }
    if !change.resolve && base.len() == 1 && base[0].same(&p) {
        return Ok(rows.to_vec());
    }
    if !change.resolve && rows != base.as_slice() && !rows.iter().any(|a| a.vesper > p.vesper) {
        // Two local windows of the same publication share a single author.
        p.aurora = rows
            .iter()
            .map(|r| r.aurora)
            .max()
            .unwrap_or(0)
            .max(p.aurora - 1)
            + 1;
    }
    let mut all = rows.to_vec();
    all.push(p);
    reduce(all)
}
fn change_at(dir: &Path, id: &str, change: Option<Change>) -> Outcome<Vec<Point>> {
    if !recent::valid_key(id) {
        return Err(INVALID);
    }
    let _guard = recent::lock(dir)?;
    let mut book = read(dir)?;
    let current = book.get(id).cloned().unwrap_or_default();
    let Some(update) = change else {
        return Ok(current);
    };
    let now = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_err(|_| WRITE)?
        .as_millis() as u64;
    let next = advance(&current, update, now)?;
    if next != current {
        if next.is_empty() {
            book.remove(id);
        } else {
            book.insert(id.into(), next.clone());
        }
        persist(dir, &book)?;
    }
    Ok(next)
}
#[tauri::command]
pub(super) async fn reading_position(
    state: State<'_, Library>,
    change: Option<Change>,
) -> Outcome<Vec<Point>> {
    let reader = Arc::clone(&state);
    tauri::async_runtime::spawn_blocking(move || {
        let id = {
            let handle = reader.current.lock().map_err(|_| INTERNAL)?;
            let doc = handle.as_ref().ok_or(INTERNAL)?;
            if format_of(&doc.path) != Some("pdf") {
                return Err(INVALID);
            }
            doc.id.clone()
        };
        change_at(&reader.library, &id, change)
    })
    .await
    .map_err(|_| INTERNAL)?
}
#[tauri::command]
pub(super) async fn reading_inbox(state: State<'_, Library>) -> Outcome<Book> {
    let reader = Arc::clone(&state);
    tauri::async_runtime::spawn_blocking(move || {
        let _guard = recent::lock(&reader.library)?;
        let mut items = read(&reader.library)?;
        items.retain(|_, rows| rows.iter().any(|r| r.vesper > 0));
        Ok(items)
    })
    .await
    .map_err(|_| INTERNAL)?
}
#[cfg(test)]
mod tests {
    use super::*;
    fn edit(base: Vec<Point>, n: u32, choose: bool) -> Change {
        Change {
            base,
            page_index: n,
            offset: 500000,
            resolve: choose,
            forget: false,
        }
    }
    #[test]
    fn offline_changes_keep_both_locations_until_user_picks() {
        let one = advance(&[], edit(vec![], 8, false), 100).unwrap();
        let mobile = Point {
            page_index: 3,
            offset: 500000,
            updated_at: 23,
            aurora: 1,
            vesper: 1,
        };
        let rows = advance(&[mobile], edit(one, 0, false), 101).unwrap();
        assert_eq!(
            rows.iter().map(|r| r.page_index).collect::<Vec<_>>(),
            vec![0, 3]
        );
        assert!(advance(&rows, edit(rows.clone(), 12, true), 120).is_err());
        let picked = advance(&rows, edit(rows.clone(), 3, true), 120).unwrap();
        assert_eq!((picked[0].aurora, picked[0].vesper), (3, 1));
        assert_eq!(
            reduce([rows.clone(), picked.clone()].concat()).unwrap(),
            picked
        );
        assert!(advance(&picked, edit(rows, 0, true), 122).is_err());
    }
    #[test]
    fn no_metadata_and_no_destructive_recovery() {
        let directory =
            std::env::temp_dir().join(format!("calix-v1-progress-{}", std::process::id()));
        std::fs::create_dir(&directory).unwrap();
        let id = "ab".repeat(32);
        let row = change_at(&directory, &id, Some(edit(vec![], 0, false))).unwrap();
        assert_eq!(change_at(&directory, &id, None).unwrap(), row);
        let key = directory.join(STORE);
        let data = std::fs::read_to_string(&key).unwrap();
        assert!(!data.contains("file") && !data.contains("name") && !data.contains("text"));
        std::fs::write(&key, b"broken").unwrap();
        assert!(change_at(&directory, &id, Some(edit(vec![], 10, false))).is_err());
        assert_eq!(std::fs::read(&key).unwrap(), b"broken");
        std::fs::remove_file(key).unwrap();
        std::fs::remove_file(directory.join(".lock")).unwrap();
        std::fs::remove_dir(directory).unwrap();
    }
}
