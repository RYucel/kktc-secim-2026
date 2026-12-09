#!/usr/bin/env python3
"""Build structured JSON datasets and extract official YSK party logos for KKTC 2026 election dashboard."""

from __future__ import annotations

import json
import math
import re
from pathlib import Path
from typing import Any

import fitz  # PyMuPDF
import pandas as pd

ROOT = Path(__file__).resolve().parent.parent
WORKSPACE = ROOT.parent

DATA_OUT = ROOT / "data"
CAND_MAHALLE_OUT = DATA_OUT / "cand_mahalle"
LOGOS_OUT = ROOT / "assets" / "logos"

PDF_DIR = WORKSPACE / "Seçim Sonuçları" / "Milletvekilliği"
CSV_2026_ADAY = WORKSPACE / "Analiz_2026_vs_2022" / "veri_2026" / "Full_2026_Adaylar.csv"
KARS_DIR = WORKSPACE / "Analiz_2013_2018_2022_2026" / "karsilastirma"

DISTRICT_PDFS = {
    "Lefkoşa": PDF_DIR / "LEFKOSA_ILCESI_MILLETVEKILLIGI_SECIM_SONUCLARI.pdf",
    "Gazimağusa": PDF_DIR / "GAZIMAGUSA_ILCESI_MILLETVEKILLIGI_SECIM_SONUCLARI.pdf",
    "Girne": PDF_DIR / "GIRNE_ILCESI_MILLETVEKILLIGI_SECIM_SONUCLARI.pdf",
    "Güzelyurt": PDF_DIR / "GUZELYURT_ILCESI_MILLETVEKILLIGI_SECIM_SONUCLARI.pdf",
    "İskele": PDF_DIR / "ISKELE_ILCESI_MILLETVEKILLIGI_SECIM_SONUCLARI.pdf",
    "Lefke": PDF_DIR / "LEFKE_ILCESI_MILLETVEKILLIGI_SECIM_SONUCLARI (3).pdf",
}

DISTRICT_ORDER = ["Lefkoşa", "Gazimağusa", "Girne", "İskele", "Güzelyurt", "Lefke"]
DISTRICT_SEATS = {
    "Lefkoşa": 16,
    "Gazimağusa": 12,
    "Girne": 12,
    "İskele": 5,
    "Güzelyurt": 3,
    "Lefke": 2,
}

UPPER_TO_CANON_ILCE = {
    "LEFKOŞA": "Lefkoşa",
    "GAZİMAĞUSA": "Gazimağusa",
    "GİRNE": "Girne",
    "GÜZELYURT": "Güzelyurt",
    "İSKELE": "İskele",
    "LEFKE": "Lefke",
}

PARTY_META = [
    {
        "code": "CTP",
        "fullName": "Cumhuriyetçi Türk Partisi",
        "color": "#2E8B57",
        "slug": "ctp",
        "logo": "assets/logos/ctp.png",
        "csvCol": "CTP",
        "histCol": "CTP",
    },
    {
        "code": "UBP",
        "fullName": "Ulusal Birlik Partisi",
        "color": "#E67E22",
        "slug": "ubp",
        "logo": "assets/logos/ubp.png",
        "csvCol": "UBP",
        "histCol": "UBP",
    },
    {
        "code": "TDP",
        "fullName": "Toplumcu Demokrasi Partisi",
        "color": "#2563EB",
        "slug": "tdp",
        "logo": "assets/logos/tdp.png",
        "csvCol": "TDP",
        "histCol": "TDP",
    },
    {
        "code": "YDP",
        "fullName": "Yeniden Doğuş Partisi",
        "color": "#B91C1C",
        "slug": "ydp",
        "logo": "assets/logos/ydp.png",
        "csvCol": "YDP",
        "histCol": "YDP",
    },
    {
        "code": "DP",
        "fullName": "Demokrat Parti",
        "color": "#0891B2",
        "slug": "dp",
        "logo": "assets/logos/dp.png",
        "csvCol": "DP",
        "histCol": "DP",
    },
    {
        "code": "HP",
        "fullName": "Halkın Partisi",
        "color": "#7C3AED",
        "slug": "hp",
        "logo": "assets/logos/hp.png",
        "csvCol": "HP",
        "histCol": "HP",
    },
    {
        "code": "TAM PARTİ",
        "fullName": "Toplumsal Adalet ve Mücadele Partisi",
        "color": "#D97706",
        "slug": "tam",
        "logo": "assets/logos/tam.png",
        "csvCol": "TAM PARTİ",
        "histCol": "TAM_PARTI",
    },
    {
        "code": "BY",
        "fullName": "Bağımsızlık Yolu",
        "color": "#BE185D",
        "slug": "by",
        "logo": "assets/logos/by.png",
        "csvCol": "BY",
        "histCol": "BY",
    },
    {
        "code": "BAGIMSIZ",
        "fullName": "Bağımsız Adaylar",
        "color": "#64748B",
        "slug": "bagimsiz",
        "logo": "assets/logos/bagimsiz.png",
        "csvCol": "BAGIMSIZ",
        "histCol": "BAGIMSIZ",
    },
]

PARTY_BY_CODE = {p["code"]: p for p in PARTY_META}

# Verified xref + smask pairs from LEFKOSA_ILCESI_MILLETVEKILLIGI_SECIM_SONUCLARI.pdf
LOGO_XREFS = {
    "dp": (72, 71),
    "tam": (74, 73),
    "ctp": (76, 75),
    "ubp": (78, 77),
    "by": (79, None),
    "hp": (82, 81),
    "ydp": (84, 83),
    "tdp": (86, 85),
    "bagimsiz": (87, None),
}


def safe_num(val: Any, digits: int = 6) -> float | None:
    if val is None or (isinstance(val, float) and math.isnan(val)):
        return None
    if pd.isna(val):
        return None
    return round(float(val), digits)


def safe_int(val: Any) -> int:
    if val is None or pd.isna(val):
        return 0
    return int(round(float(val)))


def norm_party_code(raw: str) -> str:
    s = str(raw).strip()
    if s.startswith("BAĞ"):
        return "BAGIMSIZ"
    return s


def extract_logos() -> None:
    LOGOS_OUT.mkdir(parents=True, exist_ok=True)
    doc = fitz.open(DISTRICT_PDFS["Lefkoşa"])

    for slug, (xref, smask) in LOGO_XREFS.items():
        pix = fitz.Pixmap(doc, xref)
        if pix.colorspace is None or pix.colorspace.n != 3 or pix.alpha:
            pix_rgb = fitz.Pixmap(fitz.csRGB, pix)
        else:
            pix_rgb = pix

        if smask is not None:
            mask = fitz.Pixmap(doc, smask)
            if mask.colorspace is not None and mask.colorspace.n != 1:
                mask = fitz.Pixmap(fitz.csGRAY, mask)
            out_pix = fitz.Pixmap(pix_rgb, mask)
        else:
            out_pix = pix_rgb

        out_path = LOGOS_OUT / f"{slug}.png"
        out_pix.save(str(out_path))
        print(f"Saved logo {slug}.png ({out_pix.width}x{out_pix.height}, alpha={out_pix.alpha})")


def parse_district_pdfs() -> tuple[dict[str, Any], set[tuple[str, str, str]]]:
    """Parse official YSK d'Hondt divisions, seats, and 50 elected MPs from the 6 district PDFs."""
    district_official: dict[str, Any] = {}
    elected_set: set[tuple[str, str, str]] = set()
    total_seats = 0

    for ilce, pdf_path in DISTRICT_PDFS.items():
        doc = fitz.open(pdf_path)

        # Page 2: YSK 39C(2) ordered divisions and 39C(3) seats
        p2_lines = [l.strip() for l in doc[1].get_text("text").splitlines() if l.strip()]
        # Find "Bölme" header and "YSK 39C (3)"
        start_div = p2_lines.index("Bölme") + 1
        end_div = p2_lines.index("YSK 39C (3)")
        div_tokens = p2_lines[start_div:end_div]
        dhondt = []
        i = 0
        while i + 2 < len(div_tokens):
            rank = int(div_tokens[i])
            parti = div_tokens[i + 1]
            # Handle multi-word party like TAM PARTİ if ever present
            k = i + 2
            while k < len(div_tokens) and not re.match(r"^[\d,]+\.\d{2}$", div_tokens[k]):
                parti += " " + div_tokens[k]
                k += 1
            quotient = float(div_tokens[k].replace(",", ""))
            dhondt.append({"rank": rank, "party": parti, "quotient": quotient})
            i = k + 1

        start_seats = p2_lines.index("Milletvekili Sayısı") + 1
        seats_by_party: dict[str, int] = {}
        j = start_seats
        while j < len(p2_lines):
            tok = p2_lines[j]
            if tok.startswith("YÜKSEK MAHKEME") or tok.startswith("Powered by"):
                break
            parti = tok
            k = j + 1
            while k < len(p2_lines) and not p2_lines[k].isdigit():
                parti += " " + p2_lines[k]
                k += 1
            cnt = int(p2_lines[k])
            if not parti.startswith("BAĞ"):
                seats_by_party[parti] = cnt
            j = k + 1

        # Last page: YSK 39C(6) elected MPs
        last_lines = [l.strip() for l in doc[-1].get_text("text").splitlines() if l.strip()]
        idx = last_lines.index("Toplam") + 1
        elected_rows = []
        k = idx
        while k < len(last_lines):
            if last_lines[k].startswith("YÜKSEK MAHKEME") or last_lines[k].startswith("Powered by"):
                break
            parti = last_lines[k]
            aday = last_lines[k + 1]
            m = k + 2
            while m < len(last_lines) and not last_lines[m].replace(",", "").isdigit():
                aday += " " + last_lines[m]
                m += 1
            muhur = int(last_lines[m].replace(",", ""))
            tercih = int(last_lines[m + 1].replace(",", ""))
            toplam = int(last_lines[m + 2].replace(",", ""))
            elected_rows.append(
                {
                    "party": parti,
                    "name": aday,
                    "muhur": muhur,
                    "tercih": tercih,
                    "toplam": toplam,
                }
            )
            elected_set.add((parti, ilce, aday))
            k = m + 3

        assert len(elected_rows) == DISTRICT_SEATS[ilce], f"{ilce} seats mismatch"
        total_seats += len(elected_rows)
        district_official[ilce] = {
            "seatsTotal": DISTRICT_SEATS[ilce],
            "seatsByParty": seats_by_party,
            "dhondt": dhondt,
            "electedRows": elected_rows,
        }

    assert total_seats == 50, f"Expected 50 elected MPs, got {total_seats}"
    return district_official, elected_set


def build_datasets() -> None:
    DATA_OUT.mkdir(parents=True, exist_ok=True)
    CAND_MAHALLE_OUT.mkdir(parents=True, exist_ok=True)

    extract_logos()
    district_official, elected_set = parse_district_pdfs()

    # Load CSVs
    df_iu = pd.read_csv(KARS_DIR / "Ilce_ve_Ulke_2013_2018_2022_2026.csv")
    df_sys = pd.read_csv(KARS_DIR / "Sistem_ve_Gecersiz_Oy_Evrimi.csv")
    df_yor = pd.read_csv(KARS_DIR / "Yorunge_Ozet_4Secim.csv")
    df_mah = pd.read_csv(KARS_DIR / "Mahalle_Karsilastirma_4Secim.csv")
    df_s26 = pd.read_csv(KARS_DIR / "Sandik_Bazinda_2026.csv")
    df_a26 = pd.read_csv(CSV_2026_ADAY)

    # Assertions on Sandik_Bazinda_2026
    assert len(df_s26) == 998
    assert int(df_s26["Kayitli_Secmen"].sum()) == 227642
    assert int(df_s26["Oy_Kullanan"].sum()) == 161632
    assert int(df_s26["Gecerli_Pusula"].sum()) == 152824
    assert int(df_s26["Gecersiz_Pusula"].sum()) == 8808
    assert int(df_s26["Toplam_Gecerli_Oy_50"].sum()) == 7631614

    # Canonical neighborhood lookup (0..237)
    df_mah = df_mah.sort_values(["Ilce", "Mahalle_Kanonik"]).reset_index(drop=True)
    mah_id_map: dict[tuple[str, str], int] = {
        (row.Ilce, row.Mahalle_Kanonik): int(idx) for idx, row in df_mah.iterrows()
    }
    assert len(mah_id_map) == 238

    # Region lookup (19 municipalities)
    region_meta_df = (
        df_s26.groupby(["Ilce", "Belediye_2026"], as_index=False)
        .agg(sandikCount=("Sandik_No", "count"))
        .sort_values(["Ilce", "Belediye_2026"])
        .reset_index(drop=True)
    )
    region_id_map: dict[tuple[str, str], str] = {}
    for idx, row in region_meta_df.iterrows():
        slug = re.sub(r"[^a-z0-9]+", "-", row.Belediye_2026.lower().replace("ı", "i").replace("ğ", "g").replace("ü", "u").replace("ş", "s").replace("ö", "o").replace("ç", "c").replace("İ", "i")).strip("-")
        region_id_map[(row.Ilce, row.Belediye_2026)] = slug
    assert len(region_id_map) == 19

    # Map each (Ilce, Mahalle_Kanonik) -> region name/id
    mah_to_region = (
        df_s26.groupby(["Ilce", "Mahalle_Kanonik"], as_index=False)["Belediye_2026"]
        .first()
        .set_index(["Ilce", "Mahalle_Kanonik"])["Belediye_2026"]
        .to_dict()
    )

    # National row in df_iu
    nat_row = df_iu[df_iu["Bolge"] == "ÜLKE GENELİ (Resmi YSK Ham)"].iloc[0]
    nat_eq_row = df_iu[df_iu["Bolge"] == "ÜLKE GENELİ (2013 Seçmen Eşd. Ağırlıklı)"].iloc[0]

    # National party votes & muhur from Sandik_Bazinda_2026
    party_seats_total = {}
    for d in district_official.values():
        for p, s in d["seatsByParty"].items():
            party_seats_total[p] = party_seats_total.get(p, 0) + s

    parties_out = []
    for p in PARTY_META:
        code = p["code"]
        col = p["csvCol"]
        hcol = p["histCol"]
        if code == "BAGIMSIZ":
            votes26 = int(df_s26["BAGIMSIZ_Oy"].sum())
            muhur26 = int(df_s26["Bagimsiz_Pusula_Sayisi"].sum())
        else:
            votes26 = int(df_s26[f"{col}_Gecerli_Oy"].sum())
            muhur26 = int(df_s26[f"{col}_Muhur"].sum())
        share26 = float(nat_row[f"{hcol}_Oran_2026"])

        hist = {}
        for yr in [2013, 2018, 2022, 2026]:
            cname = f"{hcol}_Oran_{yr}"
            hist[str(yr)] = safe_num(nat_row[cname]) if cname in nat_row.index else None

        hist_eq_2013 = (
            safe_num(nat_eq_row[f"{hcol}_Oran_2013"])
            if f"{hcol}_Oran_2013" in nat_eq_row.index
            else None
        )

        seats26 = int(party_seats_total.get(code, 0))
        parties_out.append(
            {
                "code": code,
                "fullName": p["fullName"],
                "color": p["color"],
                "slug": p["slug"],
                "logo": p["logo"],
                "votes2026": votes26,
                "muhur2026": muhur26,
                "share2026": round(share26, 6),
                "seats2026": seats26,
                "passedThreshold": code != "BAGIMSIZ" and share26 >= 0.05,
                "history": hist,
                "share2013VoterEq": hist_eq_2013,
                "delta22_26": safe_num((share26 - hist["2022"]) * 100, 3) if hist["2022"] is not None else None,
                "delta13_26": safe_num((share26 - hist["2013"]) * 100, 3) if hist["2013"] is not None else None,
            }
        )

    # Historical Macro
    sys_nat = df_sys[df_sys["Bolge"] == "ÜLKE GENELİ"].iloc[0]
    systems_desc = {
        "2013": {"date": "28 Temmuz 2013", "system": "Dar Bölge Karma (5–16 MV)"},
        "2018": {"date": "7 Ocak 2018", "system": "Ulusal Tek Bölge Karma (50 MV)"},
        "2022": {"date": "23 Ocak 2022", "system": "Ulusal Tek Bölge Karma (50 MV)"},
        "2026": {"date": "6 Aralık 2026", "system": "Ulusal Tek Bölge Saf Mühür (50 MV)"},
    }
    historical_macro = []
    for yr in ["2013", "2018", "2022", "2026"]:
        reg = safe_int(nat_row[f"Kayitli_Secmen_{yr}"])
        cast = safe_int(nat_row[f"Oy_Kullanan_{yr}"])
        inv = safe_int(sys_nat[f"Gecersiz_Pusula_{yr}"])
        historical_macro.append(
            {
                "year": int(yr),
                "date": systems_desc[yr]["date"],
                "system": systems_desc[yr]["system"],
                "sandik": safe_int(nat_row[f"Sandik_{yr}"]),
                "registered": reg,
                "cast": cast,
                "turnout": safe_num(sys_nat[f"Katilim_{yr}"]),
                "validBallots": cast - inv,
                "invalidBallots": inv,
                "invalidRate": safe_num(sys_nat[f"Gecersiz_Oran_{yr}"]),
                "totalValidVotes": safe_int(nat_row[f"Gecerli_Oy_{yr}"]),
            }
        )

    # Join Full_2026_Adaylar with Sandik_Bazinda_2026 to enrich each row with region & mahalleId
    df_a26["partyCode"] = df_a26["parti_adi_kisa"].map(norm_party_code)
    df_a26["candDistrict"] = df_a26["aday_ilce"].map(UPPER_TO_CANON_ILCE)
    assert df_a26["candDistrict"].isna().sum() == 0

    sandik_lookup = df_s26[["Ilce", "Sandik_No", "Belediye_2026", "Mahalle_Kanonik"]].rename(
        columns={"Ilce": "Bolge", "Sandik_No": "sandikno"}
    )
    df_a26 = df_a26.merge(sandik_lookup, on=["Bolge", "sandikno"], how="left")
    assert df_a26["Mahalle_Kanonik"].isna().sum() == 0
    df_a26["mahalleId"] = [
        mah_id_map[(b, m)] for b, m in zip(df_a26["Bolge"], df_a26["Mahalle_Kanonik"])
    ]
    df_a26["regionId"] = [
        region_id_map[(b, r)] for b, r in zip(df_a26["Bolge"], df_a26["Belediye_2026"])
    ]

    # Precompute party muhur per mahalle (for candidate preference share inside mahalle)
    party_mahalle_muhur: dict[tuple[str, int], int] = {}
    for _, row in df_s26.iterrows():
        mid = mah_id_map[(row.Ilce, row.Mahalle_Kanonik)]
        for p in PARTY_META:
            code = p["code"]
            if code == "BAGIMSIZ":
                continue
            val = int(row[f"{p['csvCol']}_Muhur"])
            party_mahalle_muhur[(code, mid)] = party_mahalle_muhur.get((code, mid), 0) + val

    # Build Candidates (407)
    cand_grp = (
        df_a26.groupby(
            ["partyCode", "parti_adi_kisa", "candDistrict", "pusula_sirasi", "aday_adi"],
            as_index=False,
        )
        .agg(muhur=("muhur", "sum"), tercih=("tercih", "sum"), toplam=("toplam", "sum"))
        .sort_values(["partyCode", "candDistrict", "pusula_sirasi", "aday_adi"])
        .reset_index(drop=True)
    )
    assert len(cand_grp) == 407, f"Expected 407 candidates, got {len(cand_grp)}"

    # Compute prefRank within (partyCode, candDistrict) sorted by tercih desc, pusula_sirasi asc
    cand_grp["prefRank"] = (
        cand_grp.sort_values(["tercih", "pusula_sirasi"], ascending=[False, True])
        .groupby(["partyCode", "candDistrict"])
        .cumcount()
        + 1
    )

    # Assign candidate IDs
    cand_grp["id"] = [f"c{idx:03d}" for idx in range(len(cand_grp))]
    cand_key_to_id = {
        (r.parti_adi_kisa, r.candDistrict, int(r.pusula_sirasi), r.aday_adi): r.id
        for _, r in cand_grp.iterrows()
    }
    df_a26["candId"] = [
        cand_key_to_id[(p, d, int(ps), a)]
        for p, d, ps, a in zip(
            df_a26["parti_adi_kisa"], df_a26["candDistrict"], df_a26["pusula_sirasi"], df_a26["aday_adi"]
        )
    ]

    # Candidate byDistrict, byRegion, byMahalle aggregations
    by_dist_df = (
        df_a26.groupby(["candId", "Bolge"], as_index=False)["tercih"].sum()
    )
    cand_by_dist: dict[str, dict[str, int]] = {}
    for _, r in by_dist_df.iterrows():
        cand_by_dist.setdefault(r.candId, {})[r.Bolge] = int(r.tercih)

    by_reg_df = (
        df_a26.groupby(["candId", "regionId"], as_index=False)["tercih"].sum()
    )
    cand_by_reg: dict[str, dict[str, int]] = {}
    for _, r in by_reg_df.iterrows():
        cand_by_reg.setdefault(r.candId, {})[r.regionId] = int(r.tercih)

    by_mah_df = (
        df_a26.groupby(["candId", "mahalleId"], as_index=False)[["tercih", "toplam"]].sum()
    )
    cand_by_mah: dict[str, list[tuple[int, int]]] = {}
    for _, r in by_mah_df.iterrows():
        val = int(r.tercih) if int(r.tercih) > 0 else int(r.toplam)
        if val > 0:
            cand_by_mah.setdefault(r.candId, []).append((int(r.mahalleId), val))

    mah_lookup_rows = df_mah[["Ilce", "Mahalle_Kanonik"]].to_dict("records")

    candidates_out = []
    cand_mahalle_by_party: dict[str, dict[str, list[list[int]]]] = {
        p["slug"]: {} for p in PARTY_META
    }

    elected_matched = 0
    for _, r in cand_grp.iterrows():
        cid = r.id
        pcode = r.partyCode
        raw_party = r.parti_adi_kisa
        dist = r.candDistrict
        name = r.aday_adi
        is_bag = pcode == "BAGIMSIZ"
        elected = (pcode, dist, name) in elected_set
        if elected:
            elected_matched += 1

        muhur = int(r.muhur)
        tercih = int(r.tercih)
        toplam = int(r.toplam)
        tercih_rate = round(tercih / muhur, 6) if (not is_bag and muhur > 0) else 0.0

        dist_map = {d: cand_by_dist.get(cid, {}).get(d, 0) for d in DISTRICT_ORDER}
        home_tercih = dist_map.get(dist, 0)
        home_share = round(home_tercih / tercih, 6) if tercih > 0 else (1.0 if is_bag else 0.0)

        reg_map = cand_by_reg.get(cid, {})

        mah_list = sorted(cand_by_mah.get(cid, []), key=lambda x: (-x[1], x[0]))
        slug = PARTY_BY_CODE[pcode]["slug"]
        cand_mahalle_by_party[slug][cid] = [[mid, val] for mid, val in mah_list]

        top_mah = []
        for mid, val in mah_list[:15]:
            m_info = mah_lookup_rows[mid]
            pmuhur = party_mahalle_muhur.get((pcode, mid), 0)
            top_mah.append(
                {
                    "mahalleId": mid,
                    "name": m_info["Mahalle_Kanonik"],
                    "district": m_info["Ilce"],
                    "tercih": val,
                    "partyMuhur": pmuhur,
                    "rate": round(val / pmuhur, 6) if pmuhur > 0 else 0.0,
                }
            )

        ballot_rank = int(r.pusula_sirasi)
        pref_rank = int(r.prefRank)
        candidates_out.append(
            {
                "id": cid,
                "party": pcode,
                "rawParty": raw_party,
                "name": name,
                "district": dist,
                "ballotRank": ballot_rank,
                "prefRank": pref_rank,
                "rankDelta": ballot_rank - pref_rank if not is_bag else 0,
                "elected": elected,
                "muhur": muhur,
                "tercih": tercih,
                "toplam": toplam,
                "tercihRate": tercih_rate,
                "homeDistrictShare": home_share,
                "byDistrict": dist_map,
                "byRegion": reg_map,
                "topNeighborhoods": top_mah,
            }
        )

    assert elected_matched == 50, f"Matched {elected_matched} elected MPs instead of 50"

    # Build Districts (6)
    cand_id_lookup = {(c["party"], c["district"], c["name"]): c["id"] for c in candidates_out}
    districts_out = []
    for ilce in DISTRICT_ORDER:
        row_iu = df_iu[df_iu["Bolge"] == ilce].iloc[0]
        row_sys = df_sys[df_sys["Bolge"] == ilce].iloc[0]
        sub_s26 = df_s26[df_s26["Ilce"] == ilce]
        off = district_official[ilce]

        parties26 = {}
        for p in PARTY_META:
            code = p["code"]
            col = p["csvCol"]
            hcol = p["histCol"]
            if code == "BAGIMSIZ":
                votes = int(sub_s26["BAGIMSIZ_Oy"].sum())
                muhur = int(sub_s26["Bagimsiz_Pusula_Sayisi"].sum())
            else:
                votes = int(sub_s26[f"{col}_Gecerli_Oy"].sum())
                muhur = int(sub_s26[f"{col}_Muhur"].sum())
            share26 = float(row_iu[f"{hcol}_Oran_2026"])
            share22 = safe_num(row_iu.get(f"{hcol}_Oran_2022"))
            share13 = safe_num(row_iu.get(f"{hcol}_Oran_2013"))
            parties26[code] = {
                "votes": votes,
                "muhur": muhur,
                "share": round(share26, 6),
                "delta22_26": round((share26 - share22) * 100, 3) if share22 is not None else None,
                "delta13_26": round((share26 - share13) * 100, 3) if share13 is not None else None,
            }

        # Historical series per district
        dist_hist = {}
        for yr in ["2013", "2018", "2022", "2026"]:
            p_shares = {}
            for p in PARTY_META:
                cname = f"{p['histCol']}_Oran_{yr}"
                p_shares[p["code"]] = safe_num(row_iu[cname]) if cname in row_iu.index else None
            dist_hist[yr] = {
                "turnout": safe_num(row_sys[f"Katilim_{yr}"]),
                "invalidRate": safe_num(row_sys[f"Gecersiz_Oran_{yr}"]),
                "registered": safe_int(row_iu[f"Kayitli_Secmen_{yr}"]),
                "cast": safe_int(row_iu[f"Oy_Kullanan_{yr}"]),
                "sandik": safe_int(row_iu[f"Sandik_{yr}"]),
                "shares": p_shares,
            }

        sorted_p = sorted(
            [(code, info["share"]) for code, info in parties26.items()],
            key=lambda x: -x[1],
        )
        winner26, w_share = sorted_p[0]
        runner26, r_share = sorted_p[1]

        elected_ids = [
            cand_id_lookup[(er["party"], ilce, er["name"])] for er in off["electedRows"]
        ]

        districts_out.append(
            {
                "name": ilce,
                "seatsTotal": off["seatsTotal"],
                "seatsByParty": off["seatsByParty"],
                "dhondt": off["dhondt"],
                "sandikCount": int(len(sub_s26)),
                "mahalleCount": int(sub_s26["Mahalle_Kanonik"].nunique()),
                "regionCount": int(sub_s26["Belediye_2026"].nunique()),
                "registered": int(sub_s26["Kayitli_Secmen"].sum()),
                "cast": int(sub_s26["Oy_Kullanan"].sum()),
                "validBallots": int(sub_s26["Gecerli_Pusula"].sum()),
                "invalidBallots": int(sub_s26["Gecersiz_Pusula"].sum()),
                "turnout": safe_num(row_sys["Katilim_2026"]),
                "invalidRate": safe_num(row_sys["Gecersiz_Oran_2026"]),
                "winner2026": winner26,
                "runnerUp2026": runner26,
                "marginPts2026": round((w_share - r_share) * 100, 2),
                "parties2026": parties26,
                "history": dist_hist,
                "electedMPs": elected_ids,
            }
        )

    # Trajectories summary
    trajectories_out = []
    for _, r in df_yor.head(15).iterrows():
        trajectories_out.append(
            {
                "trajectory": str(r["Yorunge_13_18_22_26"]),
                "mahalleCount": int(r["Mahalle_Sayisi"]),
                "mahalleShare": safe_num(r["Mahalle_Payi_Oran"]),
                "registered2026": int(r["Kayitli_Secmen_2026"]),
                "voterShare": safe_num(r["Secmen_Payi_Oran"]),
                "isStronghold": bool(r["Dort_Secim_Kalesi_Mi"]),
                "byDistrict": {
                    "Lefkoşa": int(r["Lefkosa"]),
                    "Gazimağusa": int(r["Gazimagusa"]),
                    "Girne": int(r["Girne"]),
                    "Güzelyurt": int(r["Guzelyurt"]),
                    "İskele": int(r["Iskele"]),
                    "Lefke": int(r["Lefke"]),
                },
            }
        )

    # Build Regions (19 Municipalities)
    regions_out = []
    # Pre-aggregate candidate tercih by regionId
    reg_cand_df = (
        df_a26.groupby(["regionId", "candId"], as_index=False)["tercih"].sum()
    )
    reg_top_cands: dict[str, list[dict[str, Any]]] = {}
    for rid, grp in reg_cand_df.groupby("regionId"):
        top = grp[grp["tercih"] > 0].sort_values("tercih", ascending=False).head(12)
        reg_top_cands[rid] = [
            {"candId": row.candId, "tercih": int(row.tercih)} for _, row in top.iterrows()
        ]

    for (ilce, bel_name), rid in sorted(region_id_map.items(), key=lambda x: (DISTRICT_ORDER.index(x[0][0]), x[0][1])):
        sub = df_s26[(df_s26["Ilce"] == ilce) & (df_s26["Belediye_2026"] == bel_name)]
        reg = int(sub["Kayitli_Secmen"].sum())
        cast = int(sub["Oy_Kullanan"].sum())
        val_b = int(sub["Gecerli_Pusula"].sum())
        inv_b = int(sub["Gecersiz_Pusula"].sum())
        tot_votes50 = int(sub["Toplam_Gecerli_Oy_50"].sum())

        p_data = {}
        for p in PARTY_META:
            code = p["code"]
            col = p["csvCol"]
            if code == "BAGIMSIZ":
                v = int(sub["BAGIMSIZ_Oy"].sum())
                m = int(sub["Bagimsiz_Pusula_Sayisi"].sum())
            else:
                v = int(sub[f"{col}_Gecerli_Oy"].sum())
                m = int(sub[f"{col}_Muhur"].sum())
            p_data[code] = {
                "votes": v,
                "muhur": m,
                "share": round(v / tot_votes50, 6) if tot_votes50 > 0 else 0.0,
            }

        ranked = sorted(p_data.items(), key=lambda x: -x[1]["share"])
        winner, w_obj = ranked[0]
        runner, r_obj = ranked[1]

        regions_out.append(
            {
                "id": rid,
                "name": bel_name,
                "district": ilce,
                "sandikCount": int(len(sub)),
                "mahalleCount": int(sub["Mahalle_Kanonik"].nunique()),
                "registered": reg,
                "cast": cast,
                "validBallots": val_b,
                "invalidBallots": inv_b,
                "turnout": round(cast / reg, 6) if reg > 0 else 0.0,
                "invalidRate": round(inv_b / cast, 6) if cast > 0 else 0.0,
                "winner": winner,
                "runnerUp": runner,
                "marginPts": round((w_obj["share"] - r_obj["share"]) * 100, 2),
                "parties": p_data,
                "topCandidates": reg_top_cands.get(rid, []),
            }
        )

    # Build Neighborhoods (238)
    neighborhoods_out = []
    for idx, r in df_mah.iterrows():
        ilce = r["Ilce"]
        mname = r["Mahalle_Kanonik"]
        bel_name = mah_to_region[(ilce, mname)]
        rid = region_id_map[(ilce, bel_name)]

        shares26 = {}
        deltas22_26 = {}
        for p in PARTY_META:
            code = p["code"]
            hcol = p["histCol"]
            c26 = f"{hcol}_Oran_2026" if code != "BAGIMSIZ" else None
            if code == "BAGIMSIZ":
                tot_esd = float(r["Toplam_Esd_2026"]) if pd.notna(r["Toplam_Esd_2026"]) else 0.0
                bag_oy = float(r["BAGIMSIZ_Oy_2026"]) if pd.notna(r["BAGIMSIZ_Oy_2026"]) else 0.0
                s26 = round((bag_oy / 50.0) / tot_esd, 6) if tot_esd > 0 else 0.0
            else:
                s26 = safe_num(r[c26]) or 0.0
            shares26[code] = s26

            c22 = f"{hcol}_Oran_2022"
            if c22 in r.index and pd.notna(r[c22]):
                deltas22_26[code] = round((s26 - float(r[c22])) * 100, 2)
            else:
                deltas22_26[code] = None

        ranked = sorted(shares26.items(), key=lambda x: -x[1])
        runner26 = ranked[1][0]
        margin26 = round((ranked[0][1] - ranked[1][1]) * 100, 2)

        hist = {}
        for yr in ["2013", "2018", "2022", "2026"]:
            if pd.isna(r[f"Kayitli_Secmen_{yr}"]):
                hist[yr] = None
                continue
            yr_shares = {}
            for code_h in ["CTP", "UBP", "DP", "TDP", "HP", "YDP", "BY", "TAM_PARTI"]:
                col_yr = f"{code_h}_Oran_{yr}"
                if col_yr in r.index and pd.notna(r[col_yr]):
                    key_out = "TAM PARTİ" if code_h == "TAM_PARTI" else code_h
                    yr_shares[key_out] = safe_num(r[col_yr])
            hist[yr] = {
                "sandik": safe_int(r[f"Sandik_Sayisi_{yr}"]),
                "registered": safe_int(r[f"Kayitli_Secmen_{yr}"]),
                "cast": safe_int(r[f"Oy_Kullanan_{yr}"]),
                "turnout": safe_num(r[f"Katilim_Orani_{yr}"]),
                "invalidRate": safe_num(r[f"Gecersiz_Orani_{yr}"]),
                "winner": str(r[f"Kazanan_{yr}"]) if pd.notna(r[f"Kazanan_{yr}"]) else None,
                "shares": yr_shares,
            }

        neighborhoods_out.append(
            {
                "id": int(idx),
                "district": ilce,
                "regionId": rid,
                "regionName": bel_name,
                "name": mname,
                "matchStatus": str(r["Eslesme_Durumu"]),
                "sandik2026": safe_int(r["Sandik_Sayisi_2026"]),
                "registered2026": safe_int(r["Kayitli_Secmen_2026"]),
                "cast2026": safe_int(r["Oy_Kullanan_2026"]),
                "turnout2026": safe_num(r["Katilim_Orani_2026"]),
                "invalidRate2026": safe_num(r["Gecersiz_Orani_2026"]),
                "winner2026": str(r["Kazanan_2026"]),
                "runnerUp2026": runner26,
                "marginPts2026": margin26,
                "trajectory": str(r["Yorunge_13_18_22_26"]),
                "isStronghold": bool(r["Dort_Secim_Kalesi_Mi"]),
                "flipped22_26": bool(r["El_Degistirdi_22_26"]),
                "flipped13_26": bool(r["El_Degistirdi_13_26"]),
                "shares2026": shares26,
                "deltas22_26": deltas22_26,
                "history": hist,
            }
        )

    # Build Ballot Boxes (998)
    ballot_boxes_out = []
    df_s26_sorted = df_s26.sort_values(["Ilce", "Sandik_No"]).reset_index(drop=True)
    for _, r in df_s26_sorted.iterrows():
        ilce = r["Ilce"]
        mname = r["Mahalle_Kanonik"]
        bel_name = r["Belediye_2026"]
        mid = mah_id_map[(ilce, mname)]
        rid = region_id_map[(ilce, bel_name)]

        shares = {}
        muhur = {}
        for p in PARTY_META:
            code = p["code"]
            col = p["csvCol"]
            shares[code] = round(float(r[f"{col}_Oran"]), 6)
            if code == "BAGIMSIZ":
                muhur[code] = int(r["Bagimsiz_Pusula_Sayisi"])
            else:
                muhur[code] = int(r[f"{col}_Muhur"])

        ballot_boxes_out.append(
            {
                "district": ilce,
                "regionId": rid,
                "regionName": bel_name,
                "mahalle": mname,
                "mahalleId": mid,
                "sandikNo": int(r["Sandik_No"]),
                "registered": int(r["Kayitli_Secmen"]),
                "cast": int(r["Oy_Kullanan"]),
                "valid": int(r["Gecerli_Pusula"]),
                "invalid": int(r["Gecersiz_Pusula"]),
                "turnout": round(float(r["Katilim_Orani"]), 6),
                "invalidRate": round(float(r["Gecersiz_Orani"]), 6),
                "winner": str(r["Kazanan_Parti"]),
                "runnerUp": str(r["Ikinci_Parti"]),
                "marginPts": round(float(r["Birinci_Ikinci_Fark_Puan"]), 2),
                "shares": shares,
                "muhur": muhur,
            }
        )

    # Write JSON files compactly (no unnecessary indentation whitespace for fast network load)
    meta_out = {
        "election": {
            "title": "6 Aralık 2026 KKTC Milletvekilliği Erken Genel Seçimi",
            "shortTitle": "KKTC Seçim Analizi 2026",
            "date": "6 Aralık 2026",
            "thresholdPct": 5.0,
            "thresholdVotes": 381580.7,
            "totalSeats": 50,
            "majoritySeats": 26,
            "totalSandik": 998,
            "registeredVoters": 227642,
            "votersCast": 161632,
            "turnout": round(float(sys_nat["Katilim_2026"]), 6),
            "validBallots": 152824,
            "invalidBallots": 8808,
            "invalidRate": round(float(sys_nat["Gecersiz_Oran_2026"]), 6),
            "totalValidVotes": 7631614,
            "githubRepo": "RYucel/kktc-secim-2026",
            "githubBranch": "main",
            "sourceLabel": "YSK Resmi Kesin Seçim Sonuçları (2013–2026)",
        },
        "parties": parties_out,
        "historicalMacro": historical_macro,
        "districts": districts_out,
        "trajectories": trajectories_out,
    }

    def write_json(path: Path, obj: Any) -> int:
        txt = json.dumps(obj, ensure_ascii=False, separators=(",", ":"))
        path.write_text(txt, encoding="utf-8")
        return path.stat().st_size

    sizes = {
        "meta.json": write_json(DATA_OUT / "meta.json", meta_out),
        "regions.json": write_json(DATA_OUT / "regions.json", regions_out),
        "neighborhoods.json": write_json(DATA_OUT / "neighborhoods.json", neighborhoods_out),
        "ballot_boxes.json": write_json(DATA_OUT / "ballot_boxes.json", ballot_boxes_out),
        "candidates.json": write_json(DATA_OUT / "candidates.json", candidates_out),
    }

    for slug, mapping in cand_mahalle_by_party.items():
        sz = write_json(CAND_MAHALLE_OUT / f"{slug}.json", mapping)
        sizes[f"cand_mahalle/{slug}.json"] = sz

    print("\n=== BUILD COMPLETE ===")
    total_bytes = sum(sizes.values())
    for k, v in sizes.items():
        print(f"  {k:30s}: {v/1024:7.1f} KB")
    print(f"  TOTAL JSON PAYLOAD          : {total_bytes/1024:7.1f} KB")


if __name__ == "__main__":
    build_datasets()
