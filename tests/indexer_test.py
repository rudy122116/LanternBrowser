"""Offline fixtures for the optional Lantern web index builder."""
from pathlib import Path
import sys
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "tools"))
import web_index as index


class Indexer(unittest.TestCase):
    def test_publisher_boundaries(self):
        for url in ["http://example.org", "https://u:pw@example.org/",
                    "https://example.org:9000", "https://example.org/?secret",
                    "//elsewhere.example.org/a", "file:///test", "data:text/html,test"]:
            self.assertIsNone(index.public_url(url, "https://example.org/"))
        self.assertEqual(index.public_url("/alpha#here", "https://example.org/"),
                         "https://example.org/alpha")
        with patch("socket.getaddrinfo",return_value=[(2,1,6,"",("127.0.0.1",443))]):
            with self.assertRaises(ValueError):
                index.fetch("https://example.org/")

    def test_policy_limits_and_media(self):
        calls, pauses = [], []
        root = "https://example.org/"
        data = {
            "": """<title>Start &amp; Learn</title><a href="/news">link</a>
              <a href="/product">store</a><a href="/blocked">blocked</a>
              <a href="/hidden">page</a><a href="/film">video</a>
              <a href="/ads" rel="nofollow">no</a><a href="/">loop</a>""",
            "news": '<meta property="og:type" content="article"><title>Science</title>',
            "product": '<meta property="og:type" content="product"><meta property="og:title" content="Camera">',
            "hidden": '<meta name="robots" content="noindex,nofollow"><title>omit</title><a href="/private">link</a>',
            "film": '<meta property="og:type" content="video.movie"><title>Film</title><meta name="description" content="hidden">',
        }

        def get(url):
            key = url.removeprefix(root)
            if key == "robots.txt":
                return 200,"text/plain","User-agent: *\nDisallow: /blocked\nCrawl-delay: 4",""
            calls.append(key)
            return 200,"text/html",data[key],"nosnippet" if key == "film" else ""

        pages = list(index.crawl(root, 10, get=get, pause=pauses.append))
        self.assertEqual(calls, ["","news","product","hidden","film"])
        self.assertEqual(pauses, [4]*5)
        self.assertEqual([x[-1] for x in pages], ["Web","News","Shopping","Videos"])
        self.assertEqual(pages[0][1], "Start & Learn")
        self.assertEqual(pages[-1][2], "")
        self.assertEqual(len(list(index.crawl(root, 1, get=get, pause=pauses.append))), 1)

    def test_unavailable_policy(self):
        with self.assertRaises(ValueError):
            list(index.crawl("https://example.org/", 2, get=lambda _: (503,"text/plain","","")))


if __name__ == "__main__":
    unittest.main()
