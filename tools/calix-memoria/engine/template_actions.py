"""Only known card interactions, and only inside the isolated review frame."""
from __future__ import annotations

import hashlib
import re

# Compatibility signatures for the English, Japanese, Chinese, writing and
# iris templates. No note text or template bodies are bundled with the app.
KNOWN = frozenset({
    "dc590fccc01081f97892a0e74dba22796ad390bd5cad05a06e4783e8d831faa2",
    "a1a83d717e0dc10b973b6046316438a58d72c01a036292c9a9b21d19c8ff9d2b",
    "768ad2b839af8acd6c10597a60ef5b37c021cd78ff1c090cefbd418bbacc91a2",
    "072f0b343c2837aba4134a9eeae0ea84a20f9c21919e367b7a3d3b76fed62f54",
    "ee8bdac2331bee3949961222c7803dc7a975953fdef0c4c5bf46ed7f3f597342",
    "0d4c0cb59e16dba60644ffecf9af4a52a6964baf77eaf2e8759822a30c939e78",
    "03a4cfb3ae30b1050fbb59e407d94b6664a9b45721c75ee55e8de189ba6337e4",
    "352980910f3ce4393cc69e976ef092f6a4396801cf693d1c1c12da64eb3e0bb9",
    "3f949c71c77affc732bec8d190c0ba7a0db0e92980ee1e475284c25dd5633778",
    "a105ed2b97773e79377e5f0479debbe16fa4b4030608397d617c1b0a73bc00dd",
    "38d4c8c6eed73421e0d7d589980f0b61e34ff03caa0a6e8bcbe018c3b8650104",
    "5cb1fad7b58c03b6fbed0109c5615d3f9c3573fc8341bbbaf5aa77da6b6a4d16",
    "53fecce5d0356c06b794340de22a1fd4b510ad465713730cbe93e21f92c29ade",
    "28ccad80ddb610eb66c64bbaf59653c22e0f4d1d6f7516143bb25992f3de895a",
    "750a01a08b00ed5c6890a88b507d1723bec3c811be2d71f3d07d4f4b18cedae6",
    "1f7303842082717296c337152cba7cd50f3ccbc0e998c434d20d6ce5d79d11b1",
    "cf1adc7f05f2cd9048cba29484a06772fb9e44592d5892f1ce63ed57077595a8",
    "648f2d6c2f579d0fe1bd0ac4195e8701d5c0389dc58976922a88419dd3dbb86a",
    "0c5dacac09e1bdd8339e196fa09a0a7694ceba63a3c922f63eed305d3d08aa0f",
    "6a49ed3011ad06fdb09fe042836c75647f9122f9567dea88465c659069fb9c11",
    "98df45b03c5698a6be5ea47c6aca8481145080b8ad71cca3232dc7e8b3657cbf",
    "3f0e823f95244b8fae0aff1aa2ee3381d387746af2dfed6ce2a90e5710130608",
    "a1d061c911eb63202cbb9ea04701a9df7d41106ef36ef415a30880292c964afc",
    "2cbe165df82d5eebe56ed12fe0bbdc76750632470a569f4e1cc725ae97216f9c",
    "28dff6b7e8fdc0311d0ac46c9ed9feeba6e050070a99d30237d395575d62f1bb",
    "e482081db7a132049dafe5428addf576eb4af356d18ab54bcdd8340927c22a6c",
    "02464f0347163c85e99d11f71f5d2a1a365b71d12c078bb40c0918fa6b0a835e",
    "ebccf58e0977afb9275236c50b494e53af6a41052965454ff4a1c6cec7a08543",
    "2e1186911fcb9d0cb424185096c981f221432ceb020b1d774c406e9b474d477a",
    "955bbcb0eae8082c18b991b284a44671bd4af12f2b1ae73f904923f9fa71b8a3",
    "179eb8883cbdd23e14a050196511ee1efcb3be6f5c64feba096f54cfcbfc56c4",
    "eb24ed637322fc9a87c34b21f2f5ed9b98f2a5a48fddba8e40d561f85095daf1",
    "9cb4a5bbaaa9d05fae928127f48293b136eabefae3464fe63ac9dddd5c9c2912",
    "959581b624f33c141a4c59779d1ff5dc6a24bd73ac35c3e1ce88c0b06f546cd8",
    "12518112f0380e8d3faa3ada5c80722a4b1b91760d469190365b51cbf480c352",
    "37f4bd96738789ed4293ec11d9ebe231d455f98cdd7e399e50e71173a408e098",
    "d86b7cdfc2e1f80257e31fe798aab7444a6a5fde54bfec9c8f182ec8e8d33249",
})
KANJI = re.compile(r"""(?P<quote>['"])([\u3400-\u9fff\uf900-\ufaff\U00020000-\U000323af々])(?P=quote)""")


def signature(code):
    return hashlib.sha256(code.strip().replace("\r","").encode()).hexdigest()


def actions(soup):
    scripts = []
    missing = False
    for el in soup.find_all("script"):
        src = str(el.string or "")
        if el.get("type","").strip().lower() in {"application/json","text/plain","text/x-template"}:
            continue
        if el.has_attr("src") or not src.strip():
            missing |= el.has_attr("src")
            continue
        if "anki.imageOcclusion.setup()" in src:
            continue
        # The legacy writing template substitutes one ideograph into a quoted
        # literal. No interpolation, arbitrary string or escape is accepted.
        if signature(src) in KNOWN or (len(src) < 65536 and signature(KANJI.sub(
                lambda m: m[1]+"{{한자}}"+m[1], src)) in KNOWN):
            scripts.append(src)
        else:
            missing = True
    return scripts, missing
