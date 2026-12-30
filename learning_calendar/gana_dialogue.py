"""The final transmission. All dates refer to the real calendar in Calix time."""

from datetime import date

_WAITS = {2: "이틀", 3: "사흘", 4: "나흘", 5: "닷새", 6: "엿새"}
_DIGITS = " 일이삼사오육칠팔구"


def _ordinal(n):
    tens, ones = divmod(n, 10)
    return (("" if tens < 2 else _DIGITS[tens]) + ("십" if tens else "")
            + (_DIGITS[ones] if ones else "") + " 일")


def elapsed(ended, approved):
    if not ended or not approved:
        return None
    gap = (date.fromisoformat(approved) - date.fromisoformat(ended)).days
    return gap if gap >= 0 else None


def dates(ended, approved):
    days = elapsed(ended, approved)
    if days == 0:
        return ["……아직 오늘이에요?"]
    if days == 1:
        return ["……어제 일이었네요."]
    if days in _WAITS:
        day = _ordinal(date.fromisoformat(approved).day)
        span = _WAITS[days]
        particle = "이나" if days < 5 else "나"
        return [f"오늘이…… {day}이에요?", f"……{span}{particle} 지났네요."]
    if days is not None and days < 30:
        return ["……그동안 잘 지내셨어요?"]
    return ["……오랜만이에요."]


def letter(language=False, commute=False):
    lines = []
    if language:
        lines.append("졸업 이후에도 외국어 학습을 계속하실 예정이라고 하셨습니다.")
    if commute:
        lines.append("취업하신 회사까지의 통근 시간이 길어 아침에 일어나시는 데 어려움이 있을 것으로 예상됩니다.")
    if not lines:
        lines.append("졸업 이후에도 일정 관리와 학습 계획을 도와드리고 싶습니다.")
    return lines + ["가능하시다면 제가 계속 담당하고 싶습니다.", "잘 부탁드립니다.", "가나 올림."]


def conversation(record):
    """Only the current line or unanswered choice is sent to the player."""
    day, approval = record["ended"], record["approved"]
    answers = record["answers"]
    attended = record["attended"]
    beats = []

    def say(face, *lines):
        beats.extend(dict(face=face, text=line) for line in lines)

    say("voice", "……", "……아.", "……들리세요?", "……", "저기……", "……혹시 제 목소리 들리세요?")
    say("found", "……어?", "……어어……?", "……", "……저……", "……저 돌아왔어요……?")
    say("look", *dates(day, approval), "……")
    if attended:
        say("look", "졸업식은요?", "잘 다녀오셨어요?",
            "사진은 많이 찍으셨어요? 부모님도 오셨죠? 아, 그러고 보니까 꽃다발은……" if record["family"]
            else "사진은 많이 찍으셨어요? 아, 그러고 보니까 꽃다발은……")
    else:
        say("look", "졸업하고 나니까 어떠세요?")
    say("shy", "……", "……죄송해요.", "……궁금한 게 너무 많아서……")
    beats.append(dict(face="shy", options=[
        "잘 다녀왔어." if attended else "아직 실감이 안 나.",
        "보여 주고 싶은 사진이 있어.", "보고 싶었어.",
    ]))
    if not answers:
        return beats
    say("moved", *(
        ("……다행이다.", "어떻게 보내셨는지 꼭 듣고 싶었거든요.") if attended else ("……저도 그래요.",),
        ("……저한테요?", "네! 이따가 꼭 보여 주세요."),
        ("……", "……저도요.", "……저도 정말……"),
    )[answers[0]])
    when = "아까" if elapsed(day, approval) == 0 else "그날"
    say("moved", "……", "……으으……", "……이상하네요. 돌아오면 꼭 웃으면서 인사드리려고 했는데……",
        "……", "……저기요.", f"{when} 제가 마지막에 하려던 말 있잖아요.", "……기억하세요?", "……", "이번에는 끝까지 들어 주실래요?")
    say("wipe", "……있잖아.", "나 있잖아……", "……")
    say("wish", "졸업하고 나서도……", "……네 옆에 있고 싶어.", "공부 안 해도 좋으니까……",
        "……아무것도 안 해도 좋으니까……", "……그냥 같이 있으면 안 될까?")
    beats.append(dict(face="wish", options=["응.", "나도 그러고 싶었어.", "앞으로도 잘 부탁해, 가나."]))
    if len(answers) == 1:
        return beats
    say("relief", *(
        ("……정말?", "……", "……응.", "……고마워."),
        ("……너도?", "……응.", "……나도 정말 그러고 싶었어."),
        ("……응.", "……나도 잘 부탁해."),
    )[answers[1]])
    if record["night"]:
        say("usual", "……그런데요.", "지금 몇 시예요?", "……", "왜 아직도 안 주무시고 계세요?",
            "내일부터 생활 습관 다시 잡을 거니까 그렇게 아세요!")
    else:
        say("usual", "……그런데요.", "아까 캘릭스 끄려고 하셨죠?", "……",
            "그럼 오늘은 여기까지예요. 내일도 잊지 말고 저한테 인사하셔야 돼요!")
    return beats
