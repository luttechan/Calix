"""BUFS undergraduate planning rules. See docs/bufs-academic.md.

Only numeric summaries and ungraded course codes enter a saved plan. No PDF,
file path or personal identifier is needed for planning or synchronization.
"""
import math
import re

BASE = "https://www.bufs.ac.kr/bbs/board.php?bo_table="
SOURCES = {k: BASE + name for k, name in {
    "handbook": "notice_aca&wr_id=1123", "bylaws": "reg_board2&wr_id=8",
    "program": "reg_board4&wr_id=154", "registration": "reg_board4&wr_id=58",
    "exams": "reg_board4&wr_id=57", "minors": "reg_board4&wr_id=28",
    "summer": "reg_board4&wr_id=56", "transfers": "reg_board4&wr_id=60",
    "early": "reg_board4&wr_id=53", "season": "notice_aca&wr_id=1164",
    "classes": "notice_aca&wr_id=1112",
}.items()}
FIELDS = set(("total general experience chapel growth psc civic leader service basic writing reading digital "
              "balance global career explore job major elective core advanced teaching second minor minor2 "
              "double double2 design micro free transfer").split())
CHECKS = set("primary double linked design startup service points language returning exempt term credit".split())
REPORT_CHECKS = {"primary", "double", "linked", "design", "startup", "service"}
SETTINGS = set(("cohort basis kind major need path mode enabled reports scores status quota previous "
                "gpa carry caution special seasonal repeated ocu").split())


def _check(valid):
    if not valid:
        raise ValueError("부산외대 학점사정 입력값을 확인하세요.")


def _num(value, cap=999, optional=False):
    if optional and value is None:
        return
    _check(type(value) in (int, float) and 0 <= value <= cap and round(value, 2) == value)


def _one(value, options):
    _check(isinstance(value, str) and value in options)


def _check_report(report):
    _check(isinstance(report, dict) and set(report) == {"term", "cells", "flags", "pending",
                                                       "pendingCredits", "unclassified"})
    _check(isinstance(report["term"], str) and re.fullmatch(r"20\d\d-[12]", report["term"]))
    cells = report["cells"]
    _check(isinstance(cells, dict) and {"total", "general", "major"} <= cells.keys() <= FIELDS)
    for row in cells.values():
        _check(isinstance(row, list) and len(row) == 3)
        _num(row[0], optional=True)
        _num(row[1])
        _num(row[2], optional=True)
    goal, have, short = cells["total"]
    _check(goal and short == round(max(0, goal - have), 2))
    _check(isinstance(report["flags"], dict) and report["flags"].keys() <= REPORT_CHECKS
           and all(isinstance(v, bool) for v in report["flags"].values()))
    pending = report["pending"]
    _check(isinstance(pending, list) and len(pending) <= 120 and
           all(isinstance(s, str) and re.fullmatch(r"[A-Z0-9_-]{3,18}", s) for s in pending)
           and len(set(pending)) == len(pending))
    _num(report["pendingCredits"])
    _check(isinstance(report["unclassified"], bool))
    return report["term"], goal, have, tuple(sorted(pending))


def validate(p):
    _check(isinstance(p, dict) and set(p) == SETTINGS)
    for k in ("cohort", "basis"):
        _check(type(p[k]) is int and 2016 <= p[k] <= 2026)
    _one(p["kind"], {"standard", "foreign", "overseas", "transfer", "fourth", "adult"})
    _one(p["path"], {"single", "minor", "double", "fusion", "micro", "exempt"})
    _one(p["quota"], {"normal", "linked", "teaching", "rotc", "dual", "gle"})
    _one(p["mode"], {"rules", "pdf"})
    _check(isinstance(p["major"], str) and len(p["major"]) <= 80
           and not any(ord(c) < 32 for c in p["major"]))
    for k in ("enabled", "carry", "caution"):
        _check(isinstance(p[k], bool))
    for k in ("seasonal", "repeated", "ocu"):
        _num(p[k])
    for k, n in (("previous", 99), ("special", 99), ("need", 150), ("gpa", 4.5)):
        _num(p[k], n, True)
    _check(isinstance(p["status"], dict) and p["status"].keys() <= CHECKS)
    for value in p["status"].values():
        _one(value, {"yes", "no", "exempt"})
    _check(isinstance(p["scores"], dict) and p["scores"].keys() <= FIELDS)
    for value in p["scores"].values():
        _num(value)
    _check(isinstance(p["reports"], dict) and p["reports"].keys() <= {str(i) for i in range(2021, 2027)})
    _check(len({_check_report(r) for r in p["reports"].values()}) <= 1)
    _check(p["mode"] != "pdf" or str(p["basis"]) in p["reports"])


def validate_course(row):
    _check(isinstance(row, dict) and set(row) == {"area", "bonus", "prior", "included"})
    _one(row["area"], FIELDS - {"total", "transfer"})
    _one(row["bonus"], {"normal", "ocu", "service", "counsel", "intern"})
    _one(row["prior"], {"", "A+", "A", "B+", "B", "C+", "C", "D+", "D", "F", "P", "NP"})
    _check(isinstance(row["included"], bool))


def application_limit(p, term, selected):
    """Check actual selected sections on the engine, independently of UI state."""
    def flagged(k):
        return [c for c in selected if c.get("school", {}).get("bonus") == k]

    def count(rows):
        return round(sum(c["credits"] for c in rows), 2)

    if p["cohort"] >= 2019:
        repeated = count([c for c in selected if c["retake"]])
        if repeated > 6 or round(p["repeated"] + repeated, 2) > 24:
            raise ValueError("재수강 학점 한도를 초과했습니다.")
    if any(c["retake"] and c.get("school", {}).get("prior") in {"A+", "A", "B+", "B", "P"}
           for c in selected):
        raise ValueError("재수강 성적 기준 초과")
    ocu = flagged("ocu")
    if len(ocu) > 2 or round(p["ocu"] + count(ocu), 2) > 24:
        raise ValueError("OCU 신청 한도를 초과했습니다.")
    if "계절학기" in term:
        return max(0, min(6, round(24 - p["seasonal"], 2)))
    if p["special"] is not None:
        return p["special"]
    prior = p["cohort"] <= 2022
    if p["quota"] == "dual":
        return 27
    if p["quota"] == "gle" and prior:
        return 24
    base = 21 if p["kind"] == "adult" else 19 if prior else 18
    carry = 0
    if prior and p["carry"] and p["previous"] is not None:
        carry = math.floor(min(3, max(0, 19 - p["previous"])) * 2) / 2
    extra = 3 if (p["gpa"] or 0) >= 4 or p["quota"] in ("linked", "teaching") else (
        2 if p["quota"] == "rotc" else 0)
    restore = any(c.get("code", "").strip().upper() in {"GS1401", "GS1402"} for c in selected)
    base = base - (0 if restore else 2) if p["caution"] else base + max(carry, extra)
    counsel = 0 if prior else min(.5, max((c["credits"] for c in flagged("counsel")), default=0))
    return round(base + min(3, count(ocu)) + min(1, count(flagged("service"))) +
                 min(3, count(flagged("intern"))) + counsel, 2)
