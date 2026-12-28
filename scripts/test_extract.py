"""Regression tests for speaker isolation using synthetic text."""

import unittest
from extract import extract


class Extraction(unittest.TestCase):
    def test_speaker(self):
        for method, template in [
            ("timestamp", "{}\n(00:00:30) {}"),
            ("line", "{}:\n{}"),
            ("colon", "{}: {}"),
        ]:
            with self.subTest(method=method):
                transcript = "\n".join(
                    template.format(label, line)
                    for label, line in [
                        ("Host", "intro"),
                        ("Guest", "first"),
                        ("Other Guest", "another opinion"),
                        ("Dr. Pașca", "other speaker's opinion"),
                        ("Speaker 3", "another turn"),
                        ("O'Connor", "another turn"),
                        ("Guest", "last"),
                        ("Host", "bye"),
                    ]
                )
                self.assertEqual(extract(transcript, method + "/Guest"), "first last")
                self.assertEqual(extract(transcript, method + "/Someone"), "")

    def test_spliced_turn(self):
        self.assertEqual(
            extract(
                "Host:\nOne. Dr. Guest Name: Never include this.\nHost:\nTwo.",
                "line/Host",
            ),
            "One. Two.",
        )

    def test_newsletter(self):
        source = "sent by\nJames Clear\n3 IDEAS FROM ME\n“first”\n2 QUOTES FROM OTHERS\nsecond"
        self.assertEqual(extract(source, "newsletter"), "first")
        self.assertEqual(extract(source.replace("QUOTES", "OTHER"), "newsletter"), "")

    def test_author_and_replies(self):
        page = "Title\nNaval\n·\nMay 8, 2010\nfirst\nSign up for updates\ncomments"
        self.assertEqual(extract(page, "venture"), "first")
        self.assertEqual(extract(page.replace("Naval", "Someone"), "venture"), "")
        self.assertEqual(
            extract("Blog\n»\nTitle\nfirst\nReply\ncomment", "newport"), ""
        )

    def test_letter(self):
        text = "To the shareholders of Berkshire Hathaway\nfirst\nChairman of the Board\nVice Chairman’s Thoughts – Past and Future\nsecond\nCharles T. Munger"
        self.assertEqual(extract(text, "letter"), "first")
        self.assertEqual(extract(text, "munger"), "second")


if __name__ == "__main__":
    unittest.main()
