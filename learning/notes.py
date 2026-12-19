"""Extract page-aware passages and make revision cards without a model."""
from collections import Counter
from io import BytesIO
import re
from pypdf import PdfReader
from pydantic import BaseModel, Field

MAX_CHARS = 180_000
MAX_BYTES = 4_000_000
MAX_CARDS = 160
STOP = set("""the an a at as can are by be to do from in and it is of or this for that i
how which what with was were their on about when why these into does did your please explain
there tell me would should could give my also its but will than then all has have had those
note notes use using may more who where between describe define show based example examples
following under within through each such only after during before any most first second
difference compare question questions answer used here some one two if not our where much
other means called named known make we you they them very both many about just""".split())


def terms(text):
    return [w for w in re.findall(r"[^\W_]+(?:[+#][+#]?)?", text.casefold())
            if w not in STOP and len(w) > 1]


class Passage(BaseModel):
    page: int = Field(ge=1, le=120)
    text: str = Field(min_length=1, max_length=950)


def pages_from(data: bytes, is_pdf: bool):
    if len(data) > MAX_BYTES:
        raise ValueError("Use a file up to 4 MB.")
    if not is_pdf:
        try:
            value = data.decode("utf-8-sig")
        except UnicodeDecodeError:
            raise ValueError("Use a UTF-8 text file or a text-based PDF.") from None
        if "\x00" in value:
            raise ValueError("This does not look like a text file.")
        return [value]
    if not data.startswith(b"%PDF-"):
        raise ValueError("This file does not have a PDF header.")
    try:
        pdf = PdfReader(BytesIO(data))
        if pdf.is_encrypted:
            raise ValueError("Unlock the PDF before importing it.")
        if len(pdf.pages) > 120:
            raise ValueError("Split PDFs longer than 120 pages.")
        pages = []
        for page in pdf.pages:
            pages.append(page.extract_text() or "")
            if sum(map(len, pages)) > MAX_CHARS:
                raise ValueError("Split the file into smaller chapters (180,000 characters each).")
        return pages
    except ValueError as exc:
        if str(exc).startswith(("Unlock the", "Split ")):
            raise
        raise ValueError("Could not read this PDF. Try exporting it again.") from None
    except Exception:
        raise ValueError("Could not read this PDF. Try exporting it again.") from None


def sentences(text):
    return re.split(r"(?<=[.!?])\s+|\n+", text)


def passages(pages):
    if sum(map(len, pages)) > MAX_CHARS:
        raise ValueError("Split the material into chapters under 180,000 characters.")
    parts = []
    for page, raw in enumerate(pages, 1):
        raw = re.sub(r"(?<=\w)-\r?\n(?=[a-z])", "", raw)
        for block in re.split(r"\n\s*\n", raw):
            text = " ".join(block.split())
            while text:
                cut = len(text)
                if cut > 850:
                    cut = text.rfind(". ", 350, 850) + 1 or text.rfind(" ", 350, 850)
                    if cut < 350:
                        cut = 850
                parts.append(Passage(page=page, text=text[:cut]))
                text = text[cut:].strip()
                if len(parts) > 600:
                    raise ValueError("Too many paragraphs. Please split this file into chapters.")
    if not parts or sum(len(p.text) for p in parts) < 25:
        raise ValueError("Add at least 25 characters of selectable text. Scans need OCR first.")
    return parts


def cards_for(parts):
    # A definition gives us a natural answer. Otherwise mask a salient content word.
    cards, seen = [], set()
    counts = Counter(w for p in parts for w in terms(p.text))
    for loc, part in enumerate(parts):
        for line in sentences(part.text):
            line = line.strip(" #-•\t")
            if not 22 <= len(line) <= 370:
                continue
            match = re.match(r"^(?:[Aa]n? |[Tt]he )?([\w+/#() -]{2,55}?)(?= (?:is|are|refers to|describes|means|allows|uses|provides|ensures|keeps|prevents|measures|tracks|records|represents|assign|captures|makes|asks|saves|gives|returns)\b|[:–])", line, re.I)
            if match and len(match[1].split()) <= 6 and terms(match[1]):
                key = match[1].strip()
            else:
                choices = [w for w in re.findall(r"\b[\w-]{4,}\b", line)
                           if w.lower() not in STOP and not w.isnumeric()]
                if not choices:
                    continue
                key = max(choices, key=lambda w: (w.isupper(), counts[w.lower()], len(w)))
            if key.casefold() in seen or len(key) > 65:
                continue
            pattern = r"(?<!\w)" + re.escape(key) + r"(?!\w)"
            prompt = re.sub(pattern, "_____", line, flags=re.I)
            if prompt == line or len(prompt) < 16:
                continue
            cards.append(dict(term=key, prompt=prompt, fact=line, loc=loc))
            seen.add(key.casefold())
            if len(cards) >= MAX_CARDS:
                return cards
    return cards


def analyse(pages):
    parts = passages(pages)
    cards = cards_for(parts)
    # Keep all original passages for the reader and a short extractive outline.
    highlights = list(dict.fromkeys(card["loc"] for card in cards))
    highlights += [i for i in range(len(parts)) if i not in highlights]
    overview = sorted(highlights[:8])
    return dict(parts=[p.model_dump() for p in parts], cards=cards,
                overview=overview, pages=len(pages))
