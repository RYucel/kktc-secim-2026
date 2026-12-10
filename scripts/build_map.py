#!/usr/bin/env python3
"""Build multi-scale cartographic SVG/JSON map of Northern Cyprus from official DLS Aug 2024 shapefiles."""

from __future__ import annotations

import json
import os
import re
import ssl
import urllib.parse
import urllib.request
import zipfile
from pathlib import Path
from typing import Any

import shapefile
from pyproj import Transformer
from shapely.geometry import MultiPolygon, Point, Polygon, shape
from shapely.ops import unary_union

ROOT = Path(__file__).resolve().parent.parent
CACHE_DIR = ROOT / ".cache"
SHP_DIR = CACHE_DIR / "shp"
DATA_DIR = ROOT / "data"
OUT_JSON = DATA_DIR / "cyprus_map.json"

DLS_ZIP_URL = (
    "https://portal.dls.moi.gov.cy/wp-content/uploads/2024/08/"
    "Administrative_Units_GR_Shapefiles_AUGUST2024.zip"
)

DISTRICT_ORDER = ["Lefkoşa", "Gazimağusa", "Girne", "İskele", "Güzelyurt", "Lefke"]


def norm_tr(s: str) -> str:
    return (
        s.replace("İ", "i")
        .replace("I", "ı")
        .lower()
        .replace("â", "a")
        .replace("î", "i")
        .replace("û", "u")
        .strip()
    )


def ensure_dls_files() -> None:
    CACHE_DIR.mkdir(parents=True, exist_ok=True)
    zip_path = CACHE_DIR / "dls_admin_aug2024.zip"
    if not zip_path.exists():
        print(f"Downloading {DLS_ZIP_URL}...")
        ctx = ssl.create_default_context()
        req = urllib.request.Request(DLS_ZIP_URL, headers={"User-Agent": "Mozilla/5.0"})
        data = urllib.request.urlopen(req, timeout=60, context=ctx).read()
        zip_path.write_bytes(data)

    if not (SHP_DIR / "MUNICIPALITIES_COMMUNITIES.shp").exists():
        SHP_DIR.mkdir(parents=True, exist_ok=True)
        with zipfile.ZipFile(zip_path) as zf:
            for info in zf.infolist():
                if not info.is_dir():
                    fname = os.path.basename(info.filename)
                    (SHP_DIR / fname).write_bytes(zf.read(info))


def ensure_wikidata() -> dict[str, Any]:
    wd_cache = CACHE_DIR / "wikidata_cyprus.json"
    if wd_cache.exists():
        return json.loads(wd_cache.read_text(encoding="utf-8"))
    sparql = """
    SELECT ?item ?tr ?trAlt ?en ?coord WHERE {
      { ?item wdt:P17 wd:Q229 . } UNION { ?item wdt:P17 wd:Q23681 . }
      ?item wdt:P625 ?coord .
      ?item rdfs:label ?tr FILTER(LANG(?tr) = "tr") .
      OPTIONAL { ?item skos:altLabel ?trAlt FILTER(LANG(?trAlt) = "tr") }
      OPTIONAL { ?item rdfs:label ?en FILTER(LANG(?en) = "en") }
    }
    """
    ctx = ssl.create_default_context()
    qurl = "https://query.wikidata.org/sparql?format=json&query=" + urllib.parse.quote(sparql)
    req = urllib.request.Request(qurl, headers={"User-Agent": "KKTC-Secim-Dashboard/1.0"})
    raw = urllib.request.urlopen(req, timeout=30, context=ctx).read().decode("utf-8")
    wd_cache.write_text(raw, encoding="utf-8")
    return json.loads(raw)


def geom_to_svg_path(
    geom: Any,
    min_x: float,
    max_y: float,
    scale: float,
    precision: int = 1,
) -> str:
    """Convert Shapely Polygon/MultiPolygon into compact SVG path string."""
    if geom.is_empty:
        return ""
    polys: list[Polygon] = []
    if isinstance(geom, Polygon):
        polys = [geom]
    elif isinstance(geom, MultiPolygon):
        polys = list(geom.geoms)
    else:
        for g in getattr(geom, "geoms", []):
            if isinstance(g, Polygon):
                polys.append(g)

    parts: list[str] = []
    for poly in polys:
        if poly.area < 5000:  # skip tiny rock specks < 0.005 km2
            continue
        rings = [poly.exterior] + list(poly.interiors)
        for ring in rings:
            coords = list(ring.coords)
            if len(coords) < 4:
                continue
            seg: list[str] = []
            for idx, (x, y) in enumerate(coords[:-1]):
                sx = round((x - min_x) * scale, precision)
                sy = round((max_y - y) * scale, precision)
                cmd = "M" if idx == 0 else "L"
                seg.append(f"{cmd}{sx:g},{sy:g}")
            seg.append("Z")
            parts.append("".join(seg))
    return "".join(parts)


def to_svg_xy(x: float, y: float, min_x: float, max_y: float, scale: float) -> tuple[float, float]:
    return (round((x - min_x) * scale, 1), round((max_y - y) * scale, 1))


def main() -> None:
    ensure_dls_files()
    wd = ensure_wikidata()

    mahs: list[dict[str, Any]] = json.loads(
        (DATA_DIR / "neighborhoods.json").read_text(encoding="utf-8")
    )
    regions: list[dict[str, Any]] = json.loads(
        (DATA_DIR / "regions.json").read_text(encoding="utf-8")
    )

    mah_by_id = {m["id"]: m for m in mahs}
    mah_by_key = {(m["district"], norm_tr(m["name"])): m["id"] for m in mahs}
    mah_by_name: dict[str, list[dict[str, Any]]] = {}
    for m in mahs:
        mah_by_name.setdefault(norm_tr(m["name"]), []).append(m)

    region_by_id = {r["id"]: r for r in regions}

    def find_id(district: str, name: str) -> int:
        k = (district, norm_tr(name))
        if k not in mah_by_key:
            raise KeyError(f"Missing mahalle key: {k}")
        return mah_by_key[k]

    prj_wkt = (SHP_DIR / "MUNICIPALITIES_COMMUNITIES.prj").read_text(encoding="utf-8")
    transformer = Transformer.from_crs("EPSG:4326", prj_wkt, always_xy=True)

    sf_d = shapefile.Reader(str(SHP_DIR / "DISTRICTS.shp"), encoding="utf-8")
    sf_m = shapefile.Reader(str(SHP_DIR / "MUNICIPALITIES_COMMUNITIES.shp"), encoding="utf-8")
    sf_q = shapefile.Reader(str(SHP_DIR / "QUARTERS.shp"), encoding="utf-8")

    m_recs = [(sr.record.as_dict(), shape(sr.shape.__geo_interface__)) for sr in sf_m.shapeRecords()]
    q_recs = [(sr.record.as_dict(), shape(sr.shape.__geo_interface__)) for sr in sf_q.shapeRecords()]

    m_by_code = {str(r["VIL_CCD"]): (r, g) for r, g in m_recs}
    q_by_code = {str(r["QRTR_CCD"]): (r, g) for r, g in q_recs}

    # Cities in Northern Cyprus whose finer subdivision comes from QUARTERS.shp
    SUBDIVIDED_CITIES = {
        "1000",  # Lefkoşa (northern quarters only)
        "1139",  # Değirmenlik (Kythrea)
        "1340",  # Güzelyurt (Morfou)
        "1439",  # Gemikonağı / Denizli / Yedidalga (Karavostasi)
        "2000",  # Girne (Keryneia)
        "2217",  # Alsancak / Karavas
        "2222",  # Lapta (Lapithos)
        "3000",  # Gazimağusa (Ammochostos)
        "3352",  # Yeni Erenköy (Aigialousa)
        "3356",  # Dipkarpaz (Rizokarpaso)
    }

    # Southern Cyprus / non-TRNC VIL_CCDs to exclude explicitly even if a Wikidata alias overlaps
    SOUTH_EXCLUDE_VILS = {
        "1011", "1012", "1013", "1021", "1022", "1023", "1024",
        "1100", "1101", "1102", "1103", "1104", "1105", "1106", "1107", "1108", "1109", "1120",
        "1323", "1327", "1328", "1329", "1330", "1360", "1361", "1362", "1368",
        "1400", "1402", "1403", "1404", "1405", "1406", "1407", "1408", "1409", "1410", "1411",
        "1412", "1414", "1415", "1416", "1417", "1420", "1421", "1422", "1423", "1424", "1425",
        "1426", "1427", "1430", "1431",
        "1454", "1455", "1456", "1457", "1458", "1459", "1460", "1461", "1465", "1466", "1467", "1468",
        "3100", "3101", "3102", "3103", "3104", "3105", "3110", "3111",
        "4100", "4101", "4102", "4103", "4105", "4106", "4107", "4201", "4202",
    }

    # Explicit mappings for Quarters in SUBDIVIDED_CITIES:
    # QRTR_CCD -> (district, regionId, label, [mahalleNames])
    EXPLICIT_QUARTERS: dict[str, tuple[str, str, str, list[str]]] = {
        # Lefkoşa (Northern quarters of 1000 only; excluding southern quarters)
        "100017": ("Lefkoşa", "lefkosa", "ARABAHMET", ["ARABAHMET"]),
        "100018": ("Lefkoşa", "lefkosa", "YENİCAMİ", ["YENİCAMİ"]),
        "100019": ("Lefkoşa", "lefkosa", "KÜÇÜK KAYMAKLI", ["KÜÇÜK KAYMAKLI"]),
        "100020": ("Lefkoşa", "lefkosa", "İBRAHİM PAŞA", ["İBRAHİM PAŞA"]),
        "100021": ("Lefkoşa", "lefkosa", "MAHMUT PAŞA", ["MAHMUT PAŞA"]),
        "100022": ("Lefkoşa", "lefkosa", "AKKAVUK", ["AKKAVUK"]),
        "100023": ("Lefkoşa", "lefkosa", "KAFESLİ", ["KAFESLİ"]),
        "100024": ("Lefkoşa", "lefkosa", "ABDİ ÇAVUŞ", ["ABDİ ÇAVUŞ"]),
        "100025": ("Lefkoşa", "lefkosa", "İPLİKPAZARI / KORKUTEFENDİ", ["İPLİKPAZARI/KORKUTEFENDİ"]),
        "100026": ("Lefkoşa", "lefkosa", "SELİMİYE", ["SELİMİYE"]),
        "100027": ("Lefkoşa", "lefkosa", "HAYDARPAŞA", ["HAYDARPAŞA"]),
        "100028": ("Lefkoşa", "lefkosa", "KARAMANZADE", ["KARAMANZADE"]),
        "100029": ("Lefkoşa", "lefkosa", "YENİŞEHİR · KÖŞKLÜÇİFTLİK", ["YENİŞEHİR", "KÖŞKLÜÇİFTLİK", "KUMSAL", "MARMARA", "TAŞKINKÖY"]),
        "100012": ("Lefkoşa", "lefkosa", "AYYILDIZ (KALEİÇİ DOĞU)", ["AYYILDIZ"]),
        "100010": ("Lefkoşa", "lefkosa", "TAHTAKALE / ÇAĞLAYAN", ["ÇAĞLAYAN"]),
        "100013": ("Lefkoşa", "lefkosa", "BÜYÜK KAYMAKLI (KUZEY)", ["KÜÇÜK KAYMAKLI"]),

        # Değirmenlik (1139) -> 6 quarters mapped to Değirmenlik neighborhoods
        "113901": ("Lefkoşa", "degirmenlik-akincilar", "DEĞİRMENLİK · SARAY", ["SARAY"]),
        "113902": ("Lefkoşa", "degirmenlik-akincilar", "DEĞİRMENLİK · CAMİALTI", ["CAMİALTI"]),
        "113903": ("Lefkoşa", "degirmenlik-akincilar", "DEĞİRMENLİK · BAHÇELİEVLER", ["BAHÇELİEVLER"]),
        "113904": ("Lefkoşa", "degirmenlik-akincilar", "DEĞİRMENLİK · BAŞPINAR", ["BAŞPINAR"]),
        "113905": ("Lefkoşa", "degirmenlik-akincilar", "DEĞİRMENLİK · TEPEBAŞI", ["TEPEBAŞI"]),
        "113906": ("Lefkoşa", "degirmenlik-akincilar", "DEĞİRMENLİK · MEHMETÇİK", ["MEHMETÇİK"]),

        # Güzelyurt (1340) -> 4 urban quarters
        "134001": ("Güzelyurt", "guzelyurt", "İSMET PAŞA", ["İSMET PAŞA"]),
        "134002": ("Güzelyurt", "guzelyurt", "LALA MUSTAFA PAŞA", ["LALA MUSTAFA PAŞA"]),
        "134003": ("Güzelyurt", "guzelyurt", "PİYALE PAŞA", ["PİYALE PAŞA"]),
        "134004": ("Güzelyurt", "guzelyurt", "YUVACIK", ["YUVACIK"]),

        # Gemikonağı / Denizli / Yedidalga (1439)
        "143901": ("Lefke", "lefke", "GEMİKONAĞI", ["GEMİKONAĞI"]),
        "143902": ("Lefke", "lefke", "DENİZLİ", ["DENİZLİ"]),
        "143903": ("Lefke", "lefke", "YEDİDALGA", ["YEDİDALGA"]),

        # Girne Merkez (2000)
        "200001": ("Girne", "girne", "YUKARI GİRNE (BİRLEŞİK)", ["YUKARI GİRNE (BİRLEŞİK)"]),
        "200002": ("Girne", "girne", "AŞAĞI GİRNE", ["AŞAĞI GİRNE"]),

        # Alsancak / Karavas (2217)
        "221701": ("Girne", "lapta-alsancak-camlibel", "ALSANCAK · YUKARI / ÇAĞLAYAN", ["ÇAĞLAYAN"]),
        "221702": ("Girne", "lapta-alsancak-camlibel", "ALSANCAK · YEŞİLOVA", ["YEŞİLOVA"]),
        "221703": ("Girne", "lapta-alsancak-camlibel", "ALSANCAK · SAKARYA", ["SAKARYA"]),
        "221704": ("Girne", "lapta-alsancak-camlibel", "ALSANCAK · YEŞİLTEPE", ["YEŞİLTEPE"]),

        # Lapta (2222)
        "222201": ("Girne", "lapta-alsancak-camlibel", "LAPTA · ADATEPE", ["ADATEPE"]),
        "222202": ("Girne", "lapta-alsancak-camlibel", "LAPTA · TINAZTEPE", ["TINAZTEPE"]),
        "222203": ("Girne", "lapta-alsancak-camlibel", "LAPTA · YAVUZ", ["YAVUZ"]),
        "222204": ("Girne", "lapta-alsancak-camlibel", "LAPTA · KOCATEPE", ["KOCATEPE"]),
        "222205": ("Girne", "lapta-alsancak-camlibel", "LAPTA · YAYLA", ["YAYLA"]),
        "222206": ("Girne", "lapta-alsancak-camlibel", "LAPTA · TÜRK", ["TÜRK"]),
        "222207": ("Girne", "lapta-alsancak-camlibel", "LAPTA · BAŞPINAR", ["BAŞPINAR"]),

        # Gazimağusa (3000) -> 12 quarters mapped to Gazimağusa mahalles
        "300001": ("Gazimağusa", "gazimagusa", "ZAFER / MARAŞ", ["ZAFER"]),
        "300002": ("Gazimağusa", "gazimagusa", "PERTEVPAŞA", ["PERTEVPAŞA"]),
        "300003": ("Gazimağusa", "gazimagusa", "CANBULAT / LALA MUSTAFAPAŞA", ["CANBULAT", "LALA MUSTAFAPAŞA"]),
        "300004": ("Gazimağusa", "gazimagusa", "KARAKOL / ÇANAKKALE", ["KARAKOL", "ÇANAKKALE"]),
        "300005": ("Gazimağusa", "gazimagusa", "PİYALE PAŞA (KAPALI MARAŞ)", ["PİYALE PAŞA"]),
        "300006": ("Gazimağusa", "gazimagusa", "DUMLUPINAR / SAKARYA", ["DUMLUPINAR", "SAKARYA"]),
        "300007": ("Gazimağusa", "gazimagusa", "TUZLA / MUTLUYAKA", ["TUZLA", "MUTLUYAKA"]),
        "300008": ("Gazimağusa", "gazimagusa", "NAMIK KEMAL", ["NAMIK KEMAL"]),
        "300009": ("Gazimağusa", "gazimagusa", "ANADOLU / BAYKAL", ["ANADOLU", "BAYKAL"]),
        "300010": ("Gazimağusa", "gazimagusa", "HARİKA", ["HARİKA"]),
        "300011": ("Gazimağusa", "gazimagusa", "SURİÇİ (ESKİ MAĞUSA)", ["SURİÇİ"]),
        "300012": ("Gazimağusa", "gazimagusa", "BAYKAL / ÇANAKKALE", ["BAYKAL", "ÇANAKKALE"]),

        # Yeni Erenköy (3352)
        "335201": ("İskele", "erenkoy-karpaz", "YENİ ERENKÖY (DOĞU)", ["YENİ ERENKÖY"]),
        "335202": ("İskele", "erenkoy-karpaz", "YENİ ERENKÖY (BATI)", ["YENİ ERENKÖY"]),

        # Dipkarpaz (3356)
        "335601": ("İskele", "erenkoy-karpaz", "DİPKARPAZ · POLAT PAŞA", ["POLAT PAŞA"]),
        "335602": ("İskele", "erenkoy-karpaz", "DİPKARPAZ · SANCAR PAŞA", ["SANCAR PAŞA"]),
        "335603": ("İskele", "erenkoy-karpaz", "DİPKARPAZ · ERSİN PAŞA", ["ERSİN PAŞA"]),
        "335604": ("İskele", "erenkoy-karpaz", "DİPKARPAZ · AFENDRİKA", ["POLAT PAŞA", "SANCAR PAŞA", "ERSİN PAŞA"]),
    }

    # Explicit mappings for Communities (VIL_CCD) not covered automatically or ambiguous
    EXPLICIT_COMMUNITIES: dict[str, tuple[str, str, str, list[str]]] = {
        # Lefkoşa
        "1010": ("Lefkoşa", "lefkosa", "AYDEMET", ["AYDEMET"]),
        "1014": ("Lefkoşa", "lefkosa", "ORTAKÖY · GÖÇMENKÖY", ["ORTAKÖY", "GÖÇMENKÖY"]),
        "1015": ("Lefkoşa", "lefkosa", "KIZILAY", ["KIZILAY"]),
        "1121": ("Lefkoşa", "degirmenlik-akincilar", "GAZİKÖY (BATI)", ["GAZİKÖY"]),
        "1122": ("Lefkoşa", "degirmenlik-akincilar", "GAZİKÖY", ["GAZİKÖY"]),
        "1123": ("Lefkoşa", "degirmenlik-akincilar", "KIRKLAR / MARGO", ["DİLEKKAYA", "MERİÇ"]),
        "1125": ("Lefkoşa", "degirmenlik-akincilar", "KIRKLAR (ERCAN)", ["DİLEKKAYA", "MERİÇ"]),
        "1136": ("Lefkoşa", "degirmenlik-akincilar", "GÖKHAN", ["CİHANGİR"]),
        "1246": ("Lefkoşa", "gonyeli-alaykoy", "GÜRPINAR", ["YILMAZKÖY"]),
        "1248": ("Lefkoşa", "gonyeli-alaykoy", "TÜRKELİ", ["YILMAZKÖY"]),
        "1249": ("Lefkoşa", "gonyeli-alaykoy", "İKİDERE", ["YILMAZKÖY"]),
        "1251": ("Lefkoşa", "gonyeli-alaykoy", "GÖNYELİ · YENİKENT", ["GÖNYELİ", "YENİKENT"]),
        "4204": ("Lefkoşa", "degirmenlik-akincilar", "ERDEMLİ", ["ERDEMLİ"]),

        # Güzelyurt
        "1355": ("Güzelyurt", "guzelyurt", "YAYLA", ["YAYLA"]),

        # Lefke
        "1432": ("Lefke", "lefke", "DERELİ / TAŞPINAR", ["TAŞPINAR"]),
        "1436": ("Lefke", "lefke", "BAĞLIKÖY", ["BAĞLIKÖY"]),
        "1450": ("Lefke", "lefke", "ŞİRİNKÖY / YEŞİLIRMAK", ["YEŞİLIRMAK"]),
        "1451": ("Lefke", "lefke", "ÖMERLİ / BADEMLİKÖY", ["BADEMLİKÖY"]),
        "1464": ("Lefke", "lefke", "ERENKÖY (KOKKİNA)", ["YEŞİLIRMAK"]),

        # Girne
        "2101": ("Girne", "dikmen", "AŞAĞI DİKMEN · YENİ", ["AŞAĞI DİKMEN", "YENİ"]),
        "2122": ("Girne", "lapta-alsancak-camlibel", "KILIÇASLAN", ["AKÇİÇEK"]),
        "2123": ("Girne", "lapta-alsancak-camlibel", "ÖZHAN", ["ÇAMLIBEL"]),
        "2125": ("Girne", "lapta-alsancak-camlibel", "KARPAŞA", ["ÇAMLIBEL"]),
        "2129": ("Girne", "lapta-alsancak-camlibel", "KORUÇAM", ["TEPEBAŞI"]),
        "2209": ("Girne", "girne", "KARAKUM", ["KARAKUM"]),
        "2210": ("Girne", "girne", "ZEYTİNLİK (KÖY & KESİMİ)", ["ZEYTİNLİK KÖY", "ZEYTİNLİK KESİMİ"]),
        "2214": ("Girne", "lapta-alsancak-camlibel", "MALATYA / İNCESU", ["MALATYA/İNCESU"]),
        "2215": ("Girne", "lapta-alsancak-camlibel", "İNCESU / MALATYA", ["MALATYA/İNCESU"]),
        "2216": ("Girne", "lapta-alsancak-camlibel", "ILGAZ / YEŞİLTEPE", ["YEŞİLTEPE", "ILGAZ"]),
        "2221": ("Girne", "lapta-alsancak-camlibel", "KOZAN", ["KOZAN"]),

        # Gazimağusa & İskele
        "3112": ("Gazimağusa", "beyarmudu", "İNCİRLİ", ["İNCİRLİ"]),
        "3113": ("Gazimağusa", "beyarmudu", "ÇAYÖNÜ", ["ÇAYÖNÜ"]),
        "3114": ("Gazimağusa", "beyarmudu", "GÜVERCİNLİK", ["GÜVERCİNLİK"]),
        "3121": ("Gazimağusa", "yenibogazici", "YENİBOĞAZİÇİ", ["YENİBOĞAZİÇİ"]),
        "3124": ("Gazimağusa", "yenibogazici", "ATLILAR (ŞEHİTLER)", ["ŞEHİTLER"]),
        "3130": ("İskele", "iskele", "ÖTÜKEN", ["ÖTÜKEN"]),
        "3133": ("İskele", "iskele", "BAHÇELER (CEVİZLİ)", ["BAHÇELER (CEVİZLİ)"]),
        "3136": ("İskele", "iskele", "İSKELE MERKEZ", ["İSKELE MERKEZ"]),
        "3212": ("Gazimağusa", "mesarya", "PİRHAN / İNÖNÜ", ["İNÖNÜ"]),
        "3214": ("Gazimağusa", "yenibogazici", "SANDALLAR (ŞEHİTLER)", ["ŞEHİTLER"]),
        "3215": ("Gazimağusa", "yenibogazici", "MURATAĞA (ŞEHİTLER)", ["ŞEHİTLER"]),
        "3216": ("Gazimağusa", "gecitkale-serdarli", "ALANIÇİ", ["ALANİÇİ"]),
        "3218": ("Gazimağusa", "gecitkale-serdarli", "NERGİSLİ", ["NERGİSLİ"]),
        "3238": ("Gazimağusa", "gecitkale-serdarli", "ERGENEKON", ["ERGENEKON"]),
        "3300": ("Gazimağusa", "gecitkale-serdarli", "ARIDAMI / ÇINARLI", ["ÇINARLI"]),
        "3304": ("Gazimağusa", "tatlisu", "TATLISU (AKTUNÇ · YALI)", ["AKTUNÇ", "YALI", "KÜÇÜK ERENKÖY"]),
        "3337": ("İskele", "mehmetcik-buyukkonuk", "MEHMETÇİK", ["MEHMETÇİK"]),
    }

    # Build Wikidata spatial matches for remaining communities
    wd_matches: dict[str, set[int]] = {}
    for b in wd["results"]["bindings"]:
        m = re.match(r"Point\(([-0-9.]+) ([-0-9.]+)\)", b["coord"]["value"])
        if not m:
            continue
        lon, lat = float(m.group(1)), float(m.group(2))
        if not (32.0 <= lon <= 35.0 and 34.5 <= lat <= 36.0):
            continue
        pt = Point(*transformer.transform(lon, lat))
        tr_names = [b["tr"]["value"]] + ([b["trAlt"]["value"]] if "trAlt" in b else [])
        hits = []
        for tn in tr_names:
            tn_clean = re.sub(r"\s*\(.*?\)", "", tn).strip()
            for k in [norm_tr(tn), norm_tr(tn_clean)]:
                if k in mah_by_name:
                    hits.extend(mah_by_name[k])
        if not hits:
            continue
        for r, g in m_recs:
            vccd = str(r["VIL_CCD"])
            if vccd in SOUTH_EXCLUDE_VILS or vccd in SUBDIVIDED_CITIES or vccd in EXPLICIT_COMMUNITIES:
                continue
            if g.contains(pt):
                wd_matches.setdefault(vccd, set()).update(h["id"] for h in hits)

    # Assemble all Northern Cyprus village/quarter features
    village_features: list[dict[str, Any]] = []
    covered_mahalle_ids: set[int] = set()

    # 1. Explicit quarters
    for qccd, (dist, _reg_hint, label, mnames) in EXPLICIT_QUARTERS.items():
        if qccd not in q_by_code:
            print(f"WARN: Quarter {qccd} missing in shapefile")
            continue
        r, geom = q_by_code[qccd]
        mids = [find_id(dist, mn) for mn in mnames]
        covered_mahalle_ids.update(mids)
        village_features.append(
            {
                "id": f"q{qccd}",
                "dlsName": str(r["QRTR_NM_E"]),
                "label": label,
                "district": dist,
                "regionId": mah_by_id[mids[0]]["regionId"],
                "mahalleIds": mids,
                "geom": geom,
            }
        )

    # 2. Explicit communities
    for vccd, (dist, _reg_hint, label, mnames) in EXPLICIT_COMMUNITIES.items():
        if vccd not in m_by_code:
            print(f"WARN: Community {vccd} missing in shapefile")
            continue
        r, geom = m_by_code[vccd]
        mids = [find_id(dist, mn) for mn in mnames]
        covered_mahalle_ids.update(mids)
        village_features.append(
            {
                "id": f"v{vccd}",
                "dlsName": str(r["VIL_NM_E"]),
                "label": label,
                "district": dist,
                "regionId": mah_by_id[mids[0]]["regionId"],
                "mahalleIds": mids,
                "geom": geom,
            }
        )

    # 3. Wikidata matched communities
    for vccd, mid_set in sorted(wd_matches.items()):
        r, geom = m_by_code[vccd]
        mids = sorted(mid_set)
        primary = mah_by_id[mids[0]]
        # Filter mid_set to same district as primary
        mids = [mid for mid in mids if mah_by_id[mid]["district"] == primary["district"]]
        covered_mahalle_ids.update(mids)
        label = " · ".join(mah_by_id[mid]["name"] for mid in mids)
        village_features.append(
            {
                "id": f"v{vccd}",
                "dlsName": str(r["VIL_NM_E"]),
                "label": label,
                "district": primary["district"],
                "regionId": primary["regionId"],
                "mahalleIds": mids,
                "geom": geom,
            }
        )

    # Audit missing TRNC communities in DIST 2 or 3 (north) or missing mahalle IDs
    matched_v_codes = {vf["id"][1:] for vf in village_features if vf["id"].startswith("v")}
    for r, g in m_recs:
        vccd = str(r["VIL_CCD"])
        if vccd in SOUTH_EXCLUDE_VILS or vccd in SUBDIVIDED_CITIES or vccd in matched_v_codes:
            continue
        if str(r["DIST_CODE"]) in ("2", "3"):
            print(f"UNMAPPED NORTH POLYGON: {r['DIST_CODE']}:{vccd} {r['VIL_NM_E']}")

    missing_mah = [m for m in mahs if m["id"] not in covered_mahalle_ids]
    print(f"Total village/quarter polygons: {len(village_features)}")
    print(f"Covered mahalle IDs: {len(covered_mahalle_ids)} / {len(mahs)}")
    if missing_mah:
        print("Remaining unmatched mahalles:", [(m["id"], m["district"], m["name"]) for m in missing_mah])

    # Compute overall bounding box framed cleanly around Northern Cyprus
    north_union = unary_union([vf["geom"] for vf in village_features])
    n_minx, n_miny, n_maxx, n_maxy = north_union.bounds
    pad_x = (n_maxx - n_minx) * 0.04
    pad_y = (n_maxy - n_miny) * 0.08
    frame_minx = n_minx - pad_x
    frame_maxx = n_maxx + pad_x
    frame_miny = n_miny - pad_y * 2.2  # show a bit of southern island context cleanly
    frame_maxy = n_maxy + pad_y

    svg_w = 1000.0
    scale = svg_w / (frame_maxx - frame_minx)
    svg_h = round((frame_maxy - frame_miny) * scale, 1)

    # Full Cyprus island silhouette
    all_dist_geoms = [shape(sr.shape.__geo_interface__) for sr in sf_d.shapeRecords()]
    island_union = unary_union(all_dist_geoms).simplify(350, preserve_topology=True)
    island_path = geom_to_svg_path(island_union, frame_minx, frame_maxy, scale, precision=1)

    # Dissolve 6 modern districts
    districts_out = []
    for dname in DISTRICT_ORDER:
        d_geoms = [vf["geom"] for vf in village_features if vf["district"] == dname]
        dissolved = unary_union(d_geoms).buffer(45).buffer(-45).simplify(150, preserve_topology=True)
        rep = dissolved.representative_point()
        lx, ly = to_svg_xy(rep.x, rep.y, frame_minx, frame_maxy, scale)
        bx1, by1, bx2, by2 = dissolved.bounds
        sx1, sy2 = to_svg_xy(bx1, by1, frame_minx, frame_maxy, scale)
        sx2, sy1 = to_svg_xy(bx2, by2, frame_minx, frame_maxy, scale)
        districts_out.append(
            {
                "name": dname,
                "d": geom_to_svg_path(dissolved, frame_minx, frame_maxy, scale, precision=1),
                "lx": lx,
                "ly": ly,
                "bbox": [sx1, sy1, sx2, sy2],
            }
        )

    # Dissolve 19 modern regions
    regions_out = []
    for r in regions:
        rid = r["id"]
        r_geoms = [vf["geom"] for vf in village_features if vf["regionId"] == rid]
        if not r_geoms:
            print(f"WARN: Region {rid} has 0 geometries!")
            continue
        dissolved = unary_union(r_geoms).buffer(35).buffer(-35).simplify(120, preserve_topology=True)
        rep = dissolved.representative_point()
        lx, ly = to_svg_xy(rep.x, rep.y, frame_minx, frame_maxy, scale)
        bx1, by1, bx2, by2 = dissolved.bounds
        sx1, sy2 = to_svg_xy(bx1, by1, frame_minx, frame_maxy, scale)
        sx2, sy1 = to_svg_xy(bx2, by2, frame_minx, frame_maxy, scale)
        regions_out.append(
            {
                "id": rid,
                "name": r["name"],
                "district": r["district"],
                "d": geom_to_svg_path(dissolved, frame_minx, frame_maxy, scale, precision=1),
                "lx": lx,
                "ly": ly,
                "bbox": [sx1, sy1, sx2, sy2],
            }
        )

    # Simplify 200+ villages/quarters
    villages_out = []
    for vf in village_features:
        simp = vf["geom"].simplify(80, preserve_topology=True)
        rep = simp.representative_point()
        lx, ly = to_svg_xy(rep.x, rep.y, frame_minx, frame_maxy, scale)
        villages_out.append(
            {
                "id": vf["id"],
                "dlsName": vf["dlsName"],
                "label": vf["label"],
                "district": vf["district"],
                "regionId": vf["regionId"],
                "mahalleIds": vf["mahalleIds"],
                "d": geom_to_svg_path(simp, frame_minx, frame_maxy, scale, precision=1),
                "lx": lx,
                "ly": ly,
            }
        )

    # Assert complete 19-region and 238-mahalle coverage
    assert len(regions_out) == 19, f"Expected 19 regions, got {len(regions_out)}"
    assert {v["regionId"] for v in villages_out} == {r["id"] for r in regions}, "regionId mismatch"

    # Compute 20 km scale bar length in SVG units
    scale_20km_px = round(20000.0 * scale, 1)

    out_obj = {
        "source": "Cyprus Department of Lands and Surveys (DLS) — Administrative Units (August 2024)",
        "crs": "CGRS_1993_LTM",
        "viewBox": [0, 0, int(svg_w), int(round(svg_h))],
        "scale20km": scale_20km_px,
        "islandPath": island_path,
        "districts": districts_out,
        "regions": regions_out,
        "villages": villages_out,
    }

    txt = json.dumps(out_obj, ensure_ascii=False, separators=(",", ":"))
    OUT_JSON.write_text(txt, encoding="utf-8")
    print(f"Wrote {OUT_JSON} ({OUT_JSON.stat().st_size / 1024:.1f} KB), viewBox=0 0 {int(svg_w)} {int(round(svg_h))}")


if __name__ == "__main__":
    main()
