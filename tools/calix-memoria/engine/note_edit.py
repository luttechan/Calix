"""Anki-native single-card moves and whole-note conversions."""
from __future__ import annotations

from contextlib import contextmanager

if __package__:
    from .decktools import stamp
    from .mediafiles import image_fields
    from .profiles import Problem, require
else:
    from decktools import stamp
    from mediafiles import image_fields
    from profiles import Problem, require


STALE = "카드나 노트 유형이 바뀌었습니다. 카드를 다시 여세요."


class Existing:
    def __init__(self, col, cid, target=None):
        self.col = col
        self.card = col.get_card(cid)
        self.note = note = self.card.note()
        self.deck = self.card.odid or self.card.did
        self.cards = sorted(note.cards(), key=lambda c: c.ord)
        self.version = stamp([cid, note.id, note.mid, note.keys(), note.fields, note.tags,
                              [(c.id, c.ord, c.did, c.odid, c.reps, c.mod) for c in self.cards]])
        self.model = col.models.get(target or note.mid)
        require(self.model, "노트 유형을 다시 선택하세요.")
        self.change = None
        self.mapping = list(range(len(note.fields)))
        self.masks = image_fields(col, note.note_type(), note.fields)
        if target and target != note.mid:
            self.prepare(target)

    def prepare(self, target):
        # Ask the installed Anki engine, including for custom and reordered types.
        info = self.col.models.change_notetype_info(
            old_notetype_id=self.note.mid, new_notetype_id=target)
        self.change = req = info.input
        req.note_ids.append(self.note.id)
        self.mapping = list(req.new_fields)
        masks = image_fields(self.col, self.model, [""] * len(self.mapping))
        if masks:
            # Never put arbitrary vocabulary in the two hidden graphics fields.
            if self.masks:
                masks["filename"] = self.masks["filename"]
                for role in ("shapes", "image", "header", "extra"):
                    self.bind(masks[role], self.masks[role])
            else:
                self.mapping = [-1] * len(self.mapping)
                for dest, src in zip([masks["header"], masks["extra"]], range(len(self.note.fields))):
                    self.mapping[dest] = src
        elif self.masks:
            # Prefer visible text over internal shape coordinates.
            order = [self.masks["header"], self.masks["extra"], self.masks["image"]]
            for pos, src in enumerate(order[:len(self.mapping)]):
                self.bind(pos, src)
        self.masks = masks
        # If a two-sided note becomes a single card, keep the card being edited.
        if not req.is_cloze and self.card.ord not in req.new_templates:
            unused = [i for i, old in enumerate(req.new_templates)
                      if old not in {c.ord for c in self.cards}]
            req.new_templates[unused[0] if unused else 0] = self.card.ord

    def bind(self, dest, src):
        if src in self.mapping:
            self.mapping[self.mapping.index(src)] = self.mapping[dest]
        self.mapping[dest] = src

    def form(self):
        values = self.note.fields
        fields = [dict(name=field["name"], value=values[old] if old >= 0 else "")
                  for field, old in zip(self.model["flds"], self.mapping)]
        return dict(id=str(self.card.id), nid=str(self.note.id), deck=str(self.deck),
                    deckName=self.col.decks.name(self.deck), filtered=bool(self.card.odid),
                    model=str(self.model["id"]), fields=fields, tags=" ".join(self.note.tags),
                    version=self.version, placement=True, cardCount=len(self.cards), masks=self.masks,
                    conversion=dict(mapping=self.mapping, schema=str(self.change.current_schema))
                    if self.change else None)

    def check_conversion(self, data, draft):
        req = self.change
        require(data.get("schema") == str(req.current_schema), STALE)
        mapping = data.get("mapping")
        require(isinstance(mapping, list) and len(mapping) == len(self.mapping)
                and all(type(n) is int and -1 <= n < len(self.note.fields) for n in mapping),
                "필드 연결을 확인하세요.")
        used = [n for n in mapping if n >= 0]
        require(len(used) == len(set(used)), "같은 필드를 두 번 연결할 수 없습니다.")
        if self.masks:
            for role in ("shapes", "image"):
                i = self.masks[role]
                require(mapping[i] == self.mapping[i], "이미지와 가림 영역은 변경할 수 없습니다.")
        req.new_fields[:] = mapping
        omitted = data.get("omittedDraft", [])
        require(isinstance(omitted, list) and len(omitted) <= len(self.note.fields)
                and all(type(n) is int and 0 <= n < len(self.note.fields) for n in omitted))
        lost = [name for i, (name, value) in enumerate(self.note.items())
                if (value or i in omitted) and i not in used]
        swap = []
        if req.is_cloze:
            # Anki maps cloze cards by ordinal, not by template name.
            ordinals = ({num - 1 for num in draft.cloze_numbers_in_fields() if num > 0}
                        if self.model["type"] else set(range(len(self.model["tmpls"]))))
            require(ordinals, "빈칸을 하나 이상 만드세요.")
            if self.card.ord not in ordinals:
                index = min(ordinals - {c.ord for c in self.cards} or ordinals)
                for c in self.cards:
                    if c.id == self.card.id:
                        c.ord = index
                        swap.append(c)
                    elif c.ord == index:
                        c.ord = self.card.ord
                        swap.append(c)
        else:
            ordinals = set(req.new_templates)
        removed = [c for c in self.cards if c.ord not in ordinals]
        require(not any(c.id == self.card.id for c in removed), STALE)
        if (lost or removed) and data.get("confirmLoss") is not True:
            items = []
            if lost:
                names = ", ".join(lost[:3]) + (" 외" if len(lost) > 3 else "")
                items.append(f"필드 {len(lost)}개({names})의 내용")
            if removed:
                items.append(f"다른 카드 {len(removed)}장과 해당 복습 기록")
            raise Problem("새 유형으로 바꾸면 다음 내용이 삭제됩니다. " + ", ".join(items), "confirmLoss")
        return swap, ordinals

    def save(self, data, deck, draft):
        col, note = self.col, self.note
        if self.change:
            swap, kept = self.check_conversion(data, draft)
        elif deck == self.deck and note.fields == draft.fields and note.tags == draft.tags:
            return note
        with grouped_edit(col):
            if self.change and swap:
                col.update_cards(swap)
            if deck != self.deck:
                col.set_deck([self.card.id], deck)
            if self.change:
                col.models.change_notetype_of_notes(self.change)
                note = col.get_note(note.id)
                require(note.mid == self.model["id"], STALE)
            if note.fields != draft.fields or note.tags != draft.tags:
                note.fields[:] = draft.fields
                note.tags = draft.tags
                col.update_note(note)
            if self.change and self.model["type"]:
                # Anki leaves obsolete cloze ordinals behind after a conversion.
                extra = [c.id for c in note.cards() if c.ord not in kept]
                if extra:
                    require(self.card.id not in extra, STALE)
                    col.remove_cards_and_orphaned_notes(extra)
            require(self.card.id in note.card_ids(), STALE)
            if deck != self.deck:
                require(col.get_card(self.card.id).did == deck, "덱을 옮기지 못했습니다.")
        return note


@contextmanager
def grouped_edit(col):
    """Only roll back writes belonging to this save, with the collection held."""
    anchor = col.add_custom_undo_entry("카드 수정")
    try:
        yield
        col.merge_undo_entries(anchor)
    except Exception:
        col.merge_undo_entries(anchor)
        col.undo()
        raise
