from io import BytesIO
from pathlib import Path
import json
import unittest

from fastapi.testclient import TestClient
from pypdf import PdfWriter
from pypdf.generic import NameObject, DictionaryObject, DecodedStreamObject
from app import app
from learning.notes import analyse
from learning.tutor import retrieve, Question

client = TestClient(app)
sample = "A vector clock records causal relationships between events.\n\nReplication keeps multiple copies of data on different machines."
parts = analyse([sample])["parts"]


def example_pdf():
    stream = BytesIO()
    writer = PdfWriter()
    writer.add_blank_page(550, 500)
    page = writer.add_blank_page(550, 500)
    font = DictionaryObject({NameObject("/Type"): NameObject("/Font"),
                             NameObject("/Subtype"): NameObject("/Type1"),
                             NameObject("/BaseFont"): NameObject("/Helvetica")})
    page[NameObject("/Resources")] = DictionaryObject({
        NameObject("/Font"): DictionaryObject({NameObject("/F1"): font})})
    content = DecodedStreamObject()
    content.set_data(b"BT /F1 12 Tf 40 400 Td (A mutex is a lock for a critical section.) Tj ET")
    page[NameObject("/Contents")] = writer._add_object(content)
    writer.write(stream)
    return stream.getvalue()


class TestStudy(unittest.TestCase):
    def upload(self, data, media="text/plain"):
        return client.post("/api/material", content=data, headers={"content-type":media})

    def test_text(self):
        result = self.upload(sample).json()
        self.assertEqual(result["cards"][0]["term"], "vector clock")
        self.assertEqual(result["cards"][1]["loc"], 1)
        self.assertIn("_____", result["cards"][0]["prompt"])
        self.assertEqual(result["overview"], [0, 1])

    def test_pdf_page(self):
        r = self.upload(example_pdf(),"application/pdf")
        self.assertEqual(r.json()["parts"][0]["page"], 2)
        self.assertEqual(r.json()["cards"][0]["term"], "mutex")

    def test_empty_pdf(self):
        writer, buf = PdfWriter(), BytesIO()
        writer.add_blank_page(80, 80)
        writer.write(buf)
        self.assertIn("OCR", self.upload(buf.getvalue(),"application/pdf").json()["detail"])

    def test_limit_and_invalid(self):
        for data, kind, code in [(b"bad","application/pdf",422),("x","text/plain",422),
                                 (b"\xff\x00","text/plain",422),("x"*4_000_001,"text/plain",413),
                                 ("a"*180001,"text/plain",422),("no","image/png",415)]:
            with self.subTest(kind=kind, code=code):
                self.assertEqual(self.upload(data,kind).status_code,code)

    def test_split_and_no_loss(self):
        r = self.upload("abc "*900).json()
        self.assertEqual(sum(p["text"].count("abc") for p in r["parts"]),900)
        self.assertLessEqual(max(len(p["text"]) for p in r["parts"]),850)

    def test_rank(self):
        q = Question(query="Explain vector clocks", parts=parts)
        self.assertEqual(retrieve(q.query, q.parts), [0])

    def test_citation(self):
        r = client.post("/api/ask", json=dict(query="How does replication work?", parts=parts))
        self.assertEqual(r.json()["refs"], [1])
        self.assertIn("copies", r.json()["text"])
        self.assertEqual(r.headers["cache-control"],"no-store")

    def test_missing(self):
        for text in ["electromagnetism","why is it?"]:
            r = client.post("/api/ask",json=dict(query=text,parts=parts))
            self.assertEqual(r.json()["refs"], [])
            self.assertEqual(r.json()["mode"], "missing")

    def test_invalid_question(self):
        for q in ["   ","a"*501]:
            self.assertEqual(client.post("/api/ask",json=dict(query=q,parts=parts)).status_code,422)

    def test_no_cloud_model(self):
        self.assertEqual(client.get("/api/status").json()["mode"],"source-search")
        response = client.post("/api/ask", json=dict(query="replication",parts=parts))
        self.assertEqual(response.json()["mode"], "extract")

    def test_no_match_has_no_citation(self):
        result = client.post("/api/ask", json=dict(query="neuroscience",parts=parts)).json()
        self.assertEqual(result["refs"], [])
        self.assertEqual(result["mode"], "missing")

    def test_assets(self):
        for path in ["/", "/app.js","/style.css","/study.mjs","/assets/flight.webp","/samples.json"]:
            self.assertEqual(client.get(path).status_code,200)
        self.assertEqual(client.get("/.env.example").status_code,404)

    def test_starter_material(self):
        decks=json.loads(Path("public/samples.json").read_text())
        self.assertEqual([len(d["cards"]) for d in decks],[12,10,8])
        for deck in decks:
            for card in deck["cards"]:
                self.assertIn(card["fact"],deck["parts"][card["loc"]]["text"])
                self.assertNotIn(card["term"].lower(),card["prompt"].lower())


if __name__ == "__main__":
    unittest.main()
