from __future__ import annotations

import hashlib
import math
import re
from typing import Dict, List, Tuple

_ARABIC_DIACRITICS = re.compile(r"[\u064B-\u065F\u0670\u0640]")
_NON_WORD = re.compile(r"[^\w\u0600-\u06FF]+")

_STOPWORDS = {
    "في", "من", "على", "إلى", "الى", "عن", "مع", "هذا", "هذه", "ذلك", "تلك",
    "التي", "الذي", "الذين", "ما", "ماذا", "كيف", "هل", "متى", "أين", "اين",
    "لماذا", "تم", "كان", "كانت", "يكون", "أن", "ان", "إن", "أو", "او", "و",
    "ثم", "بعد", "قبل", "عند", "بين", "خلال", "حول", "كل", "بعض", "غير", "لا",
    "لم", "لن", "قد", "لقد", "سابقا", "السابق", "السابقة", "هو", "هي", "نحن",
    "هم", "بسبب", "أدى", "ادى", "عندي", "لدي", "يوجد", "هناك", "مشكل", "مشكله",
    "the", "is", "are", "was", "were", "what", "how", "why", "when", "where",
    "which", "who", "in", "on", "at", "to", "for", "of", "with", "and", "or",
    "a", "an", "we", "our", "did", "do", "does", "have", "has", "had", "this",
    "that", "these", "those", "from", "by", "as", "into", "during", "before",
    "issue", "problem", "have", "facing",
}

# Colloquial & synonym expansion map for Arabic + English operational terms
_SYNONYM_EXPANSIONS: Dict[str, List[str]] = {
    "طلمب": ["مضخة", "ضخ"],
    "بمب": ["مضخة", "ضخ"],
    "ماتور": ["محرك", "كهربائي"],
    "موتور": ["محرك", "كهربائي"],
    "ماطور": ["محرك", "كهربائي"],
    "يسخن": ["حرارة", "ارتفاع"],
    "ساخن": ["حرارة", "ارتفاع"],
    "يحمي": ["حرارة", "ارتفاع"],
    "سخون": ["حرارة", "ارتفاع"],
    "رولمان": ["محمل", "بيرنج"],
    "تشيلر": ["تبريد", "مكيف", "خوادم"],
    "شيلر": ["تبريد", "مكيف"],
    "نت": ["شبكة", "اتصال"],
    "انترنت": ["شبكة", "اتصال"],
    "سويتش": ["موزع", "شبكة", "منفذ"],
    "بورت": ["منفذ", "شبكة"],
    "برنتر": ["طابعة", "طباعة"],
    "طافي": ["توقف", "offline"],
    "يهنج": ["توقف", "بطء", "تعليق"],
    "ميه": ["مياه", "ماء"],
    "ماء": ["مياه", "ضغط"],
    "ضعيف": ["انخفاض", "بطء"],
    "يفصل": ["انقطاع", "توقف", "فصل"],
    "تلف": ["عطل", "تآكل"],
    "طقطق": ["صوت", "اهتزاز", "تكهف"],
    "رجه": ["اهتزاز"],
    "سيرفر": ["خادم", "خوادم", "تخزين"],
    "هارد": ["قرص", "تخزين", "nas"],
    "سنسور": ["حساس", "استشعار"],
}

_CONCEPT_CLUSTERS: Dict[str, List[str]] = {
    "water_pump": [
        "مضخ", "طلمب", "ضخ", "بمب", "تكهف", "تجويف", "مانع تسرب", "ميكانيكال سيل",
        "سحب مياه", "طقطق", "pump", "cavitation", "impeller", "seal", "suction",
    ],
    "water_pressure": [
        "ضغط مياه", "انخفاض ضغط", "ضغط الماء", "ادوار عليا", "صمام تخفيض", "محبس",
        "هواء بالخط", "تدفق مياه", "خط امداد", "انبوب", "ماسور", "تكلس",
        "pressure", "valve", "prv", "airlock", "flow",
    ],
    "electric_motor": [
        "محرك", "موتور", "ماتور", "ماطور", "حرار", "سخون", "يسخن", "ساخن",
        "تبريد محرك", "مروحه", "رولمان", "بيرنج", "محمل", "ملفات", "امبير",
        "motor", "overheat", "bearing", "cooling fan", "amp",
    ],
    "network_lan": [
        "شبكه", "اتصال", "انترنت", "داخليه", "سويتش", "موجه", "راوتر", "حلقه",
        "كابل", "كيبل", "عاصفه بث", "اي بي", "نت", "network", "lan", "outage",
        "switch", "stp", "loop", "vlan", "broadcast",
    ],
    "switch_port": [
        "منفذ", "بورت", "موزع", "الياف", "ضوئيه", "sfp", "دوبلكس", "سرعه منفذ",
        "crc", "link down", "port", "transceiver", "duplex", "fiber", "patch",
    ],
    "cooling_chiller": [
        "تبريد", "تكييف", "مكيف", "تشيلر", "شيلر", "فريون", "غاز تبريد", "مكثف",
        "كمبريسور", "مبخر", "ثلج", "مبرد", "غرفه خوادم", "chiller", "hvac",
        "refrigerant", "condenser", "compressor",
    ],
    "power_ups": [
        "كهرباء", "تغذيه كهربائيه", "انقطاع تيار", "بطاري", "ups", "يو بي اس",
        "مولد", "محول", "فولت", "تيار", "صمود", "شحن 100", "power", "battery",
        "backup", "voltage",
    ],
    "network_printer": [
        "طابع", "طباع", "برنتر", "ورق", "حبر", "سبولر", "تعليق طباع", "تعارض عناوين",
        "اوفلاين", "offline", "printer", "spooler", "dhcp", "ip conflict", "print",
    ],
    "storage_nas": [
        "تخزين", "قرص", "هارد", "سيرفر", "خادم", "رايد", "نسخ احتياط", "تلف قرص",
        "nas", "raid", "degraded", "disk", "storage", "drive", "backplane", "backup",
    ],
    "sensor_plc": [
        "استشعار", "حساس", "سنسور", "مراقب", "تقطع اتصال", "تداخل كهرومغناطيسي",
        "اشاره", "تحكم", "120 اوم", "plc", "sensor", "iot", "modbus", "rs485", "emi",
    ],
    "compressor_vibration": [
        "اهتزاز", "ضاغط هواء", "كمبريسور هواء", "محاذاه", "قواعد تثبيت", "سير",
        "رنين", "vibration", "alignment", "air compressor", "mount",
    ],
    "maintenance_safety": [
        "صيان", "تحذير", "خطا", "اخطاء", "سلام", "فحص", "عزل", "قفل", "توقف",
        "تجنب", "warning", "safety", "lockout", "tagout", "loto", "maintenance", "avoid",
    ],
}


def normalize_text(text: str) -> str:
    """Normalize Arabic and English text for consistent semantic and lexical matching."""
    if not text:
        return ""
    cleaned = _ARABIC_DIACRITICS.sub("", text.lower())
    cleaned = (
        cleaned.replace("أ", "ا")
        .replace("إ", "ا")
        .replace("آ", "ا")
        .replace("ة", "ه")
        .replace("ى", "ي")
        .replace("ؤ", "و")
        .replace("ئ", "ي")
    )
    return cleaned


def _stem_arabic_token(token: str) -> str:
    """Lightweight deterministic Arabic stemmer for search recall."""
    if len(token) <= 3:
        return token
    for prefix in ("وال", "بال", "كال", "فال", "لل", "ال"):
        if token.startswith(prefix) and len(token) - len(prefix) >= 3:
            token = token[len(prefix):]
            break
    if len(token) >= 5 and token[0] in ("و", "ب", "ف", "ك", "ل"):
        token = token[1:]
    for suffix in ("ات", "ون", "ين", "ان", "يه", "ها", "هم", "كم", "ه"):
        if token.endswith(suffix) and len(token) - len(suffix) >= 3:
            token = token[: -len(suffix)]
            break
    return token


def tokenize(text: str, expand_synonyms: bool = True) -> List[str]:
    """Tokenize, lightly stem, and optionally expand colloquial Arabic/English synonyms."""
    norm = normalize_text(text)
    raw_tokens = [t for t in _NON_WORD.split(norm) if len(t) >= 2]
    tokens: List[str] = []
    for tok in raw_tokens:
        if tok in _STOPWORDS:
            continue
        stemmed = _stem_arabic_token(tok)
        if stemmed not in _STOPWORDS and len(stemmed) >= 2:
            tokens.append(stemmed)
        if tok != stemmed:
            tokens.append(tok)
        if expand_synonyms:
            for key, expansions in _SYNONYM_EXPANSIONS.items():
                if normalize_text(key) in tok:
                    for exp in expansions:
                        exp_norm = normalize_text(exp)
                        tokens.append(exp_norm)
                        tokens.append(_stem_arabic_token(exp_norm))
    return tokens


def extract_concepts(text: str) -> Dict[str, float]:
    """Identify domain concept activations in normalized text."""
    norm = normalize_text(text)
    # Also include expanded synonym text for concept matching
    expanded = norm
    for key, expansions in _SYNONYM_EXPANSIONS.items():
        if normalize_text(key) in norm:
            expanded += " " + " ".join(normalize_text(x) for x in expansions)

    scores: Dict[str, float] = {}
    for concept, triggers in _CONCEPT_CLUSTERS.items():
        hits = 0
        for trig in triggers:
            if normalize_text(trig) in expanded:
                hits += 1
        if hits > 0:
            scores[concept] = min(1.0, 0.5 + 0.25 * hits)
    return scores


def compute_local_embedding(text: str, dim: int = 384) -> List[float]:
    """
    Create a deterministic L2-normalized 384-d semantic embedding combining:
    - Domain concept projection (first 64 dims)
    - Stemmed + synonym-expanded token hashing (next 192 dims)
    - Character 3-4 gram hashing (final 128 dims)
    """
    vec = [0.0] * dim
    norm = normalize_text(text)
    tokens = tokenize(text, expand_synonyms=True)
    concepts = extract_concepts(text)

    concept_band = min(64, dim)
    for concept, weight in concepts.items():
        h = int(hashlib.blake2b(concept.encode("utf-8"), digest_size=4).hexdigest(), 16)
        idx1 = h % concept_band
        idx2 = (h >> 8) % concept_band
        vec[idx1] += weight * 3.0
        vec[idx2] += weight * 2.2

    token_start = concept_band
    token_band = max(1, min(192, dim - token_start))
    for tok in tokens:
        h = int(hashlib.blake2b(tok.encode("utf-8"), digest_size=8).hexdigest(), 16)
        idx = token_start + (h % token_band)
        sign = 1.0 if ((h >> 16) & 1) == 0 else -1.0
        vec[idx] += sign * 1.4

    ngram_start = token_start + token_band
    ngram_band = max(1, dim - ngram_start)
    compact = re.sub(r"\s+", " ", norm).strip()
    for n in (3, 4):
        if len(compact) >= n:
            for i in range(len(compact) - n + 1):
                gram = compact[i : i + n]
                h = int(hashlib.blake2b(gram.encode("utf-8"), digest_size=4).hexdigest(), 16)
                idx = ngram_start + (h % ngram_band)
                sign = 1.0 if ((h >> 12) & 1) == 0 else -1.0
                vec[idx] += sign * 0.45

    norm_sq = sum(v * v for v in vec)
    if norm_sq > 0:
        inv = 1.0 / math.sqrt(norm_sq)
        vec = [round(v * inv, 6) for v in vec]
    return vec


def cosine_similarity(a: List[float], b: List[float]) -> float:
    """Compute cosine similarity between two equal-length vectors."""
    if not a or not b or len(a) != len(b):
        return 0.0
    dot = sum(x * y for x, y in zip(a, b))
    na = math.sqrt(sum(x * x for x in a))
    nb = math.sqrt(sum(y * y for y in b))
    if na == 0.0 or nb == 0.0:
        return 0.0
    return max(0.0, min(1.0, dot / (na * nb)))


def lexical_overlap_score(query: str, document: str) -> Tuple[float, List[str]]:
    """Compute stemmed + synonym-expanded lexical and concept overlap score."""
    q_tokens = set(tokenize(query, expand_synonyms=True))
    d_tokens = set(tokenize(document, expand_synonyms=True))
    if not q_tokens:
        return 0.0, []
    matched = sorted(q_tokens.intersection(d_tokens))
    token_ratio = len(matched) / max(1, len(q_tokens))

    q_concepts = set(extract_concepts(query).keys())
    d_concepts = set(extract_concepts(document).keys())
    concept_overlap = 0.0
    if q_concepts and d_concepts:
        concept_overlap = len(q_concepts.intersection(d_concepts)) / len(q_concepts)

    score = min(1.0, 0.52 * token_ratio + 0.48 * concept_overlap)
    return score, matched
