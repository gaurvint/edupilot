"""Lexical retrieval with an extractive, source-linked answer."""
from collections import Counter
from math import log
from pydantic import BaseModel, Field, model_validator
from .notes import Passage, MAX_CHARS, terms, sentences


class Question(BaseModel):
    generate: bool = False
    query: str = Field(min_length=1, max_length=500)
    parts: list[Passage] = Field(min_length=1, max_length=600)

    @model_validator(mode="after")
    def limit(self):
        if sum(len(part.text) for part in self.parts) > MAX_CHARS or not self.query.strip():
            raise ValueError("Use a shorter source and a nonempty question.")
        return self


def normal(word):
    # A tiny plural heuristic, not a full linguistic stemmer.
    return word[:-1] if len(word) > 4 and word.endswith("s") and not word.endswith(("ss", "us", "is")) else word


def tokens(text):
    return [normal(w) for w in terms(text)]


def retrieve(query, parts):
    words = set(tokens(query))
    if not words:
        return []
    docs = [Counter(tokens(p.text)) for p in parts]
    n = len(docs)
    avg = sum(map(Counter.total, docs)) / n or 1
    df = Counter(word for doc in docs for word in doc)
    ranked = []
    for i, freq in enumerate(docs):
        overlap = words.intersection(freq)
        if not overlap:
            continue
        length = freq.total()
        score = 0
        for word in sorted(overlap):
            idf = log(1 + (n - df[word] + 0.5) / (df[word] + 0.5))
            hits = freq[word]
            score += idf * (hits * 2.2) / (hits + 1.2 * (0.25 + 0.75 * length / avg))
        ranked.append((i, score))
    ranked.sort(key=lambda item: -item[1])
    return [i for i, score in ranked[:3] if score >= ranked[0][1] * 0.24]


def answer(request):
    ids = retrieve(request.query, request.parts)
    if not ids:
        return dict(mode="missing", text="I couldn't find matching terms in this material. Try the wording from the notes or choose a different source.", refs=[])
    evidence = [request.parts[i].text for i in ids]
    words = set(tokens(request.query))
    extracts = []
    for block in evidence:
        ranked = sorted(sentences(block), key=lambda s: -len(words.intersection(tokens(s))))
        extracts.append(ranked[0])
    return dict(mode="extract", text="\n\n".join(dict.fromkeys(extracts)), refs=ids)


class TopicSet(BaseModel):
    topics: list[str] = Field(max_length=15)
    parts: list[Passage] = Field(min_length=1, max_length=600)

    @model_validator(mode="after")
    def limit(self):
        if sum(len(p.text) for p in self.parts)>MAX_CHARS or any(len(t)>500 for t in self.topics):
            raise ValueError("Too much material for one topic map.")
        return self
