"""Rebuild the offline Korean district lookup (release input only).

python -m pip install shapely==2.2.0
python desktop/tools/prepare_weather_districts.py /path/to/kr-original.geojson
Source and CC BY 4.0 attribution in THIRD_PARTY_NOTICES.md. No location is
sent to that repository. The app ships the resulting static index and rings.
"""
import argparse
import base64
import collections
import hashlib
import json
from pathlib import Path
import re

import shapely
from shapely.geometry import shape

SOURCE_SHA = "843ece3a0b3429742cd4a1b699cc13987a88b5e5401f382e7fdaaa194ea5e605"
SCALE = 100_000
SHORT = {
    "서울특별시": "서울", "부산광역시": "부산", "대구광역시": "대구", "대전광역시": "대전",
    "인천광역시": "인천", "세종특별자치시": "세종", "울산광역시": "울산", "경기도": "경기",
    "경상남도": "경남", "경상북도": "경북", "강원특별자치도": "강원", "전북특별자치도": "전북",
    "제주특별자치도": "제주", "충청남도": "충남", "충청북도": "충북", "전남광주통합특별시": "전남",
}


def polygons(geometry):
    if geometry.geom_type == "Polygon":
        yield geometry
    elif hasattr(geometry, "geoms"):
        for child in geometry.geoms:
            yield from polygons(child)


def encode(number, buf):
    while number >= 128:
        buf.append(128 | (number & 127))
        number >>= 7
    buf.append(number)


def encode_rings(geometry):
    # Even/odd fill handles municipal enclaves, holes and islands. Each ring
    # resets the delta origin, and gets its own fast rejection rectangle.
    result = bytearray()
    for poly in polygons(geometry):
        for ring in (poly.exterior, *poly.interiors):
            points = []
            for x, y in list(ring.coords)[:-1]:
                point = round(x * SCALE), round(y * SCALE)
                if not points or point != points[-1]:
                    points.append(point)
            if len(points) < 3:
                continue
            chunk = bytearray()
            cx = cy = 0
            for x, y in points:
                for v in (x-cx, y-cy):
                    encode(2*v if v >= 0 else -2*v-1, chunk)
                cx, cy = x, y
            xs, ys = zip(*points)
            for n in (min(xs), min(ys), max(xs), max(ys), len(chunk)):
                encode(n, result)
            result.extend(chunk)
    if not result:
        raise ValueError("Empty district")
    return base64.b64encode(result).decode("ascii")


def build(source, destination):
    data = source.read_bytes()
    if hashlib.sha256(data).hexdigest() != SOURCE_SHA:
        raise ValueError("Expected SGIS/admdongkor ver20261001. Review attribution before changing source.")
    groups = collections.defaultdict(list)
    names, words = {}, collections.defaultdict(set)
    for unit in json.loads(data)["features"]:
        props = unit["properties"]
        code, wide, local = props["sgg"], props["sidonm"], props["sggnm"]
        local = re.sub(r"시(?=.+구$)", "시 ", local, count=1)
        name = wide if wide == "세종특별자치시" else f"{wide} {local}"
        names[code] = name
        words[code].add(props["adm_nm"].split()[-1])
        short = SHORT[wide]
        if wide == "전남광주통합특별시" and local in ("동구", "남구", "북구", "서구", "광산구"):
            short = "광주"
        words[code].add(short + local.replace(" ", ""))
        geom = shape(unit["geometry"])
        groups[code].append(geom if geom.is_valid else shapely.make_valid(geom))
    codes = sorted(groups)
    assert len(codes) == len(set(names.values())) == 256
    index, rings, checks = [], [], []
    for code in codes:
        geo = shapely.union_all(groups[code])
        main = max(polygons(geo), key=lambda poly: poly.area)
        point = main.centroid
        if not main.covers(point):
            point = main.representative_point()
        index.append([names[code], " ".join(sorted(words[code])),
                      round(point.y, 1), round(point.x, 1)])
        rings.append([*(round(n*SCALE) for n in geo.bounds), encode_rings(geo)])
        interior = main.representative_point()
        checks.append([names[code], round(interior.y, 6), round(interior.x, 6)])
    (destination.parents[1] / "tests/weather-district-points.json").write_text(
        json.dumps(checks, ensure_ascii=False) + "\n", encoding="utf-8")
    for name, payload in (("weatherDistricts", index), ("weatherRings", rings)):
        output = destination / (name + ".json")
        output.write_text("[\n" + ",\n".join(json.dumps(r, ensure_ascii=False, separators=(",", ":"))
                          for r in payload) + "\n]\n", encoding="utf-8")
        print(output.name, output.stat().st_size, len(payload))


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("source", type=Path)
    build(parser.parse_args().source, Path(__file__).resolve().parents[1] / "src")
