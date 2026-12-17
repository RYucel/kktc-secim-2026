#!/usr/bin/env python3
"""Build unified multi-year (2003, 2005, 2009, 2013, 2018, 2022, 2026) JSON datasets and historical party badges."""

from __future__ import annotations

import json
import math
import re
import shutil
from pathlib import Path
from typing import Any

import fitz
import pandas as pd
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
WORKSPACE = ROOT.parent

DATA_OUT = ROOT / "data"
YEARS_OUT = DATA_OUT / "years"
LOGOS_OUT = ROOT / "assets" / "logos"

KARS_DIR = WORKSPACE / "Analiz_2013_2018_2022_2026" / "karsilastirma"
V2009_DIR = WORKSPACE / "Analiz_2013_2018_2022_2026" / "veri_2009"
XLS_2003_2005 = WORKSPACE / "Sonuclar_2003_2009.xls"
PDF_DIR = WORKSPACE / "Seçim Sonuçları" / "Milletvekilliği"

CSV_2013_ADAY = WORKSPACE / "Analiz_2013_2018_2022_2026" / "veri_2013" / "Full_2013_Adaylar.csv"
CSV_2018_ADAY = WORKSPACE / "Analiz_2018_2022_2026" / "veri_2018" / "Full_2018_Adaylar.csv"
XLSX_2022_FULL = Path(
    r"E:\SFAD_calisma\SFAD_calisma\DATA\2022_sonuclar\secim_sonuclari_ocak_2022_v2\Secim Sonuclari\Full.xlsx"
)
CSV_2026_ADAY = WORKSPACE / "Analiz_2026_vs_2022" / "veri_2026" / "Full_2026_Adaylar.csv"

DISTRICT_PDFS_2026 = {
    "Lefkoşa": PDF_DIR / "LEFKOSA_ILCESI_MILLETVEKILLIGI_SECIM_SONUCLARI.pdf",
    "Gazimağusa": PDF_DIR / "GAZIMAGUSA_ILCESI_MILLETVEKILLIGI_SECIM_SONUCLARI.pdf",
    "Girne": PDF_DIR / "GIRNE_ILCESI_MILLETVEKILLIGI_SECIM_SONUCLARI.pdf",
    "Güzelyurt": PDF_DIR / "GUZELYURT_ILCESI_MILLETVEKILLIGI_SECIM_SONUCLARI.pdf",
    "İskele": PDF_DIR / "ISKELE_ILCESI_MILLETVEKILLIGI_SECIM_SONUCLARI.pdf",
    "Lefke": PDF_DIR / "LEFKE_ILCESI_MILLETVEKILLIGI_SECIM_SONUCLARI (3).pdf",
}

DISTRICT_ORDER = ["Lefkoşa", "Gazimağusa", "Girne", "İskele", "Güzelyurt", "Lefke"]

UPPER_TO_CANON_ILCE = {
    "LEFKOŞA": "Lefkoşa",
    "GAZİMAĞUSA": "Gazimağusa",
    "GİRNE": "Girne",
    "GÜZELYURT": "Güzelyurt",
    "İSKELE": "İskele",
    "LEFKE": "Lefke",
}

ASCII_BOLGE_2022 = {
    "Lefkosa": "Lefkoşa",
    "Magusa": "Gazimağusa",
    "Girne": "Girne",
    "Guzelyurt": "Güzelyurt",
    "Iskele": "İskele",
    "Lefke": "Lefke",
}

ALL_PARTIES_CATALOG: dict[str, dict[str, str]] = {
    "CTP": {
        "fullName": "Cumhuriyetçi Türk Partisi",
        "color": "#2E8B57",
        "slug": "ctp",
        "logo": "assets/logos/ctp.png",
        "histCol": "CTP",
    },
    "UBP": {
        "fullName": "Ulusal Birlik Partisi",
        "color": "#E67E22",
        "slug": "ubp",
        "logo": "assets/logos/ubp.png",
        "histCol": "UBP",
    },
    "TDP": {
        "fullName": "Toplumcu Demokrasi Partisi",
        "color": "#2563EB",
        "slug": "tdp",
        "logo": "assets/logos/tdp.png",
        "histCol": "TDP",
    },
    "YDP": {
        "fullName": "Yeniden Doğuş Partisi",
        "color": "#B91C1C",
        "slug": "ydp",
        "logo": "assets/logos/ydp.png",
        "histCol": "YDP",
    },
    "DP": {
        "fullName": "Demokrat Parti",
        "color": "#0891B2",
        "slug": "dp",
        "logo": "assets/logos/dp.png",
        "histCol": "DP",
    },
    "HP": {
        "fullName": "Halkın Partisi",
        "color": "#7C3AED",
        "slug": "hp",
        "logo": "assets/logos/hp.png",
        "histCol": "HP",
    },
    "TAM PARTİ": {
        "fullName": "Toplumsal Adalet ve Mücadele Partisi",
        "color": "#D97706",
        "slug": "tam",
        "logo": "assets/logos/tam.png",
        "histCol": "TAM_PARTI",
    },
    "BY": {
        "fullName": "Bağımsızlık Yolu",
        "color": "#BE185D",
        "slug": "by",
        "logo": "assets/logos/by.png",
        "histCol": "BY",
    },
    "BKP": {
        "fullName": "Birleşik Kıbrıs Partisi",
        "color": "#C0392B",
        "slug": "bkp",
        "logo": "assets/logos/bkp.png",
        "histCol": "BKP",
    },
    "TKP-YG": {
        "fullName": "Toplumcu Kurtuluş Partisi Yeni Güçler",
        "color": "#D35400",
        "slug": "tkp-yg",
        "logo": "assets/logos/tkp-yg.png",
        "histCol": "TKPYG",
    },
    "TKP": {
        "fullName": "Toplumcu Kurtuluş Partisi",
        "color": "#E11D48",
        "slug": "tkp",
        "logo": "assets/logos/tkp.png",
        "histCol": "TKP",
    },
    "MDP": {
        "fullName": "Milliyetçi Demokrasi Partisi",
        "color": "#1E3A8A",
        "slug": "mdp",
        "logo": "assets/logos/mdp.png",
        "histCol": "MDP",
    },
    "ÖRP": {
        "fullName": "Özgürlük ve Reform Partisi",
        "color": "#0F766E",
        "slug": "orp",
        "logo": "assets/logos/orp.png",
        "histCol": "ORP",
    },
    "HİS": {
        "fullName": "Halk İçin Siyaset Partisi",
        "color": "#9333EA",
        "slug": "his",
        "logo": "assets/logos/his.png",
        "histCol": "HIS",
    },
    "BDH": {
        "fullName": "Barış ve Demokrasi Hareketi",
        "color": "#0369A1",
        "slug": "bdh",
        "logo": "assets/logos/bdh.png",
        "histCol": "BDH",
    },
    "MBP": {
        "fullName": "Milliyetçi Barış Partisi",
        "color": "#991B1B",
        "slug": "mbp",
        "logo": "assets/logos/mbp.png",
        "histCol": "MBP",
    },
    "ÇABP": {
        "fullName": "Çözüm ve Avrupa Birliği Partisi",
        "color": "#4F46E5",
        "slug": "cabp",
        "logo": "assets/logos/cabp.png",
        "histCol": "CABP",
    },
    "KAP": {
        "fullName": "Kıbrıs Adalet Partisi",
        "color": "#475569",
        "slug": "kap",
        "logo": "assets/logos/kap.png",
        "histCol": "KAP",
    },
    "YP": {
        "fullName": "Yeni Parti",
        "color": "#0D9488",
        "slug": "yp",
        "logo": "assets/logos/yp.png",
        "histCol": "YP",
    },
    "MAP": {
        "fullName": "Milliyetçi Adalet Partisi",
        "color": "#7F1D1D",
        "slug": "map",
        "logo": "assets/logos/map.png",
        "histCol": "MAP",
    },
    "BAGIMSIZ": {
        "fullName": "Bağımsız Adaylar",
        "color": "#64748B",
        "slug": "bagimsiz",
        "logo": "assets/logos/bagimsiz.png",
        "histCol": "BAGIMSIZ",
    },
}

HISTORICAL_BADGES = [
    ("bkp", "BKP", "#C0392B"),
    ("tkp-yg", "TKP\nYG", "#D35400"),
    ("tkp", "TKP", "#E11D48"),
    ("mdp", "MDP", "#1E3A8A"),
    ("orp", "ÖRP", "#0F766E"),
    ("his", "HİS", "#9333EA"),
    ("bdh", "BDH", "#0369A1"),
    ("mbp", "MBP", "#991B1B"),
    ("cabp", "ÇABP", "#4F46E5"),
    ("kap", "KAP", "#475569"),
    ("yp", "YP", "#0D9488"),
    ("map", "MAP", "#7F1D1D"),
]

# Official 50 elected MPs from YSK 14 Aralık 2003 & 20 Şubat 2005 Official Gazettes
ELECTED_MPS_LEGACY: dict[int, dict[str, list[dict[str, str]]]] = {
    2003: {
        "Lefkoşa": [
            {"party": "CTP", "name": "Mehmet Ali Talat"},
            {"party": "CTP", "name": "Dr. Ahmet Gülle"},
            {"party": "CTP", "name": "Kadri Fellahoğlu"},
            {"party": "CTP", "name": "Ahmet Barçın"},
            {"party": "CTP", "name": "Ali Seylani"},
            {"party": "CTP", "name": "Özdil Nami"},
            {"party": "UBP", "name": "Tahsin Ertuğruloğlu"},
            {"party": "UBP", "name": "Hüseyin Özgürgün"},
            {"party": "UBP", "name": "İrsen Küçük"},
            {"party": "UBP", "name": "Hasan Taçoy"},
            {"party": "UBP", "name": "Dt. Şerife Ünverdi"},
            {"party": "BDH", "name": "Mustafa Akıncı"},
            {"party": "BDH", "name": "İzzet İzcan"},
            {"party": "BDH", "name": "Dr. Mehmet Çakıcı"},
            {"party": "DP", "name": "Dr. Mustafa Şenol Arabacıoğlu"},
            {"party": "DP", "name": "Serdar Denktaş"},
        ],
        "Gazimağusa": [
            {"party": "UBP", "name": "Dr. Derviş Eroğlu"},
            {"party": "UBP", "name": "Mehmet Bayram"},
            {"party": "UBP", "name": "Erdem Özaşkın"},
            {"party": "UBP", "name": "Turgay Avcı"},
            {"party": "UBP", "name": "İsmail Arter"},
            {"party": "CTP", "name": "Mustafa Ferdi Soyer"},
            {"party": "CTP", "name": "Sonay Masaroğulları"},
            {"party": "CTP", "name": "Dr. Okan Dağlı"},
            {"party": "CTP", "name": "Dr. Arif Albayrak"},
            {"party": "CTP", "name": "Nuri Çevikel"},
            {"party": "DP", "name": "Dr. Ahmet Kaşif"},
            {"party": "DP", "name": "Dr. Hatice Faydalı"},
            {"party": "BDH", "name": "Hüseyin Angolemli"},
        ],
        "Girne": [
            {"party": "CTP", "name": "Dr. Salih İzbul"},
            {"party": "CTP", "name": "Ömer Soyer Kalyoncu"},
            {"party": "CTP", "name": "Dr. Gülboy Beydağlı"},
            {"party": "CTP", "name": "Bayram Karaman"},
            {"party": "UBP", "name": "Dr. Salih Miroğlu"},
            {"party": "UBP", "name": "Dr. Esat Ergün Serdaroğlu"},
            {"party": "UBP", "name": "Dr. Hasan Bozer"},
            {"party": "DP", "name": "Dt. Ünal Üstel"},
            {"party": "BDH", "name": "Halil Sadrazam"},
        ],
        "Güzelyurt": [
            {"party": "CTP", "name": "Dr. Fatma Ekenoğlu"},
            {"party": "CTP", "name": "Mehmet Çağlar"},
            {"party": "CTP", "name": "Doğan Şahali"},
            {"party": "UBP", "name": "Erdoğan Şanlıdağ"},
            {"party": "UBP", "name": "Türkay Tokel"},
            {"party": "BDH", "name": "Tahsin Mertekci"},
            {"party": "DP", "name": "Hüseyin Yalçın Öztoprak"},
        ],
        "İskele": [
            {"party": "UBP", "name": "Hüseyin Alanlı"},
            {"party": "UBP", "name": "Nazım Çavuşoğlu"},
            {"party": "UBP", "name": "Kemal Yılmaz"},
            {"party": "DP", "name": "Mustafa Gökmen"},
            {"party": "CTP", "name": "Mehmet Ceylanlı"},
        ],
        "Lefke": [],
    },
    2005: {
        "Lefkoşa": [
            {"party": "CTP", "name": "Mehmet Ali Talat"},
            {"party": "CTP", "name": "Özdil Nami"},
            {"party": "CTP", "name": "Dr. Ahmet Gülle"},
            {"party": "CTP", "name": "Ahmet Barçın"},
            {"party": "CTP", "name": "Kadri Fellahoğlu"},
            {"party": "CTP", "name": "Dr. Mustafa Yektaoğlu"},
            {"party": "CTP", "name": "Ali Seylani"},
            {"party": "CTP", "name": "Alpay Afşaroğlu"},
            {"party": "UBP", "name": "Hüseyin Özgürgün"},
            {"party": "UBP", "name": "Tahsin Ertuğruloğlu"},
            {"party": "UBP", "name": "Dt. Şerife Ünverdi"},
            {"party": "UBP", "name": "Hasan Taçoy"},
            {"party": "UBP", "name": "İrsen Küçük"},
            {"party": "DP", "name": "Dr. Mustafa Şenol Arabacıoğlu"},
            {"party": "DP", "name": "Serdar Denktaş"},
            {"party": "BDH", "name": "Mustafa Akıncı"},
        ],
        "Gazimağusa": [
            {"party": "CTP", "name": "Mustafa Ferdi Soyer"},
            {"party": "CTP", "name": "Dr. Okan Dağlı"},
            {"party": "CTP", "name": "Sonay Adem"},
            {"party": "CTP", "name": "Dr. Arif Albayrak"},
            {"party": "CTP", "name": "Teberrüken Uluçay"},
            {"party": "CTP", "name": "Ali Gulle"},
            {"party": "UBP", "name": "Dr. Derviş Eroğlu"},
            {"party": "UBP", "name": "Mehmet Bayram"},
            {"party": "UBP", "name": "Dr. Ahmet Kaşif"},
            {"party": "UBP", "name": "Turgay Avcı"},
            {"party": "UBP", "name": "Erdem Özaşkın"},
            {"party": "DP", "name": "Dr. Ertuğrul Hasipoğlu"},
            {"party": "DP", "name": "Dr. Hatice Faydalı"},
        ],
        "Girne": [
            {"party": "CTP", "name": "Dr. Salih İzbul"},
            {"party": "CTP", "name": "Ömer Soyer Kalyoncu"},
            {"party": "CTP", "name": "Dr. Abbas Sınay"},
            {"party": "CTP", "name": "Bayram Karaman"},
            {"party": "UBP", "name": "Dr. Salih Miroğlu"},
            {"party": "UBP", "name": "Dr. Hasan Bozer"},
            {"party": "UBP", "name": "Dr. Esat Ergün Serdaroğlu"},
            {"party": "UBP", "name": "Hüseyin Kayım"},
            {"party": "DP", "name": "Dr. Mehmet Arif Tancer"},
        ],
        "Güzelyurt": [
            {"party": "CTP", "name": "Dr. Fatma Ekenoğlu"},
            {"party": "CTP", "name": "Ramadan Gilanlıoğulları"},
            {"party": "CTP", "name": "Mehmet Çağlar"},
            {"party": "CTP", "name": "Dr. Nazım Beratlı"},
            {"party": "UBP", "name": "Kemal Dürüst"},
            {"party": "UBP", "name": "Türkay Tokel"},
            {"party": "UBP", "name": "Erdoğan Şanlıdağ"},
        ],
        "İskele": [
            {"party": "CTP", "name": "Mehmet Ceylanlı"},
            {"party": "CTP", "name": "Önder Sennaroğlu"},
            {"party": "UBP", "name": "Hüseyin Alanlı"},
            {"party": "UBP", "name": "Nazım Çavuşoğlu"},
            {"party": "DP", "name": "Mustafa Gökmen"},
        ],
        "Lefke": [],
    },
}

TR_UPPER = str.maketrans({"i": "İ", "ı": "I", "ğ": "Ğ", "ü": "Ü", "ş": "Ş", "ö": "Ö", "ç": "Ç"})
KNOWN_MUNICIPALITIES = [
    "GAZİMAĞUSA", "GAZİMAGUSA", "YENİBOĞAZİÇİ", "AKDOĞAN", "BEYARMUDU", "GEÇİTKALE",
    "İNÖNÜ", "PAŞAKÖY", "PİLE", "SERDARLI", "TATLISU", "VADİLİ",
    "LEFKOŞA", "DEĞİRMENLİK", "GÖNYELİ", "ALAYKÖY", "AKINCILAR", "LÜROJİNA",
    "GİRNE", "ALSANCAK", "LAPTA", "ÇATALKÖY", "DİKMEN", "ESENTEPE",
    "GÜZELYURT", "İSKELE", "BÜYÜKKONUK", "DİPKARPAZ", "MEHMETÇİK", "MEHMETCİK",
    "YENİERENKÖY", "YENİ ERENKÖY", "ERENKÖY - KARPAZ", "LEFKE",
]


def tr_upper(s: str) -> str:
    return str(s).translate(TR_UPPER).upper()


def canonical_mahalle_2009(ilce: str, raw_sc: str) -> str:
    s = tr_upper(str(raw_sc).strip())
    s = re.sub(r"\s*[–—-]\s*", " - ", s)
    if " - " in s:
        part = s.rsplit(" - ", 1)[-1].strip()
    else:
        part = re.sub(r"\s+", " ", s).strip()
        for mun in sorted(KNOWN_MUNICIPALITIES, key=len, reverse=True):
            if part.startswith(mun + " ") and part != mun:
                rem = part[len(mun):].strip()
                if mun == "İSKELE" and rem.startswith("MERKEZ"):
                    break
                part = rem
                break
    part = part.replace(".", " ")
    part = re.sub(r"\s+", " ", part).strip()
    part = re.sub(r"\s+(DEĞ|GÜZ|LAPTA|ASANCA|ALS)$", "", part).strip()
    part = re.sub(r"\s+(MAH|MAHALLESİ|MH)$", "", part).strip()

    exact_map = {
        ("Gazimağusa", "YENİ BOĞAZİÇİ"): "YENİBOĞAZİÇİ",
        ("Gazimağusa", "LALA MUSTAFA"): "LALA MUSTAFAPAŞA",
        ("Gazimağusa", "LALA MUSTAFA PAŞA"): "LALA MUSTAFAPAŞA",
        ("Gazimağusa", "PERTEV PAŞA"): "PERTEVPAŞA",
        ("Gazimağusa", "MUTLUKAYA"): "MUTLUYAKA",
        ("Gazimağusa", "DUMPLUPINAR"): "DUMLUPINAR",
        ("Girne", "CAĞLAYAN"): "ÇAĞLAYAN",
        ("Girne", "ZEYTİNLİK KÖYÜ"): "ZEYTİNLİK KÖY",
        ("Girne", "AŞ DİKMEN"): "AŞAĞI DİKMEN",
        ("Girne", "AŞDİKMEN"): "AŞAĞI DİKMEN",
        ("Girne", "AŞ GİRNE"): "AŞAĞI GİRNE",
        ("Girne", "AŞGİRNE"): "AŞAĞI GİRNE",
        ("Girne", "AŞ TAŞKENT"): "AŞAĞI TAŞKENT",
        ("Girne", "AŞTAŞKENT"): "AŞAĞI TAŞKENT",
        ("Girne", "Y DİKMEN"): "YUKARI DİKMEN",
        ("Girne", "YDİKMEN"): "YUKARI DİKMEN",
        ("Girne", "Y TAŞKENT"): "YUKARI TAŞKENT",
        ("Girne", "YTAŞKENT"): "YUKARI TAŞKENT",
        ("Girne", "YK GİRNE"): "YUKARI GİRNE (BİRLEŞİK)",
        ("Girne", "Y GİRNE"): "YUKARI GİRNE (BİRLEŞİK)",
        ("Girne", "YUKARI GİRNE"): "YUKARI GİRNE (BİRLEŞİK)",
        ("Girne", "YUKARI GİRNE DEĞİRMENTAŞI"): "YUKARI GİRNE (BİRLEŞİK)",
        ("Girne", "YUKARI GİRNE ESKİ TÜRK"): "YUKARI GİRNE (BİRLEŞİK)",
        ("Girne", "YUKARI GİRNE ÇİFTLİKLER"): "YUKARI GİRNE (BİRLEŞİK)",
        ("Güzelyurt", "AŞ BOSTANCI"): "AŞAĞI BOSTANCI",
        ("Güzelyurt", "AŞBOSTANCI"): "AŞAĞI BOSTANCI",
        ("Güzelyurt", "Y BOSTANCI"): "YUKARI BOSTANCI",
        ("Güzelyurt", "YBOSTANCI"): "YUKARI BOSTANCI",
        ("Güzelyurt", "LALA M PAŞA"): "LALA MUSTAFA PAŞA",
        ("Güzelyurt", "LALA MPAŞA"): "LALA MUSTAFA PAŞA",
        ("Güzelyurt", "GÜZELYURTYAYLA"): "YAYLA",
        ("Güzelyurt", "YAYLA MAH GÜZELYURT"): "YAYLA",
        ("Güzelyurt", "İSMETPAŞA"): "İSMET PAŞA",
        ("Lefkoşa", "K KAYMAKLI"): "KÜÇÜK KAYMAKLI",
        ("Lefkoşa", "MAHMUTPAŞA"): "MAHMUT PAŞA",
        ("Lefkoşa", "MEHMETCİK"): "MEHMETÇİK",
        ("Lefkoşa", "HAYDAR PAŞA"): "HAYDARPAŞA",
        ("Lefkoşa", "MİNARELİ"): "MİNARELİKÖY",
        ("Lefkoşa", "İPLİKPAZARI"): "İPLİKPAZARI/KORKUTEFENDİ",
        ("Lefkoşa", "İPLİKPAZARI/K EFENDİ"): "İPLİKPAZARI/KORKUTEFENDİ",
        ("Lefkoşa", "İPLİKPAZARI/KEFENDİ"): "İPLİKPAZARI/KORKUTEFENDİ",
        ("Lefkoşa", "İPLİKPAZARI / KORKUT EFENDİ"): "İPLİKPAZARI/KORKUTEFENDİ",
        ("İskele", "CEVİZLİ"): "BAHÇELER (CEVİZLİ)",
        ("İskele", "BAHÇELER MAH (CEVİZLİ)"): "BAHÇELER (CEVİZLİ)",
        ("İskele", "TOPCUKÖY"): "TOPÇUKÖY",
        ("İskele", "MEHMETCİK"): "MEHMETÇİK",
        ("İskele", "SANCARPAŞA"): "SANCAR PAŞA",
        ("İskele", "YENİERENKÖY"): "YENİ ERENKÖY",
        ("İskele", "ERSİNPAŞA"): "ERSİN PAŞA",
    }
    return exact_map.get((ilce, part), part)


def load_legacy_2003_2005(
    yr: int,
    mah_id_map: dict[tuple[str, str], int],
    lefke_mahs: set[str],
) -> tuple[pd.DataFrame, dict[str, Any], dict[str, dict[str, Any]], dict[tuple[str, str], dict[str, Any]]]:
    """Load official sandik-level 2003 or 2005 sheets from Sonuclar_2003_2009.xls."""
    import xlrd

    wb = xlrd.open_workbook(str(XLS_2003_2005))
    if yr == 2003:
        sheet_specs = [
            ("Lefkoşa2003", "Lefkoşa", 16),
            ("Gazimağusa2003", "Gazimağusa", 13),
            ("Girne2003", "Girne", 9),
            ("Güzelyurt2003", "Güzelyurt", 7),
            ("İskele2003", "İskele", 5),
        ]
        parties_yr = ["CTP", "UBP", "BDH", "DP", "MBP", "ÇABP", "KAP"]
        has_bag = False
    else:
        sheet_specs = [
            ("2005_LEFKOŞA", "Lefkoşa", 16),
            ("2005_GAZİMAĞUSA", "Gazimağusa", 13),
            ("2005_GİRNE", "Girne", 9),
            ("2005_GÜZELYURT", "Güzelyurt", 7),
            ("2005_İSKELE", "İskele", 5),
        ]
        parties_yr = ["CTP", "UBP", "DP", "BDH", "TKP", "YP", "MAP"]
        has_bag = True

    sandik_rows: list[dict[str, Any]] = []
    for sh_name, ilce_resmi, mv_carpan in sheet_specs:
        sh = wb.sheet_by_name(sh_name)
        headers = [str(sh.cell_value(0, c)).strip() for c in range(sh.ncols)]
        col_idx = {h: idx for idx, h in enumerate(headers) if h}

        for r in range(1, sh.nrows):
            sno_raw = sh.cell_value(r, 0)
            if not (isinstance(sno_raw, (int, float)) and sno_raw > 0):
                continue
            sno = int(round(float(sno_raw)))
            raw_sc = str(sh.cell_value(r, 1)).strip()
            cm_try = canonical_mahalle_2009(ilce_resmi, raw_sc)
            if ilce_resmi == "Güzelyurt" and (tr_upper(raw_sc).startswith("LEFKE") or cm_try in lefke_mahs):
                ilce_mod = "Lefke"
                mah_canon = canonical_mahalle_2009("Lefke", raw_sc)
            else:
                ilce_mod = ilce_resmi
                mah_canon = cm_try
            assert (ilce_mod, mah_canon) in mah_id_map, f"{yr} unmatched mahalle: {(ilce_mod, raw_sc, mah_canon)}"

            reg = safe_int(sh.cell_value(r, 2))
            cast = safe_int(sh.cell_value(r, 3))
            inv = safe_int(sh.cell_value(r, 5))
            # Enforce valid + invalid == cast (e.g. İskele 2003 S39 Zeybekköy had 23 cast / 24 valid / 0 invalid)
            val_b = cast - inv

            row_out: dict[str, Any] = {
                "Ilce": ilce_mod,
                "Ilce_Resmi": ilce_resmi,
                "Sandik_No": sno,
                "Mahalle_Kanonik": mah_canon,
                "MV_Carpan": mv_carpan,
                "Kayitli_Secmen": reg,
                "Oy_Kullanan": cast,
                "Gecerli_Pusula": val_b,
                "Gecersiz_Pusula": inv,
                "Katilim_Orani": cast / reg if reg > 0 else 0.0,
                "Gecersiz_Orani": inv / cast if cast > 0 else 0.0,
            }
            tot_v = 0
            for p in parties_yr:
                v = safe_int(sh.cell_value(r, col_idx[p])) if p in col_idx else 0
                row_out[f"{p}_Gecerli_Oy"] = v
                row_out[f"{p}_Secmen_Esd"] = v / mv_carpan
                tot_v += v
            bag_v = safe_int(sh.cell_value(r, col_idx["BAĞ"])) if (has_bag and "BAĞ" in col_idx) else 0
            row_out["BAGIMSIZ_Oy"] = bag_v
            row_out["BAGIMSIZ_Secmen_Esd"] = bag_v / mv_carpan
            tot_v += bag_v
            row_out["Toplam_Gecerli_Oy"] = tot_v
            row_out["Toplam_Secmen_Esd"] = tot_v / mv_carpan

            for p in parties_yr:
                row_out[f"{p}_Oran"] = row_out[f"{p}_Gecerli_Oy"] / tot_v if tot_v > 0 else 0.0
            row_out["BAGIMSIZ_Oran"] = bag_v / tot_v if tot_v > 0 else 0.0

            ranked = sorted([(p, row_out[f"{p}_Gecerli_Oy"]) for p in parties_yr], key=lambda x: (-x[1], x[0]))
            row_out["Kazanan_Parti"] = ranked[0][0]
            row_out["Ikinci_Parti"] = ranked[1][0]
            row_out["Birinci_Ikinci_Fark_Puan"] = (ranked[0][1] - ranked[1][1]) / tot_v * 100.0 if tot_v > 0 else 0.0
            sandik_rows.append(row_out)

    df_s = pd.DataFrame(sandik_rows)
    tot_reg = int(df_s["Kayitli_Secmen"].sum())
    tot_cast = int(df_s["Oy_Kullanan"].sum())
    tot_inv = int(df_s["Gecersiz_Pusula"].sum())
    tot_valid_v = int(df_s["Toplam_Gecerli_Oy"].sum())
    nat_shares: dict[str, float] = {p: float(df_s[f"{p}_Gecerli_Oy"].sum()) / tot_valid_v for p in parties_yr}
    if has_bag:
        nat_shares["BAGIMSIZ"] = float(df_s["BAGIMSIZ_Oy"].sum()) / tot_valid_v
    nat_summary = {
        "sandik": len(df_s),
        "registered": tot_reg,
        "cast": tot_cast,
        "turnout": tot_cast / tot_reg,
        "validBallots": tot_cast - tot_inv,
        "invalidBallots": tot_inv,
        "invalidRate": tot_inv / tot_cast,
        "totalValidVotes": tot_valid_v,
        "shares": nat_shares,
    }

    dist_summary: dict[str, dict[str, Any]] = {}
    for ilce in DISTRICT_ORDER:
        sub = df_s[df_s["Ilce"] == ilce]
        d_reg = int(sub["Kayitli_Secmen"].sum())
        d_cast = int(sub["Oy_Kullanan"].sum())
        d_inv = int(sub["Gecersiz_Pusula"].sum())
        d_tot = int(sub["Toplam_Gecerli_Oy"].sum())
        d_shares = {p: float(sub[f"{p}_Gecerli_Oy"].sum()) / d_tot if d_tot > 0 else 0.0 for p in parties_yr}
        if has_bag:
            d_shares["BAGIMSIZ"] = float(sub["BAGIMSIZ_Oy"].sum()) / d_tot if d_tot > 0 else 0.0
        dist_summary[ilce] = {
            "sandik": len(sub),
            "registered": d_reg,
            "cast": d_cast,
            "turnout": d_cast / d_reg if d_reg > 0 else 0.0,
            "invalidRate": d_inv / d_cast if d_cast > 0 else 0.0,
            "shares": d_shares,
        }

    mah_summary: dict[tuple[str, str], dict[str, Any]] = {}
    for (ilce, mname), sub in df_s.groupby(["Ilce", "Mahalle_Kanonik"]):
        m_reg = int(sub["Kayitli_Secmen"].sum())
        m_cast = int(sub["Oy_Kullanan"].sum())
        m_inv = int(sub["Gecersiz_Pusula"].sum())
        m_tot = int(sub["Toplam_Gecerli_Oy"].sum())
        m_shares = {p: float(sub[f"{p}_Gecerli_Oy"].sum()) / m_tot if m_tot > 0 else 0.0 for p in parties_yr}
        if has_bag:
            m_shares["BAGIMSIZ"] = float(sub["BAGIMSIZ_Oy"].sum()) / m_tot if m_tot > 0 else 0.0
        ranked = sorted([(p, m_shares[p]) for p in parties_yr], key=lambda x: (-x[1], x[0]))
        mah_summary[(ilce, mname)] = {
            "sandik": len(sub),
            "registered": m_reg,
            "cast": m_cast,
            "turnout": m_cast / m_reg if m_reg > 0 else 0.0,
            "invalidRate": m_inv / m_cast if m_cast > 0 else 0.0,
            "winner": ranked[0][0],
            "runnerUp": ranked[1][0],
            "marginPts": round((ranked[0][1] - ranked[1][1]) * 100.0, 2),
            "shares": m_shares,
        }

    return df_s, nat_summary, dist_summary, mah_summary


def load_2009_datasets(mah_id_map: dict[tuple[str, str], int]) -> tuple[pd.DataFrame, pd.DataFrame, dict[str, Any], dict[str, dict[str, Any]], dict[tuple[str, str], dict[str, Any]]]:
    """Load official YSK 19 Nisan 2009 partilerin_oylari.xls & adaylarin_oylari.xls."""
    xl_p = pd.ExcelFile(V2009_DIR / "partilerin_oylari.xls")
    xl_a = pd.ExcelFile(V2009_DIR / "adaylarin_oylari.xls")

    parties_09 = ["UBP", "CTP", "DP", "TDP", "ÖRP", "BKP", "HİS"]
    fixed_cols = {
        "Sandık No", "Seçim Çevresi", "Kayıtlı Seçmen Sayısı", "Oy Kullanan Seçmen Sayısı",
        "Sandıktan Çıkan Oy Pusulası Sayısı", "122. Maddeye Göre Yakılarak İptal Edilen Oy Pusulası Sayısı",
        "Kullanılma-dığından İptal Edilerek Saklanan Oy Pusulası Sayısı",
        "Geçerli Oy Pusulası Sayısı", "Geçersiz Oy Pusulası Sayısı",
        *parties_09,
    }
    dist_specs = [
        ("LEFKOŞA", "Lefkoşa", 16),
        ("GAZİMAĞUSA", "Gazimağusa", 13),
        ("GİRNE", "Girne", 9),
        ("GÜZELYURT", "Güzelyurt", 6),
        ("İSKELE", "İskele", 6),
    ]

    sandik_rows: list[dict[str, Any]] = []
    cand_chunks: list[pd.DataFrame] = []

    for sh_name, ilce_resmi, mv_carpan in dist_specs:
        df_p = xl_p.parse(sh_name)
        df_p = df_p[pd.to_numeric(df_p["Sandık No"], errors="coerce").notna()].copy()
        df_p["Sandık No"] = df_p["Sandık No"].astype(int)
        bag_cols = [c for c in df_p.columns if c not in fixed_cols]

        ilce_mod_map: dict[int, str] = {}
        for _, r in df_p.iterrows():
            sno = int(r["Sandık No"])
            raw_sc = str(r["Seçim Çevresi"]).strip()
            raw_up = tr_upper(raw_sc)
            ilce_mod = "Lefke" if (ilce_resmi == "Güzelyurt" and (raw_up.startswith("LEFKE") or raw_up == "ÇAMLIKÖY")) else ilce_resmi
            ilce_mod_map[sno] = ilce_mod
            mah_canon = canonical_mahalle_2009(ilce_mod, raw_sc)
            assert (ilce_mod, mah_canon) in mah_id_map, f"2009 unmatched mahalle: {(ilce_mod, raw_sc, mah_canon)}"

            reg = safe_int(r["Kayıtlı Seçmen Sayısı"])
            cast = safe_int(r["Oy Kullanan Seçmen Sayısı"])
            inv = safe_int(r["Geçersiz Oy Pusulası Sayısı"])
            # Note: Güzelyurt S58 (Çamlıköy) has a YSK transcription typo '24' instead of '124' (124+9=133, 740/6=123.3)
            val_b = cast - inv

            row_out: dict[str, Any] = {
                "Ilce": ilce_mod,
                "Ilce_2009_Resmi": ilce_resmi,
                "Sandik_No": sno,
                "Mahalle_Kanonik": mah_canon,
                "MV_Carpan": mv_carpan,
                "Kayitli_Secmen": reg,
                "Oy_Kullanan": cast,
                "Gecerli_Pusula": val_b,
                "Gecersiz_Pusula": inv,
                "Katilim_Orani": cast / reg if reg > 0 else 0.0,
                "Gecersiz_Orani": inv / cast if cast > 0 else 0.0,
            }
            tot_v = 0
            for p in parties_09:
                v = safe_int(r[p])
                row_out[f"{p}_Gecerli_Oy"] = v
                row_out[f"{p}_Secmen_Esd"] = v / mv_carpan
                tot_v += v
            bag_v = sum(safe_int(r[c]) for c in bag_cols)
            row_out["BAGIMSIZ_Oy"] = bag_v
            row_out["BAGIMSIZ_Secmen_Esd"] = bag_v / mv_carpan
            tot_v += bag_v
            row_out["Toplam_Gecerli_Oy"] = tot_v
            row_out["Toplam_Secmen_Esd"] = tot_v / mv_carpan

            for p in parties_09:
                row_out[f"{p}_Oran"] = row_out[f"{p}_Gecerli_Oy"] / tot_v if tot_v > 0 else 0.0
            row_out["BAGIMSIZ_Oran"] = bag_v / tot_v if tot_v > 0 else 0.0

            ranked = sorted([(p, row_out[f"{p}_Gecerli_Oy"]) for p in parties_09], key=lambda x: (-x[1], x[0]))
            row_out["Kazanan_Parti"] = ranked[0][0]
            row_out["Ikinci_Parti"] = ranked[1][0]
            row_out["Birinci_Ikinci_Fark_Puan"] = (ranked[0][1] - ranked[1][1]) / tot_v * 100.0 if tot_v > 0 else 0.0
            sandik_rows.append(row_out)

        df_a = xl_a.parse(sh_name).copy()
        df_a["sandikno"] = df_a["Sandık No"].astype(int)
        df_a["rawParty"] = df_a["Parti"].astype(str).str.strip()
        df_a["aday_adi"] = df_a["Aday"].astype(str).str.strip()

        # Backfill any omitted independent candidate sandik rows from official partilerin_oylari.xls
        # (Specifically Lefkoşa S58 for Yusuf Alkım=4, Mehmet Birinci=3, Kadriye Onurer=3, and Girne S24 for Delil Akbulut=0)
        all_snos = set(df_p["Sandık No"].astype(int))
        bag_meta = (
            df_a[df_a["rawParty"].str.startswith("BAĞ")][["rawParty", "aday_adi"]]
            .drop_duplicates()
            .to_dict("records")
        )
        backfill_rows: list[dict[str, Any]] = []
        for bm in bag_meta:
            rp = bm["rawParty"]
            ba = bm["aday_adi"]
            present_snos = set(df_a[df_a["rawParty"] == rp]["sandikno"])
            missing_snos = sorted(all_snos - present_snos)
            if not missing_snos:
                continue
            match_cols = [
                c for c in bag_cols
                if c.split()[0].lower() in ba.lower() or ba.split()[-1].lower() in c.lower()
            ]
            assert len(match_cols) == 1, f"Could not uniquely match 2009 independent column for {ba} in {bag_cols}"
            p_col = match_cols[0]
            p_votes_by_sno = df_p.set_index("Sandık No")[p_col].to_dict()
            for msno in missing_snos:
                v_oy = safe_int(p_votes_by_sno[msno])
                backfill_rows.append(
                    {
                        "Sandık No": msno,
                        "sandikno": msno,
                        "Parti": rp,
                        "rawParty": rp,
                        "Aday": ba,
                        "aday_adi": ba,
                        "Oy": v_oy,
                        "Tercih": 0,
                        "Toplam": v_oy,
                    }
                )
        if backfill_rows:
            df_a = pd.concat([df_a, pd.DataFrame(backfill_rows)], ignore_index=True)

        df_a["Bolge"] = df_a["sandikno"].map(ilce_mod_map)
        df_a["partyCode"] = df_a["rawParty"].apply(lambda s: "BAGIMSIZ" if s.startswith("BAĞ") else s)
        df_a["candDistrict"] = ilce_resmi
        first_order = df_a[["partyCode", "candDistrict", "aday_adi"]].drop_duplicates().copy()
        first_order["ballotRank"] = first_order.groupby(["partyCode", "candDistrict"]).cumcount() + 1
        df_a = df_a.merge(first_order, on=["partyCode", "candDistrict", "aday_adi"], how="left")
        df_a["muhur"] = pd.to_numeric(df_a["Oy"], errors="coerce").fillna(0).astype(int)
        df_a["karma"] = 0
        is_bag_a = df_a["partyCode"] == "BAGIMSIZ"
        df_a["tercih"] = pd.to_numeric(df_a["Tercih"], errors="coerce").fillna(0).astype(int).where(~is_bag_a, 0)
        df_a["toplam"] = pd.to_numeric(df_a["Toplam"], errors="coerce").fillna(0).astype(int).where(~is_bag_a, df_a["muhur"])
        cand_chunks.append(df_a[["Bolge", "sandikno", "partyCode", "rawParty", "candDistrict", "ballotRank", "aday_adi", "muhur", "karma", "tercih", "toplam"]])

    df_s09 = pd.DataFrame(sandik_rows)
    df_c09 = pd.concat(cand_chunks, ignore_index=True)

    # National summary for 2009
    tot_reg = int(df_s09["Kayitli_Secmen"].sum())
    tot_cast = int(df_s09["Oy_Kullanan"].sum())
    tot_inv = int(df_s09["Gecersiz_Pusula"].sum())
    tot_valid_v = int(df_s09["Toplam_Gecerli_Oy"].sum())
    nat_shares: dict[str, float] = {}
    for p in parties_09:
        nat_shares[p] = float(df_s09[f"{p}_Gecerli_Oy"].sum()) / tot_valid_v
    nat_shares["BAGIMSIZ"] = float(df_s09["BAGIMSIZ_Oy"].sum()) / tot_valid_v
    nat_2009 = {
        "sandik": len(df_s09),
        "registered": tot_reg,
        "cast": tot_cast,
        "turnout": tot_cast / tot_reg,
        "validBallots": tot_cast - tot_inv,
        "invalidBallots": tot_inv,
        "invalidRate": tot_inv / tot_cast,
        "totalValidVotes": tot_valid_v,
        "shares": nat_shares,
    }

    # District summary (modern 6 districts) for 2009
    dist_2009: dict[str, dict[str, Any]] = {}
    for ilce in DISTRICT_ORDER:
        sub = df_s09[df_s09["Ilce"] == ilce]
        d_reg = int(sub["Kayitli_Secmen"].sum())
        d_cast = int(sub["Oy_Kullanan"].sum())
        d_inv = int(sub["Gecersiz_Pusula"].sum())
        d_tot = int(sub["Toplam_Gecerli_Oy"].sum())
        d_shares = {p: float(sub[f"{p}_Gecerli_Oy"].sum()) / d_tot for p in parties_09}
        d_shares["BAGIMSIZ"] = float(sub["BAGIMSIZ_Oy"].sum()) / d_tot
        dist_2009[ilce] = {
            "sandik": len(sub),
            "registered": d_reg,
            "cast": d_cast,
            "turnout": d_cast / d_reg if d_reg > 0 else 0.0,
            "invalidRate": d_inv / d_cast if d_cast > 0 else 0.0,
            "shares": d_shares,
        }

    # Neighborhood summary (237 canonical mahalles) for 2009
    mah_2009: dict[tuple[str, str], dict[str, Any]] = {}
    for (ilce, mname), sub in df_s09.groupby(["Ilce", "Mahalle_Kanonik"]):
        m_reg = int(sub["Kayitli_Secmen"].sum())
        m_cast = int(sub["Oy_Kullanan"].sum())
        m_inv = int(sub["Gecersiz_Pusula"].sum())
        m_tot = int(sub["Toplam_Gecerli_Oy"].sum())
        m_shares = {p: float(sub[f"{p}_Gecerli_Oy"].sum()) / m_tot if m_tot > 0 else 0.0 for p in parties_09}
        m_shares["BAGIMSIZ"] = float(sub["BAGIMSIZ_Oy"].sum()) / m_tot if m_tot > 0 else 0.0
        ranked = sorted([(p, m_shares[p]) for p in parties_09], key=lambda x: (-x[1], x[0]))
        mah_2009[(ilce, mname)] = {
            "sandik": len(sub),
            "registered": m_reg,
            "cast": m_cast,
            "turnout": m_cast / m_reg if m_reg > 0 else 0.0,
            "invalidRate": m_inv / m_cast if m_cast > 0 else 0.0,
            "winner": ranked[0][0],
            "runnerUp": ranked[1][0],
            "marginPts": round((ranked[0][1] - ranked[1][1]) * 100.0, 2),
            "shares": m_shares,
        }

    return df_s09, df_c09, nat_2009, dist_2009, mah_2009


def safe_num(val: Any, digits: int = 6) -> float | None:
    if val is None or pd.isna(val):
        return None
    return round(float(val), digits)


def safe_int(val: Any) -> int:
    if val is None or pd.isna(val):
        return 0
    return int(round(float(val)))


def make_region_id(name: str) -> str:
    return re.sub(
        r"[^a-z0-9]+",
        "-",
        name.lower()
        .replace("ı", "i")
        .replace("ğ", "g")
        .replace("ü", "u")
        .replace("ş", "s")
        .replace("ö", "o")
        .replace("ç", "c")
        .replace("İ", "i"),
    ).strip("-")


def generate_historical_badges() -> None:
    LOGOS_OUT.mkdir(parents=True, exist_ok=True)
    for slug, text, hex_color in HISTORICAL_BADGES:
        img = Image.new("RGBA", (70, 70), (255, 255, 255, 0))
        draw = ImageDraw.Draw(img)
        draw.rounded_rectangle([3, 3, 66, 66], radius=12, fill=hex_color, outline="#1A1A18", width=2)
        try:
            font = ImageFont.truetype("arialbd.ttf", 19 if "\n" not in text else 16)
        except Exception:
            font = ImageFont.load_default()
        bbox = draw.multiline_textbbox((0, 0), text, font=font, align="center")
        tw = bbox[2] - bbox[0]
        th = bbox[3] - bbox[1]
        tx = (70 - tw) / 2 - bbox[0]
        ty = (70 - th) / 2 - bbox[1]
        draw.multiline_text((tx, ty), text, fill="#FFFFFF", font=font, align="center")
        out_path = LOGOS_OUT / f"{slug}.png"
        img.save(out_path)
        print(f"Generated historical badge: {out_path.name}")


def compute_dhondt(votes_by_party: dict[str, float], seats: int) -> tuple[dict[str, int], list[dict[str, Any]]]:
    divs: list[tuple[float, str]] = []
    for p, v in votes_by_party.items():
        if v <= 0:
            continue
        for k in range(1, seats + 1):
            divs.append((v / k, p))
    divs.sort(key=lambda x: (-x[0], x[1]))
    top = divs[:seats]
    counts: dict[str, int] = {}
    dhondt_rows: list[dict[str, Any]] = []
    for idx, (q, p) in enumerate(top, start=1):
        counts[p] = counts.get(p, 0) + 1
        dhondt_rows.append({"rank": idx, "party": p, "quotient": round(float(q), 2)})
    return counts, dhondt_rows


def parse_2026_pdfs() -> tuple[dict[str, Any], set[tuple[str, str, str]]]:
    district_official: dict[str, Any] = {}
    elected_set: set[tuple[str, str, str]] = set()
    for ilce, pdf_path in DISTRICT_PDFS_2026.items():
        doc = fitz.open(pdf_path)
        p2_lines = [l.strip() for l in doc[1].get_text("text").splitlines() if l.strip()]
        start_div = p2_lines.index("Bölme") + 1
        end_div = p2_lines.index("YSK 39C (3)")
        div_tokens = p2_lines[start_div:end_div]
        dhondt = []
        i = 0
        while i + 2 < len(div_tokens):
            rank = int(div_tokens[i])
            parti = div_tokens[i + 1]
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
            elected_rows.append({"party": parti, "name": aday})
            elected_set.add((parti, ilce, aday))
            k = m + 3

        district_official[ilce] = {
            "seatsTotal": len(elected_rows),
            "seatsByParty": seats_by_party,
            "dhondt": dhondt,
            "electedRows": elected_rows,
        }
    return district_official, elected_set


def write_json(path: Path, obj: Any) -> int:
    path.parent.mkdir(parents=True, exist_ok=True)
    txt = json.dumps(obj, ensure_ascii=False, separators=(",", ":"))
    path.write_text(txt, encoding="utf-8")
    return path.stat().st_size


def main() -> None:
    generate_historical_badges()
    official_2026, elected_set_2026 = parse_2026_pdfs()

    df_iu = pd.read_csv(KARS_DIR / "Ilce_ve_Ulke_2013_2018_2022_2026.csv")
    df_sys = pd.read_csv(KARS_DIR / "Sistem_ve_Gecersiz_Oy_Evrimi.csv")
    df_yor = pd.read_csv(KARS_DIR / "Yorunge_Ozet_4Secim.csv")
    df_mah = pd.read_csv(KARS_DIR / "Mahalle_Karsilastirma_4Secim.csv")

    df_s13 = pd.read_csv(KARS_DIR / "Sandik_Bazinda_2013.csv")
    df_s18 = pd.read_csv(KARS_DIR / "Sandik_Bazinda_2018.csv")
    df_s22 = pd.read_csv(KARS_DIR / "Sandik_Bazinda_2022.csv")
    df_s26 = pd.read_csv(KARS_DIR / "Sandik_Bazinda_2026.csv")

    # Canonical neighborhood IDs (0..237)
    df_mah = df_mah.sort_values(["Ilce", "Mahalle_Kanonik"]).reset_index(drop=True)
    mah_id_map: dict[tuple[str, str], int] = {
        (r.Ilce, r.Mahalle_Kanonik): int(idx) for idx, r in df_mah.iterrows()
    }
    mah_lookup_rows = df_mah[["Ilce", "Mahalle_Kanonik"]].to_dict("records")

    # Canonical modern 19 regions from 2026
    region_meta_df = (
        df_s26.groupby(["Ilce", "Belediye_2026"], as_index=False)
        .agg(sandikCount=("Sandik_No", "count"))
        .sort_values(["Ilce", "Belediye_2026"])
        .reset_index(drop=True)
    )
    region_id_map: dict[tuple[str, str], str] = {
        (r.Ilce, r.Belediye_2026): make_region_id(r.Belediye_2026)
        for _, r in region_meta_df.iterrows()
    }
    mah_to_region_name: dict[tuple[str, str], str] = (
        df_s26.groupby(["Ilce", "Mahalle_Kanonik"], as_index=False)["Belediye_2026"]
        .first()
        .set_index(["Ilce", "Mahalle_Kanonik"])["Belediye_2026"]
        .to_dict()
    )

    # Load 2003, 2005, and 2009 official YSK datasets
    lefke_mahs = set(df_mah[df_mah["Ilce"] == "Lefke"]["Mahalle_Kanonik"])
    print("Loading 2003, 2005, and 2009 official YSK datasets...")
    df_s03, nat_2003, dist_2003, mah_2003 = load_legacy_2003_2005(2003, mah_id_map, lefke_mahs)
    df_s05, nat_2005, dist_2005, mah_2005 = load_legacy_2003_2005(2005, mah_id_map, lefke_mahs)
    df_s09, df_c09, nat_2009, dist_2009, mah_2009 = load_2009_datasets(mah_id_map)

    extra_nat = {"2003": nat_2003, "2005": nat_2005, "2009": nat_2009}
    extra_dist = {"2003": dist_2003, "2005": dist_2005, "2009": dist_2009}
    extra_mah = {"2003": mah_2003, "2005": mah_2005, "2009": mah_2009}

    # Historical Macro shared across all 7 years (2003–2026)
    nat_row = df_iu[df_iu["Bolge"] == "ÜLKE GENELİ (Resmi YSK Ham)"].iloc[0]
    sys_nat = df_sys[df_sys["Bolge"] == "ÜLKE GENELİ"].iloc[0]
    systems_desc = {
        "2003": {"date": "14 Aralık 2003", "system": "Dar Bölge Karma (5–16 MV)"},
        "2005": {"date": "20 Şubat 2005", "system": "Dar Bölge Karma (5–16 MV)"},
        "2009": {"date": "19 Nisan 2009", "system": "Dar Bölge Karma (6–16 MV)"},
        "2013": {"date": "28 Temmuz 2013", "system": "Dar Bölge Karma (5–16 MV)"},
        "2018": {"date": "7 Ocak 2018", "system": "Ulusal Tek Bölge Karma (50 MV)"},
        "2022": {"date": "23 Ocak 2022", "system": "Ulusal Tek Bölge Karma (50 MV)"},
        "2026": {"date": "6 Aralık 2026", "system": "Ulusal Tek Bölge Saf Mühür (50 MV)"},
    }
    historical_macro = []
    for eyr in ["2003", "2005", "2009"]:
        en = extra_nat[eyr]
        historical_macro.append(
            {
                "year": int(eyr),
                "date": systems_desc[eyr]["date"],
                "system": systems_desc[eyr]["system"],
                "sandik": en["sandik"],
                "registered": en["registered"],
                "cast": en["cast"],
                "turnout": safe_num(en["turnout"]),
                "validBallots": en["validBallots"],
                "invalidBallots": en["invalidBallots"],
                "invalidRate": safe_num(en["invalidRate"]),
                "totalValidVotes": en["totalValidVotes"],
            }
        )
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

    # Recompute 7-election trajectories (2003 -> 2005 -> 2009 -> 2013 -> 2018 -> 2022 -> 2026) on 236 common neighborhoods
    traj_rows: list[dict[str, Any]] = []
    mah_traj_map: dict[tuple[str, str], tuple[str, bool, bool]] = {}
    for _, r in df_mah.iterrows():
        key = (r["Ilce"], r["Mahalle_Kanonik"])
        w03 = mah_2003[key]["winner"] if key in mah_2003 else None
        w05 = mah_2005[key]["winner"] if key in mah_2005 else None
        w09 = mah_2009[key]["winner"] if key in mah_2009 else None
        w13 = str(r["Kazanan_2013"]) if pd.notna(r["Kazanan_2013"]) else None
        w18 = str(r["Kazanan_2018"]) if pd.notna(r["Kazanan_2018"]) else None
        w22 = str(r["Kazanan_2022"]) if pd.notna(r["Kazanan_2022"]) else None
        w26 = str(r["Kazanan_2026"]) if pd.notna(r["Kazanan_2026"]) else None
        if w03 and w05 and w09 and w13 and w18 and w22 and w26:
            traj_str = f"{w03}→{w05}→{w09}→{w13}→{w18}→{w22}→{w26}"
            is_strong = len({w03, w05, w09, w13, w18, w22, w26}) == 1
            flipped_03_26 = w03 != w26
            traj_rows.append(
                {
                    "trajectory": traj_str,
                    "Ilce": r["Ilce"],
                    "reg26": safe_int(r["Kayitli_Secmen_2026"]),
                    "isStronghold": is_strong,
                }
            )
        else:
            traj_str = f"{w03 or '—'}→{w05 or '—'}→{w09 or '—'}→{w13 or '—'}→{w18 or '—'}→{w22 or '—'}→{w26 or '—'}"
            is_strong = False
            flipped_03_26 = False
        mah_traj_map[key] = (traj_str, is_strong, flipped_03_26)

    df_traj = pd.DataFrame(traj_rows)
    tot_traj_mah = len(df_traj)
    tot_traj_reg = int(df_traj["reg26"].sum())
    trajectories_out = []
    for traj_str, grp in df_traj.groupby("trajectory"):
        by_d = {d: int((grp["Ilce"] == d).sum()) for d in DISTRICT_ORDER}
        reg_sum = int(grp["reg26"].sum())
        trajectories_out.append(
            {
                "trajectory": str(traj_str),
                "mahalleCount": int(len(grp)),
                "mahalleShare": safe_num(len(grp) / tot_traj_mah),
                "registered2026": reg_sum,
                "voterShare": safe_num(reg_sum / tot_traj_reg),
                "isStronghold": bool(grp["isStronghold"].iloc[0]),
                "byDistrict": by_d,
            }
        )
    trajectories_out.sort(key=lambda x: (-x["mahalleCount"], -x["registered2026"]))
    trajectories_out = trajectories_out[:15]

    # Pre-load raw candidate DataFrames once
    print("Loading candidate tables (2013, 2018, 2022, 2026)...")
    raw_c13 = pd.read_csv(CSV_2013_ADAY)
    raw_c18 = pd.read_csv(CSV_2018_ADAY)
    raw_c22 = pd.read_excel(XLSX_2022_FULL, sheet_name="Adaylar").dropna(subset=["Bolge", "sandikno"]).copy()
    raw_c26 = pd.read_csv(CSV_2026_ADAY)

    # Normalize each year's candidate rows to common schema:
    # Bolge (6-district sandik location), sandikno, partyCode, rawParty, candDistrict, ballotRank, aday_adi, muhur, karma, tercih, toplam
    def prep_cands_2013() -> pd.DataFrame:
        df = raw_c13.copy()
        df["Bolge"] = df["Ilce"]
        df["sandikno"] = df["Sandık No"].astype(int)
        df["partyCode"] = df["Parti_Norm"].astype(str).str.strip()
        df["rawParty"] = df["Parti"].astype(str).str.strip()
        # Note: in 2013, Güzelyurt+Lefke shared 6-seat constituency
        df["candDistrict"] = df["Ilce_2013_Resmi"].astype(str).str.strip()
        df["aday_adi"] = df["Aday"].astype(str).str.strip()
        # Derive deterministic ballotRank from first appearance order per (partyCode, candDistrict)
        first_order = df[["partyCode", "candDistrict", "aday_adi"]].drop_duplicates().copy()
        first_order["ballotRank"] = first_order.groupby(["partyCode", "candDistrict"]).cumcount() + 1
        df = df.merge(first_order, on=["partyCode", "candDistrict", "aday_adi"], how="left")
        df["muhur"] = df["Oy"].astype(int)
        df["karma"] = 0
        # Note: in 2013 YSK's adaylarin_oylari.xls had 16 independent cells where Oy was duplicated into Tercih/Toplam;
        # Oy (muhur) was verified 0-diff across all 670 sandiks against partilerin_oylari2013.xls (7,110 total).
        is_bag_13 = df["partyCode"] == "BAGIMSIZ"
        df["tercih"] = df["Tercih"].astype(int).where(~is_bag_13, 0)
        df["toplam"] = df["Toplam"].astype(int).where(~is_bag_13, df["muhur"])
        return df[["Bolge", "sandikno", "partyCode", "rawParty", "candDistrict", "ballotRank", "aday_adi", "muhur", "karma", "tercih", "toplam"]]

    def prep_cands_2018() -> pd.DataFrame:
        df = raw_c18.copy()
        df["sandikno"] = df["sandikno"].astype(int)
        df["rawParty"] = df["parti_adi_kisa"].astype(str).str.strip()
        df["partyCode"] = df["rawParty"].apply(lambda s: "BAGIMSIZ" if s.startswith("BAĞ") else s)
        df["candDistrict"] = df["aday_ilce"].astype(str).str.strip()
        df["ballotRank"] = df["pusula_sirasi"].astype(int)
        df["aday_adi"] = df["aday_adi"].astype(str).str.strip()
        df["muhur"] = df["muhur"].fillna(0).astype(int)
        df["karma"] = df["karma"].fillna(0).astype(int)
        df["tercih"] = df["tercih"].fillna(0).astype(int)
        df["toplam"] = df["toplam"].fillna(0).astype(int)
        return df[["Bolge", "sandikno", "partyCode", "rawParty", "candDistrict", "ballotRank", "aday_adi", "muhur", "karma", "tercih", "toplam"]]

    def prep_cands_2022() -> pd.DataFrame:
        df = raw_c22.copy()
        df["Bolge"] = df["Bolge"].map(ASCII_BOLGE_2022)
        df["sandikno"] = df["sandikno"].astype(int)
        df["rawParty"] = df["parti_adi_kisa"].astype(str).str.strip()
        df["partyCode"] = df["rawParty"].apply(lambda s: "BAGIMSIZ" if s.startswith("BAĞ") else s)
        df["candDistrict"] = df["ilce"].map(UPPER_TO_CANON_ILCE)
        df["ballotRank"] = df["pusula_sirasi"].fillna(1).astype(int)
        df["aday_adi"] = (
            df["isim"].fillna("").astype(str).str.strip() + " " + df["soyisim"].fillna("").astype(str).str.strip()
        ).str.strip()
        df["muhur"] = df["toplam_aldigi_oy_sayisi"].fillna(0).astype(int)
        df["karma"] = df["toplam_aldigi_karma_oy_sayisi"].fillna(0).astype(int)
        df["tercih"] = df["toplam_aldigi_tercih_sayisi"].fillna(0).astype(int)
        df["toplam"] = df["toplam"].fillna(0).astype(int)
        return df[["Bolge", "sandikno", "partyCode", "rawParty", "candDistrict", "ballotRank", "aday_adi", "muhur", "karma", "tercih", "toplam"]]

    def prep_cands_2026() -> pd.DataFrame:
        df = raw_c26.copy()
        df["sandikno"] = df["sandikno"].astype(int)
        df["rawParty"] = df["parti_adi_kisa"].astype(str).str.strip()
        df["partyCode"] = df["rawParty"].apply(lambda s: "BAGIMSIZ" if s.startswith("BAĞ") else s)
        df["candDistrict"] = df["aday_ilce"].map(UPPER_TO_CANON_ILCE)
        df["ballotRank"] = df["pusula_sirasi"].astype(int)
        df["aday_adi"] = df["aday_adi"].astype(str).str.strip()
        df["muhur"] = df["muhur"].fillna(0).astype(int)
        df["karma"] = 0
        df["tercih"] = df["tercih"].fillna(0).astype(int)
        df["toplam"] = df["toplam"].fillna(0).astype(int)
        return df[["Bolge", "sandikno", "partyCode", "rawParty", "candDistrict", "ballotRank", "aday_adi", "muhur", "karma", "tercih", "toplam"]]

    YEAR_CONFIGS = [
        {
            "year": 2003,
            "prevYear": None,
            "title": "14 Aralık 2003 KKTC Milletvekilliği Genel Seçimi",
            "date": "14 Aralık 2003",
            "system": "Dar Bölge Karma (5–16 MV)",
            "hasKarma": False,
            "hasCandidateData": False,
            "df_s": df_s03,
            "cand_fn": None,
            "partyOrder": ["CTP", "UBP", "BDH", "DP", "MBP", "ÇABP", "KAP"],
            "csvVoteCols": {"CTP": "CTP_Gecerli_Oy", "UBP": "UBP_Gecerli_Oy", "BDH": "BDH_Gecerli_Oy", "DP": "DP_Gecerli_Oy", "MBP": "MBP_Gecerli_Oy", "ÇABP": "ÇABP_Gecerli_Oy", "KAP": "KAP_Gecerli_Oy"},
            "csvMuhurCols": {"CTP": "CTP_Secmen_Esd", "UBP": "UBP_Secmen_Esd", "BDH": "BDH_Secmen_Esd", "DP": "DP_Secmen_Esd", "MBP": "MBP_Secmen_Esd", "ÇABP": "ÇABP_Secmen_Esd", "KAP": "KAP_Secmen_Esd"},
            "totalVotesCol": "Toplam_Gecerli_Oy",
            "quotas": {"Lefkoşa": 16, "Gazimağusa": 13, "Girne": 9, "Güzelyurt": 7, "İskele": 5, "Lefke": 0},
            "expectedSeats": {"CTP": 19, "UBP": 18, "DP": 7, "BDH": 6},
        },
        {
            "year": 2005,
            "prevYear": 2003,
            "title": "20 Şubat 2005 KKTC Milletvekilliği Erken Genel Seçimi",
            "date": "20 Şubat 2005",
            "system": "Dar Bölge Karma (5–16 MV)",
            "hasKarma": False,
            "hasCandidateData": False,
            "df_s": df_s05,
            "cand_fn": None,
            "partyOrder": ["CTP", "UBP", "DP", "BDH", "TKP", "YP", "MAP", "BAGIMSIZ"],
            "csvVoteCols": {"CTP": "CTP_Gecerli_Oy", "UBP": "UBP_Gecerli_Oy", "DP": "DP_Gecerli_Oy", "BDH": "BDH_Gecerli_Oy", "TKP": "TKP_Gecerli_Oy", "YP": "YP_Gecerli_Oy", "MAP": "MAP_Gecerli_Oy", "BAGIMSIZ": "BAGIMSIZ_Oy"},
            "csvMuhurCols": {"CTP": "CTP_Secmen_Esd", "UBP": "UBP_Secmen_Esd", "DP": "DP_Secmen_Esd", "BDH": "BDH_Secmen_Esd", "TKP": "TKP_Secmen_Esd", "YP": "YP_Secmen_Esd", "MAP": "MAP_Secmen_Esd", "BAGIMSIZ": "BAGIMSIZ_Secmen_Esd"},
            "totalVotesCol": "Toplam_Gecerli_Oy",
            "quotas": {"Lefkoşa": 16, "Gazimağusa": 13, "Girne": 9, "Güzelyurt": 7, "İskele": 5, "Lefke": 0},
            "expectedSeats": {"CTP": 24, "UBP": 19, "DP": 6, "BDH": 1},
        },
        {
            "year": 2009,
            "prevYear": 2005,
            "title": "19 Nisan 2009 KKTC Milletvekilliği Erken Genel Seçimi",
            "date": "19 Nisan 2009",
            "system": "Dar Bölge Karma (6–16 MV)",
            "hasKarma": False,
            "df_s": df_s09,
            "cand_fn": lambda: df_c09.copy(),
            "partyOrder": ["UBP", "CTP", "DP", "TDP", "ÖRP", "BKP", "HİS", "BAGIMSIZ"],
            "csvVoteCols": {"UBP": "UBP_Gecerli_Oy", "CTP": "CTP_Gecerli_Oy", "DP": "DP_Gecerli_Oy", "TDP": "TDP_Gecerli_Oy", "ÖRP": "ÖRP_Gecerli_Oy", "BKP": "BKP_Gecerli_Oy", "HİS": "HİS_Gecerli_Oy", "BAGIMSIZ": "BAGIMSIZ_Oy"},
            "csvMuhurCols": {"UBP": "UBP_Secmen_Esd", "CTP": "CTP_Secmen_Esd", "DP": "DP_Secmen_Esd", "TDP": "TDP_Secmen_Esd", "ÖRP": "ÖRP_Secmen_Esd", "BKP": "BKP_Secmen_Esd", "HİS": "HİS_Secmen_Esd", "BAGIMSIZ": "BAGIMSIZ_Secmen_Esd"},
            "totalVotesCol": "Toplam_Gecerli_Oy",
            "quotas": {"Lefkoşa": 16, "Gazimağusa": 13, "Girne": 9, "Güzelyurt": 6, "İskele": 6, "Lefke": 0},
            "expectedSeats": {"UBP": 26, "CTP": 15, "DP": 5, "TDP": 2, "ÖRP": 2},
        },
        {
            "year": 2013,
            "prevYear": 2009,
            "title": "28 Temmuz 2013 KKTC Milletvekilliği Erken Genel Seçimi",
            "date": "28 Temmuz 2013",
            "system": "Dar Bölge Karma (5–16 MV)",
            "hasKarma": False,
            "df_s": df_s13,
            "cand_fn": prep_cands_2013,
            "partyOrder": ["CTP", "UBP", "DP", "TDP", "BKP", "BAGIMSIZ"],
            "csvVoteCols": {"CTP": "CTP_Gecerli_Oy", "UBP": "UBP_Gecerli_Oy", "DP": "DP_Gecerli_Oy", "TDP": "TDP_Gecerli_Oy", "BKP": "BKP_Gecerli_Oy", "BAGIMSIZ": "BAGIMSIZ_Oy"},
            "csvMuhurCols": {"CTP": "CTP_Secmen_Esd", "UBP": "UBP_Secmen_Esd", "DP": "DP_Secmen_Esd", "TDP": "TDP_Secmen_Esd", "BKP": "BKP_Secmen_Esd", "BAGIMSIZ": "BAGIMSIZ_Secmen_Esd"},
            "totalVotesCol": "Toplam_Gecerli_Oy",
            "quotas": {"Lefkoşa": 16, "Gazimağusa": 13, "Girne": 10, "Güzelyurt": 6, "İskele": 5, "Lefke": 0},
            "expectedSeats": {"CTP": 21, "UBP": 14, "DP": 12, "TDP": 3},
        },
        {
            "year": 2018,
            "prevYear": 2013,
            "title": "7 Ocak 2018 KKTC Milletvekilliği Erken Genel Seçimi",
            "date": "7 Ocak 2018",
            "system": "Ulusal Tek Bölge Karma (50 MV)",
            "hasKarma": True,
            "df_s": df_s18,
            "cand_fn": prep_cands_2018,
            "partyOrder": ["UBP", "CTP", "HP", "TDP", "DP", "YDP", "TKP-YG", "MDP", "BAGIMSIZ"],
            "csvVoteCols": {"UBP": "UBP_Gecerli_Oy", "CTP": "CTP_Gecerli_Oy", "HP": "HP_Gecerli_Oy", "TDP": "TDP_Gecerli_Oy", "DP": "DP_Gecerli_Oy", "YDP": "YDP_Gecerli_Oy", "TKP-YG": "TKP-YG_Gecerli_Oy", "MDP": "MDP_Gecerli_Oy", "BAGIMSIZ": "BAGIMSIZ_Oy"},
            "csvMuhurCols": {"UBP": "UBP_Saf_Muhur", "CTP": "CTP_Saf_Muhur", "HP": "HP_Saf_Muhur", "TDP": "TDP_Saf_Muhur", "DP": "DP_Saf_Muhur", "YDP": "YDP_Saf_Muhur", "TKP-YG": "TKP-YG_Saf_Muhur", "MDP": "MDP_Saf_Muhur"},
            "totalVotesCol": "Toplam_Gecerli_Oy_50",
            "quotas": {"Lefkoşa": 16, "Gazimağusa": 13, "Girne": 10, "İskele": 5, "Güzelyurt": 4, "Lefke": 2},
            "expectedSeats": {"UBP": 21, "CTP": 12, "HP": 9, "TDP": 3, "DP": 3, "YDP": 2},
        },
        {
            "year": 2022,
            "prevYear": 2018,
            "title": "23 Ocak 2022 KKTC Milletvekilliği Erken Genel Seçimi",
            "date": "23 Ocak 2022",
            "system": "Ulusal Tek Bölge Karma (50 MV)",
            "hasKarma": True,
            "df_s": df_s22,
            "cand_fn": prep_cands_2022,
            "partyOrder": ["UBP", "CTP", "DP", "HP", "YDP", "TDP", "BY", "TKP", "BAGIMSIZ"],
            "csvVoteCols": {"UBP": "UBP_Gecerli_Oy", "CTP": "CTP_Gecerli_Oy", "DP": "DP_Gecerli_Oy", "HP": "HP_Gecerli_Oy", "YDP": "YDP_Gecerli_Oy", "TDP": "TDP_Gecerli_Oy", "BY": "BY_Gecerli_Oy", "TKP": "TKP_Gecerli_Oy", "BAGIMSIZ": "BAGIMSIZ_Oy"},
            "csvMuhurCols": {"UBP": "UBP_Saf_Muhur", "CTP": "CTP_Saf_Muhur", "DP": "DP_Saf_Muhur", "HP": "HP_Saf_Muhur", "YDP": "YDP_Saf_Muhur", "TDP": "TDP_Saf_Muhur", "BY": "BY_Saf_Muhur", "TKP": "TKP_Saf_Muhur"},
            "totalVotesCol": "Toplam_Gecerli_Oy_50",
            "quotas": {"Lefkoşa": 16, "Gazimağusa": 13, "Girne": 11, "İskele": 5, "Güzelyurt": 3, "Lefke": 2},
            "expectedSeats": {"UBP": 24, "CTP": 18, "DP": 3, "HP": 3, "YDP": 2},
        },
        {
            "year": 2026,
            "prevYear": 2022,
            "title": "6 Aralık 2026 KKTC Milletvekilliği Erken Genel Seçimi",
            "date": "6 Aralık 2026",
            "system": "Ulusal Tek Bölge Saf Mühür (50 MV)",
            "hasKarma": False,
            "df_s": df_s26,
            "cand_fn": prep_cands_2026,
            "partyOrder": ["CTP", "UBP", "TDP", "YDP", "DP", "HP", "TAM PARTİ", "BY", "BAGIMSIZ"],
            "csvVoteCols": {"CTP": "CTP_Gecerli_Oy", "UBP": "UBP_Gecerli_Oy", "TDP": "TDP_Gecerli_Oy", "YDP": "YDP_Gecerli_Oy", "DP": "DP_Gecerli_Oy", "HP": "HP_Gecerli_Oy", "TAM PARTİ": "TAM PARTİ_Gecerli_Oy", "BY": "BY_Gecerli_Oy", "BAGIMSIZ": "BAGIMSIZ_Oy"},
            "csvMuhurCols": {"CTP": "CTP_Muhur", "UBP": "UBP_Muhur", "TDP": "TDP_Muhur", "YDP": "YDP_Muhur", "DP": "DP_Muhur", "HP": "HP_Muhur", "TAM PARTİ": "TAM PARTİ_Muhur", "BY": "BY_Muhur", "BAGIMSIZ": "Bagimsiz_Pusula_Sayisi"},
            "totalVotesCol": "Toplam_Gecerli_Oy_50",
            "quotas": {"Lefkoşa": 16, "Gazimağusa": 12, "Girne": 12, "İskele": 5, "Güzelyurt": 3, "Lefke": 2},
            "expectedSeats": {"CTP": 25, "UBP": 18, "TDP": 3, "YDP": 3, "DP": 1},
        },
    ]

    region_share_history: dict[tuple[int, str, str], float] = {}
    national_party_history: dict[str, dict[str, float | None]] = {}
    for pcode, pcat in ALL_PARTIES_CATALOG.items():
        if pcode == "BAGIMSIZ":
            continue
        hcol = pcat["histCol"]
        hdict: dict[str, float | None] = {
            "2003": safe_num(nat_2003["shares"].get(pcode)),
            "2005": safe_num(nat_2005["shares"].get(pcode)),
            "2009": safe_num(nat_2009["shares"].get(pcode)),
        }
        for hy in ["2013", "2018", "2022", "2026"]:
            cname = f"{hcol}_Oran_{hy}"
            hdict[hy] = safe_num(nat_row[cname]) if cname in nat_row.index else None
        national_party_history[pcode] = hdict

    for cfg in YEAR_CONFIGS:
        yr = cfg["year"]
        yr_str = str(yr)
        prev_str = str(cfg["prevYear"]) if cfg["prevYear"] else None
        has_cands = cfg.get("hasCandidateData", True)
        df_s = cfg["df_s"].copy()
        p_order: list[str] = cfg["partyOrder"]
        df_cand = cfg["cand_fn"]() if has_cands and cfg["cand_fn"] is not None else None

        print(f"\n=== BUILDING YEAR {yr} ===")

        # Map canonical regionName, regionId, mahalleId onto df_s
        df_s["Belediye_Canon"] = [
            mah_to_region_name[(ilce, m)] for ilce, m in zip(df_s["Ilce"], df_s["Mahalle_Kanonik"])
        ]
        df_s["regionId"] = [
            region_id_map[(ilce, b)] for ilce, b in zip(df_s["Ilce"], df_s["Belediye_Canon"])
        ]
        df_s["mahalleId"] = [
            mah_id_map[(ilce, m)] for ilce, m in zip(df_s["Ilce"], df_s["Mahalle_Kanonik"])
        ]

        if has_cands and df_cand is not None:
            # Join candidate rows to ballot boxes on (Ilce, Sandik_No)
            sandik_meta = df_s[["Ilce", "Sandik_No", "regionId", "mahalleId"]].rename(
                columns={"Ilce": "Bolge", "Sandik_No": "sandikno"}
            )
            df_cand = df_cand.merge(sandik_meta, on=["Bolge", "sandikno"], how="left")
            assert df_cand["mahalleId"].isna().sum() == 0, f"{yr} candidate join missing mahalleId!"

        # Compute official d'Hondt seat allocations per district
        tot_valid_votes = int(df_s[cfg["totalVotesCol"]].sum())
        macro_row = next(m for m in historical_macro if m["year"] == yr)
        dist_dhondt: dict[str, dict[str, Any]] = {}
        total_seats_check: dict[str, int] = {}

        if yr == 2026:
            dist_dhondt = official_2026
        elif yr in (2003, 2005, 2009, 2013):
            resmi_col = "Ilce_Resmi" if yr in (2003, 2005) else ("Ilce_2009_Resmi" if yr == 2009 else "Ilce_2013_Resmi")
            passed = [
                p for p in p_order
                if p != "BAGIMSIZ"
                and (
                    extra_nat[yr_str]["shares"].get(p, 0.0) >= 0.05
                    if yr_str in extra_nat
                    else float(nat_row[f"{ALL_PARTIES_CATALOG[p]['histCol']}_Oran_2013"]) >= 0.05
                )
            ]
            gy_quota = cfg["quotas"]["Güzelyurt"]
            lefke_sandik_cnt = int((df_s["Ilce"] == "Lefke").sum())
            for ilce in DISTRICT_ORDER:
                quota = cfg["quotas"][ilce]
                if quota == 0:
                    dist_dhondt[ilce] = {
                        "seatsTotal": 0,
                        "seatsByParty": {},
                        "dhondt": [],
                        "seatNote": f"{yr} seçiminde Lefke sandıkları idari olarak Güzelyurt seçim çevresi ({gy_quota} MV) içindeydi; grafikteki oy oranları Lefke’nin {lefke_sandik_cnt} sandığının fiili sonuçlarıdır.",
                    }
                    continue
                sub = df_s[df_s[resmi_col] == ilce]
                vp = {p: float(sub[cfg["csvVoteCols"][p]].sum()) for p in passed}
                counts, rows = compute_dhondt(vp, quota)
                for p, c in counts.items():
                    total_seats_check[p] = total_seats_check.get(p, 0) + c
                dist_dhondt[ilce] = {
                    "seatsTotal": quota,
                    "seatsByParty": counts,
                    "dhondt": rows,
                    "seatNote": f"{yr} seçiminde Güzelyurt ve Lefke ortak {gy_quota} milletvekili çıkardı." if ilce == "Güzelyurt" else None,
                }
        else:
            # 2018 & 2022: Art. 136 district-quota d'Hondt from candidate-level (muhur + karma) per (candDistrict, party)
            passed = [
                p for p in p_order
                if p != "BAGIMSIZ" and float(nat_row[f"{ALL_PARTIES_CATALOG[p]['histCol']}_Oran_{yr_str}"]) >= 0.05
            ]
            df_cand["baseOy"] = df_cand["muhur"] + df_cand["karma"]
            grp_oy = df_cand[df_cand["partyCode"].isin(passed)].groupby(["candDistrict", "partyCode"])["baseOy"].sum()
            for ilce in DISTRICT_ORDER:
                quota = cfg["quotas"][ilce]
                vp = {p: float(grp_oy.get((ilce, p), 0)) for p in passed}
                counts, rows = compute_dhondt(vp, quota)
                for p, c in counts.items():
                    total_seats_check[p] = total_seats_check.get(p, 0) + c
                dist_dhondt[ilce] = {
                    "seatsTotal": quota,
                    "seatsByParty": counts,
                    "dhondt": rows,
                }

        if yr != 2026:
            assert total_seats_check == cfg["expectedSeats"], f"{yr} seats {total_seats_check} != {cfg['expectedSeats']}"
        print(f"  Verified 50 seats ({yr}): {cfg['expectedSeats']}")

        # Precompute party votes per mahalle for candidate rate calculation
        # Sum float values per mahalle BEFORE rounding so 2009/2013 voter-equivalents accumulate zero rounding drift
        party_mahalle_muhur_float: dict[tuple[str, int], float] = {}
        for _, r in df_s.iterrows():
            mid = int(r["mahalleId"])
            for p in p_order:
                if p == "BAGIMSIZ":
                    continue
                mcol = cfg["csvMuhurCols"].get(p)
                if mcol and mcol in df_s.columns and pd.notna(r[mcol]):
                    party_mahalle_muhur_float[(p, mid)] = party_mahalle_muhur_float.get((p, mid), 0.0) + float(r[mcol])
        party_mahalle_muhur: dict[tuple[str, int], int] = {
            k: safe_int(v) for k, v in party_mahalle_muhur_float.items()
        }

        # Build Candidates (2009–2026 have full candidate-level data; 2003 & 2005 have official elected MP lists only)
        candidates_out: list[dict[str, Any]] = []
        cand_mahalle_by_party: dict[str, dict[str, list[list[int]]]] = {
            ALL_PARTIES_CATALOG[p]["slug"]: {} for p in p_order
        }
        elected_by_dist: dict[str, list[str]] = {d: [] for d in DISTRICT_ORDER}
        reg_top_cands: dict[str, list[dict[str, Any]]] = {}

        if has_cands and df_cand is not None:
            cand_grp = (
                df_cand.groupby(["partyCode", "rawParty", "candDistrict", "ballotRank", "aday_adi"], as_index=False)
                .agg(muhur=("muhur", "sum"), karma=("karma", "sum"), tercih=("tercih", "sum"), toplam=("toplam", "sum"))
                .sort_values(["partyCode", "candDistrict", "ballotRank", "aday_adi"])
                .reset_index(drop=True)
            )
            cand_grp["prefRank"] = (
                cand_grp.sort_values(["tercih", "ballotRank"], ascending=[False, True])
                .groupby(["partyCode", "candDistrict"])
                .cumcount()
                + 1
            )
            cand_grp["toplamRank"] = (
                cand_grp.sort_values(["toplam", "tercih", "ballotRank"], ascending=[False, False, True])
                .groupby(["partyCode", "candDistrict"])
                .cumcount()
                + 1
            )
            cand_grp["id"] = [f"c{yr}_{idx:03d}" for idx in range(len(cand_grp))]

            cand_key_to_id = {
                (r.rawParty, r.candDistrict, int(r.ballotRank), r.aday_adi): r.id
                for _, r in cand_grp.iterrows()
            }
            df_cand["candId"] = [
                cand_key_to_id[(rp, cd, int(br), nm)]
                for rp, cd, br, nm in zip(df_cand["rawParty"], df_cand["candDistrict"], df_cand["ballotRank"], df_cand["aday_adi"])
            ]

            df_cand["personalVote"] = df_cand["toplam"].where(
                df_cand["partyCode"] == "BAGIMSIZ", df_cand["tercih"]
            )

            by_dist_df = df_cand.groupby(["candId", "Bolge"], as_index=False)["personalVote"].sum()
            cand_by_dist: dict[str, dict[str, int]] = {}
            for _, r in by_dist_df.iterrows():
                cand_by_dist.setdefault(r.candId, {})[r.Bolge] = int(r["personalVote"])

            by_reg_df = df_cand.groupby(["candId", "regionId"], as_index=False)["personalVote"].sum()
            cand_by_reg: dict[str, dict[str, int]] = {}
            for _, r in by_reg_df.iterrows():
                val = int(r["personalVote"])
                if val > 0:
                    cand_by_reg.setdefault(r.candId, {})[r.regionId] = val

            by_mah_df = df_cand.groupby(["candId", "mahalleId"], as_index=False)["personalVote"].sum()
            cand_by_mah: dict[str, list[tuple[int, int]]] = {}
            for _, r in by_mah_df.iterrows():
                val = int(r["personalVote"])
                if val > 0:
                    cand_by_mah.setdefault(r.candId, []).append((int(r.mahalleId), val))

            elected_count = 0
            for _, r in cand_grp.iterrows():
                cid = r.id
                pcode = r.partyCode
                dist = r.candDistrict
                name = r.aday_adi
                is_bag = pcode == "BAGIMSIZ"

                if yr == 2026:
                    elected = (pcode, dist, name) in elected_set_2026
                else:
                    seat_quota = dist_dhondt.get(dist, {}).get("seatsByParty", {}).get(pcode, 0)
                    elected = (not is_bag) and int(r.toplamRank) <= seat_quota

                if elected:
                    elected_count += 1
                    elected_by_dist.setdefault(dist, []).append(cid)

                muhur = int(r.muhur)
                karma = int(r.karma)
                tercih = int(r.tercih)
                toplam = int(r.toplam)
                tercih_rate = round(tercih / muhur, 6) if (not is_bag and muhur > 0) else 0.0

                dist_map = {d: cand_by_dist.get(cid, {}).get(d, 0) for d in DISTRICT_ORDER}
                if yr in (2009, 2013) and dist == "Güzelyurt":
                    home_votes = dist_map.get("Güzelyurt", 0) + dist_map.get("Lefke", 0)
                else:
                    home_votes = dist_map.get(dist, 0)
                personal_denom = toplam if is_bag else tercih
                home_share = round(home_votes / personal_denom, 6) if personal_denom > 0 else (1.0 if is_bag else 0.0)

                mah_list = sorted(cand_by_mah.get(cid, []), key=lambda x: (-x[1], x[0]))
                assert sum(dist_map.values()) == personal_denom, (
                    f"{yr} {name}: dist sum {sum(dist_map.values())} != {personal_denom}"
                )
                assert sum(cand_by_reg.get(cid, {}).values()) == personal_denom, (
                    f"{yr} {name}: reg sum {sum(cand_by_reg.get(cid, {}).values())} != {personal_denom}"
                )
                assert sum(v for _, v in mah_list) == personal_denom, (
                    f"{yr} {name}: mah sum {sum(v for _, v in mah_list)} != {personal_denom}"
                )

                slug = ALL_PARTIES_CATALOG[pcode]["slug"]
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

                assert muhur + karma + tercih == toplam, (
                    f"{yr} {name}: muhur({muhur})+karma({karma})+tercih({tercih}) != toplam({toplam})"
                )
                assert (not is_bag) or tercih == 0, f"{yr} independent {name} has non-zero tercih {tercih}"

                ballot_rank = int(r.ballotRank)
                pref_rank = int(r.prefRank)
                toplam_rank = int(r.toplamRank)
                candidates_out.append(
                    {
                        "id": cid,
                        "party": pcode,
                        "rawParty": r.rawParty,
                        "name": name,
                        "district": dist,
                        "ballotRank": ballot_rank,
                        "prefRank": pref_rank,
                        "toplamRank": toplam_rank,
                        "rankDelta": ballot_rank - pref_rank if not is_bag else 0,
                        "elected": elected,
                        "muhur": muhur,
                        "karma": karma,
                        "tercih": tercih,
                        "toplam": toplam,
                        "tercihRate": tercih_rate,
                        "homeDistrictShare": home_share,
                        "byDistrict": dist_map,
                        "byRegion": cand_by_reg.get(cid, {}),
                        "topNeighborhoods": top_mah,
                    }
                )

            assert elected_count == 50, f"{yr}: expected 50 elected MPs, got {elected_count}"
            if "BAGIMSIZ" in cfg["csvVoteCols"]:
                bag_cand_total = sum(c["toplam"] for c in candidates_out if c["party"] == "BAGIMSIZ")
                bag_off_total = safe_int(df_s[cfg["csvVoteCols"]["BAGIMSIZ"]].sum())
                assert bag_cand_total == bag_off_total, (
                    f"{yr} BAGIMSIZ mismatch: candidates={bag_cand_total} != official={bag_off_total}"
                )
            cand_toplam_map = {c["id"]: c["toplam"] for c in candidates_out}
            for d in DISTRICT_ORDER:
                elected_by_dist[d].sort(key=lambda cid: -cand_toplam_map[cid])

            reg_cand_df = df_cand.groupby(["regionId", "candId"], as_index=False)["personalVote"].sum()
            for rid, grp in reg_cand_df.groupby("regionId"):
                top = grp[grp["personalVote"] > 0].sort_values("personalVote", ascending=False).head(12)
                reg_top_cands[rid] = [{"candId": row.candId, "tercih": int(row["personalVote"])} for _, row in top.iterrows()]

        # Build Parties list for this year
        parties_out = []
        for p in p_order:
            pcat = ALL_PARTIES_CATALOG[p]
            hcol = pcat["histCol"]
            vcol = cfg["csvVoteCols"][p]
            mcol = cfg["csvMuhurCols"].get(p)
            votes_yr = safe_int(df_s[vcol].sum()) if vcol in df_s.columns else 0
            muhur_yr = safe_int(df_s[mcol].sum()) if (mcol and mcol in df_s.columns) else 0
            share_yr = float(extra_nat[yr_str]["shares"].get(p, 0.0)) if yr_str in extra_nat else float(nat_row[f"{hcol}_Oran_{yr_str}"])

            hist: dict[str, float | None] = {
                "2003": safe_num(nat_2003["shares"].get(p)),
                "2005": safe_num(nat_2005["shares"].get(p)),
                "2009": safe_num(nat_2009["shares"].get(p)),
            }
            for hy in ["2013", "2018", "2022", "2026"]:
                cname = f"{hcol}_Oran_{hy}"
                hist[hy] = safe_num(nat_row[cname]) if cname in nat_row.index else None

            prev_share = hist[prev_str] if prev_str else None
            delta_prev = (
                round((share_yr - prev_share) * 100, 3) if prev_share is not None else None
            )
            seats_yr = int(cfg["expectedSeats"].get(p, 0))
            parties_out.append(
                {
                    "code": p,
                    "fullName": pcat["fullName"],
                    "color": pcat["color"],
                    "slug": pcat["slug"],
                    "logo": pcat["logo"],
                    "votes2026": votes_yr,
                    "muhur2026": muhur_yr,
                    "share2026": round(share_yr, 6),
                    "seats2026": seats_yr,
                    "passedThreshold": p != "BAGIMSIZ" and share_yr >= 0.05,
                    "history": hist,
                    "share2013VoterEq": None,
                    "delta22_26": delta_prev,
                    "delta13_26": None,
                }
            )

        # Build Districts (6)
        districts_out = []
        for ilce in DISTRICT_ORDER:
            row_iu = df_iu[df_iu["Bolge"] == ilce].iloc[0]
            row_sys = df_sys[df_sys["Bolge"] == ilce].iloc[0]
            sub_s = df_s[df_s["Ilce"] == ilce]
            off = dist_dhondt[ilce]

            parties_d = {}
            for p in p_order:
                hcol = ALL_PARTIES_CATALOG[p]["histCol"]
                vcol = cfg["csvVoteCols"][p]
                mcol = cfg["csvMuhurCols"].get(p)
                votes = safe_int(sub_s[vcol].sum()) if vcol in sub_s.columns else 0
                muhur = safe_int(sub_s[mcol].sum()) if (mcol and mcol in sub_s.columns) else 0
                share_d = float(extra_dist[yr_str][ilce]["shares"].get(p, 0.0)) if yr_str in extra_dist else float(row_iu[f"{hcol}_Oran_{yr_str}"])
                if prev_str and prev_str in extra_dist:
                    prev_s = safe_num(extra_dist[prev_str][ilce]["shares"].get(p))
                elif prev_str and f"{hcol}_Oran_{prev_str}" in row_iu.index:
                    prev_s = safe_num(row_iu[f"{hcol}_Oran_{prev_str}"])
                else:
                    prev_s = None
                parties_d[p] = {
                    "votes": votes,
                    "muhur": muhur,
                    "share": round(share_d, 6),
                    "delta22_26": round((share_d - prev_s) * 100, 3) if prev_s is not None else None,
                    "delta13_26": None,
                }

            dist_hist: dict[str, Any] = {}
            for eyr in ["2003", "2005", "2009"]:
                ed = extra_dist[eyr][ilce]
                dist_hist[eyr] = {
                    "turnout": safe_num(ed["turnout"]),
                    "invalidRate": safe_num(ed["invalidRate"]),
                    "registered": ed["registered"],
                    "cast": ed["cast"],
                    "sandik": ed["sandik"],
                    "shares": {
                        pcode: safe_num(ed["shares"].get(pcode))
                        for pcode in ALL_PARTIES_CATALOG
                    },
                }
            for hy in ["2013", "2018", "2022", "2026"]:
                p_shares: dict[str, float | None] = {}
                for pcode, pcat in ALL_PARTIES_CATALOG.items():
                    cname = f"{pcat['histCol']}_Oran_{hy}"
                    p_shares[pcode] = safe_num(row_iu[cname]) if cname in row_iu.index else None
                dist_hist[hy] = {
                    "turnout": safe_num(row_sys[f"Katilim_{hy}"]),
                    "invalidRate": safe_num(row_sys[f"Gecersiz_Oran_{hy}"]),
                    "registered": safe_int(row_iu[f"Kayitli_Secmen_{hy}"]),
                    "cast": safe_int(row_iu[f"Oy_Kullanan_{hy}"]),
                    "sandik": safe_int(row_iu[f"Sandik_{hy}"]),
                    "shares": p_shares,
                }

            sorted_p = sorted(
                [(code, info["share"]) for code, info in parties_d.items()],
                key=lambda x: -x[1],
            )
            winner_d, w_share = sorted_p[0]
            runner_d, r_share = sorted_p[1]

            d_obj: dict[str, Any] = {
                "name": ilce,
                "seatsTotal": off["seatsTotal"],
                "seatsByParty": off["seatsByParty"],
                "dhondt": off["dhondt"],
                "sandikCount": int(len(sub_s)),
                "mahalleCount": int(sub_s["Mahalle_Kanonik"].nunique()),
                "regionCount": int(sub_s["Belediye_Canon"].nunique()),
                "registered": int(sub_s["Kayitli_Secmen"].sum()),
                "cast": int(sub_s["Oy_Kullanan"].sum()),
                "validBallots": int(sub_s["Gecerli_Pusula"].sum()),
                "invalidBallots": int(sub_s["Gecersiz_Pusula"].sum()),
                "turnout": safe_num(extra_dist[yr_str][ilce]["turnout"]) if yr_str in extra_dist else safe_num(row_sys[f"Katilim_{yr_str}"]),
                "invalidRate": safe_num(extra_dist[yr_str][ilce]["invalidRate"]) if yr_str in extra_dist else safe_num(row_sys[f"Gecersiz_Oran_{yr_str}"]),
                "winner2026": winner_d,
                "runnerUp2026": runner_d,
                "marginPts2026": round((w_share - r_share) * 100, 2),
                "parties2026": parties_d,
                "history": dist_hist,
                "electedMPs": elected_by_dist[ilce],
            }
            if yr in ELECTED_MPS_LEGACY:
                d_obj["electedMPNames"] = ELECTED_MPS_LEGACY[yr].get(ilce, [])
            if off.get("seatNote"):
                d_obj["seatNote"] = off["seatNote"]
            districts_out.append(d_obj)

        # Build Regions (19)

        regions_out = []
        for (ilce, bel_name), rid in sorted(region_id_map.items(), key=lambda x: (DISTRICT_ORDER.index(x[0][0]), x[0][1])):
            sub = df_s[(df_s["Ilce"] == ilce) & (df_s["Belediye_Canon"] == bel_name)]
            reg = int(sub["Kayitli_Secmen"].sum())
            cast = int(sub["Oy_Kullanan"].sum())
            val_b = int(sub["Gecerli_Pusula"].sum())
            inv_b = int(sub["Gecersiz_Pusula"].sum())
            tot_v = int(sub[cfg["totalVotesCol"]].sum())

            p_data = {}
            for p in p_order:
                vcol = cfg["csvVoteCols"][p]
                mcol = cfg["csvMuhurCols"].get(p)
                v = safe_int(sub[vcol].sum()) if vcol in sub.columns else 0
                m = safe_int(sub[mcol].sum()) if (mcol and mcol in sub.columns) else 0
                sh_r = round(v / tot_v, 6) if tot_v > 0 else 0.0
                region_share_history[(yr, rid, p)] = sh_r
                prev_sh_r = region_share_history.get((cfg["prevYear"], rid, p)) if cfg["prevYear"] else None
                delta_prev_r = round((sh_r - prev_sh_r) * 100, 2) if prev_sh_r is not None else None
                p_data[p] = {
                    "votes": v,
                    "muhur": m,
                    "share": sh_r,
                    "deltaPrev": delta_prev_r,
                }
            ranked = sorted(p_data.items(), key=lambda x: -x[1]["share"])
            winner_r, w_obj = ranked[0]
            runner_r, r_obj = ranked[1]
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
                    "winner": winner_r,
                    "runnerUp": runner_r,
                    "marginPts": round((w_obj["share"] - r_obj["share"]) * 100, 2),
                    "parties": p_data,
                    "topCandidates": reg_top_cands.get(rid, []),
                }
            )

        # Build Neighborhoods (236 in 2003, 237 in 2005/2009/2013, 238 in 2018/2022/2026)
        neighborhoods_out = []
        for idx, r in df_mah.iterrows():
            ilce = r["Ilce"]
            mname = r["Mahalle_Kanonik"]
            m_ext = extra_mah[yr_str].get((ilce, mname)) if yr_str in extra_mah else None
            if yr_str in extra_mah:
                if m_ext is None:
                    continue
            elif pd.isna(r[f"Kayitli_Secmen_{yr_str}"]):
                continue
            bel_name = mah_to_region_name[(ilce, mname)]
            rid = region_id_map[(ilce, bel_name)]

            shares_yr: dict[str, float] = {}
            deltas_prev: dict[str, float | None] = {}
            m_prev_ext = extra_mah[prev_str].get((ilce, mname)) if (prev_str and prev_str in extra_mah) else None
            for p in p_order:
                hcol = ALL_PARTIES_CATALOG[p]["histCol"]
                if m_ext is not None:
                    s_val = safe_num(m_ext["shares"].get(p, 0.0)) or 0.0
                elif p == "BAGIMSIZ":
                    tot_esd = float(r[f"Toplam_Esd_{yr_str}"]) if pd.notna(r[f"Toplam_Esd_{yr_str}"]) else 0.0
                    bag_oy = float(r[f"BAGIMSIZ_Oy_{yr_str}"]) if pd.notna(r[f"BAGIMSIZ_Oy_{yr_str}"]) else 0.0
                    divisor = float(df_s[df_s["mahalleId"] == idx]["MV_Carpan"].iloc[0]) if yr == 2013 else 50.0
                    s_val = round((bag_oy / divisor) / tot_esd, 6) if tot_esd > 0 else 0.0
                else:
                    cname = f"{hcol}_Oran_{yr_str}"
                    s_val = safe_num(r[cname]) if cname in r.index and pd.notna(r[cname]) else 0.0
                shares_yr[p] = s_val or 0.0

                if prev_str and prev_str in extra_mah:
                    if m_prev_ext is not None and p in m_prev_ext["shares"]:
                        deltas_prev[p] = round(((s_val or 0.0) - float(m_prev_ext["shares"][p])) * 100, 2)
                    else:
                        deltas_prev[p] = None
                elif prev_str:
                    c_prev = f"{hcol}_Oran_{prev_str}"
                    if c_prev in r.index and pd.notna(r[c_prev]):
                        deltas_prev[p] = round(((s_val or 0.0) - float(r[c_prev])) * 100, 2)
                    else:
                        deltas_prev[p] = None
                else:
                    deltas_prev[p] = None

            ranked = sorted(shares_yr.items(), key=lambda x: -x[1])
            runner_m = ranked[1][0]
            margin_m = round((ranked[0][1] - ranked[1][1]) * 100, 2)

            hist_m: dict[str, Any] = {}
            for eyr in ["2003", "2005", "2009"]:
                em = extra_mah[eyr].get((ilce, mname))
                hist_m[eyr] = (
                    {
                        "sandik": em["sandik"],
                        "registered": em["registered"],
                        "cast": em["cast"],
                        "turnout": safe_num(em["turnout"]),
                        "invalidRate": safe_num(em["invalidRate"]),
                        "winner": em["winner"],
                        "shares": {
                            code_h: safe_num(em["shares"][code_h])
                            for code_h in em["shares"]
                        },
                    }
                    if em is not None
                    else None
                )
            for hy in ["2013", "2018", "2022", "2026"]:
                if pd.isna(r[f"Kayitli_Secmen_{hy}"]):
                    hist_m[hy] = None
                    continue
                yr_shares = {}
                for code_h, pcat in ALL_PARTIES_CATALOG.items():
                    col_yr = f"{pcat['histCol']}_Oran_{hy}"
                    if col_yr in r.index and pd.notna(r[col_yr]):
                        yr_shares[code_h] = safe_num(r[col_yr])
                hist_m[hy] = {
                    "sandik": safe_int(r[f"Sandik_Sayisi_{hy}"]),
                    "registered": safe_int(r[f"Kayitli_Secmen_{hy}"]),
                    "cast": safe_int(r[f"Oy_Kullanan_{hy}"]),
                    "turnout": safe_num(r[f"Katilim_Orani_{hy}"]),
                    "invalidRate": safe_num(r[f"Gecersiz_Orani_{hy}"]),
                    "winner": str(r[f"Kazanan_{hy}"]) if pd.notna(r[f"Kazanan_{hy}"]) else None,
                    "shares": yr_shares,
                }

            cur_winner = m_ext["winner"] if m_ext is not None else str(r[f"Kazanan_{yr_str}"])
            flipped_prev = False
            if prev_str and prev_str in extra_mah and m_prev_ext is not None:
                flipped_prev = cur_winner != m_prev_ext["winner"]
            elif prev_str and pd.notna(r.get(f"Kazanan_{prev_str}")):
                flipped_prev = cur_winner != str(r[f"Kazanan_{prev_str}"])

            party_muhur_m = {
                p: party_mahalle_muhur.get((p, int(idx)), 0)
                for p in p_order
                if p != "BAGIMSIZ"
            }

            traj_str, is_strong, flipped_03_26 = mah_traj_map[(ilce, mname)]
            neighborhoods_out.append(
                {
                    "id": int(idx),
                    "district": ilce,
                    "regionId": rid,
                    "regionName": bel_name,
                    "name": mname,
                    "matchStatus": str(r["Eslesme_Durumu"]),
                    "sandik2026": m_ext["sandik"] if m_ext is not None else safe_int(r[f"Sandik_Sayisi_{yr_str}"]),
                    "registered2026": m_ext["registered"] if m_ext is not None else safe_int(r[f"Kayitli_Secmen_{yr_str}"]),
                    "cast2026": m_ext["cast"] if m_ext is not None else safe_int(r[f"Oy_Kullanan_{yr_str}"]),
                    "turnout2026": safe_num(m_ext["turnout"]) if m_ext is not None else safe_num(r[f"Katilim_Orani_{yr_str}"]),
                    "invalidRate2026": safe_num(m_ext["invalidRate"]) if m_ext is not None else safe_num(r[f"Gecersiz_Orani_{yr_str}"]),
                    "winner2026": cur_winner,
                    "runnerUp2026": runner_m,
                    "marginPts2026": margin_m,
                    "trajectory": traj_str,
                    "isStronghold": is_strong,
                    "flipped22_26": flipped_prev,
                    "flipped13_26": flipped_03_26,
                    "shares2026": shares_yr,
                    "partyMuhur": party_muhur_m,
                    "deltas22_26": deltas_prev,
                    "history": hist_m,
                }
            )

        # Build Ballot Boxes
        ballot_boxes_out = []
        for _, r in df_s.sort_values(["Ilce", "Sandik_No"]).iterrows():
            shares_b = {}
            muhur_b = {}
            for p in p_order:
                hcol = ALL_PARTIES_CATALOG[p]["histCol"]
                # Sandik CSV uses TKP-YG_Oran in 2018
                oran_col = "TKP-YG_Oran" if (p == "TKP-YG") else f"{p}_Oran"
                shares_b[p] = round(float(r[oran_col]), 6) if oran_col in df_s.columns else 0.0
                mcol = cfg["csvMuhurCols"].get(p)
                muhur_b[p] = safe_int(r[mcol]) if (mcol and mcol in df_s.columns) else 0

            ballot_boxes_out.append(
                {
                    "district": r["Ilce"],
                    "regionId": r["regionId"],
                    "regionName": r["Belediye_Canon"],
                    "mahalle": r["Mahalle_Kanonik"],
                    "mahalleId": int(r["mahalleId"]),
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
                    "shares": shares_b,
                    "muhur": muhur_b,
                }
            )

        meta_out = {
            "election": {
                "year": yr,
                "prevYear": cfg["prevYear"],
                "title": cfg["title"],
                "shortTitle": f"KKTC Seçim Analizi {yr}",
                "date": cfg["date"],
                "system": cfg["system"],
                "hasKarma": cfg["hasKarma"],
                "hasCandidateData": has_cands,
                "thresholdPct": 5.0,
                "thresholdVotes": round(tot_valid_votes * 0.05, 1),
                "totalSeats": 50,
                "majoritySeats": 26,
                "totalSandik": len(ballot_boxes_out),
                "registeredVoters": macro_row["registered"],
                "votersCast": macro_row["cast"],
                "turnout": macro_row["turnout"],
                "validBallots": macro_row["validBallots"],
                "invalidBallots": macro_row["invalidBallots"],
                "invalidRate": macro_row["invalidRate"],
                "totalValidVotes": macro_row["totalValidVotes"],
                "githubRepo": "RYucel/kktc-secim-2026",
                "githubBranch": "main",
                "sourceLabel": "YSK Resmi Kesin Seçim Sonuçları (2003–2026)",
            },
            "parties": parties_out,
            "nationalPartyHistory": national_party_history,
            "historicalMacro": historical_macro,
            "districts": districts_out,
            "trajectories": trajectories_out,
        }

        yr_dir = YEARS_OUT / yr_str
        write_json(yr_dir / "meta.json", meta_out)
        write_json(yr_dir / "regions.json", regions_out)
        write_json(yr_dir / "neighborhoods.json", neighborhoods_out)
        write_json(yr_dir / "ballot_boxes.json", ballot_boxes_out)
        write_json(yr_dir / "candidates.json", candidates_out)
        for slug, mapping in cand_mahalle_by_party.items():
            write_json(yr_dir / "cand_mahalle" / f"{slug}.json", mapping)

        # Keep 2026 root data/ files synced for backward compatibility
        if yr == 2026:
            write_json(DATA_OUT / "meta.json", meta_out)
            write_json(DATA_OUT / "regions.json", regions_out)
            write_json(DATA_OUT / "neighborhoods.json", neighborhoods_out)
            write_json(DATA_OUT / "ballot_boxes.json", ballot_boxes_out)
            write_json(DATA_OUT / "candidates.json", candidates_out)
            for slug, mapping in cand_mahalle_by_party.items():
                write_json(DATA_OUT / "cand_mahalle" / f"{slug}.json", mapping)

        print(
            f"  Wrote {yr_str}: {len(ballot_boxes_out)} sandik, {len(neighborhoods_out)} mahalle, "
            f"{len(regions_out)} region, {len(candidates_out)} candidates"
        )


if __name__ == "__main__":
    main()
