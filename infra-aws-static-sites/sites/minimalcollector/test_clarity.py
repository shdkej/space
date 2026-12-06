"""Privacy-first Clarity integration checks for generated public pages."""
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent
DIST = ROOT / "dist"
PAGES = ["index.html", "workroom.html", "studio.html", "reels.html", "reels/01.html", "reels/02.html"]


class ClaritySetupTest(unittest.TestCase):
    def test_every_public_page_has_one_consent_control_and_no_inline_tag(self):
        for name in PAGES:
            with self.subTest(page=name):
                html = (DIST / name).read_text()
                self.assertEqual(html.count('src="consent.js"'), 1)
                self.assertEqual(html.count('id="analytics-choice"'), 1)
                self.assertNotIn("www.clarity.ms/tag/", html)

    def test_tag_requires_opt_in_and_revoke_reloads(self):
        script = (DIST / "consent.js").read_text()
        self.assertIn("zn5se996f0", script)
        self.assertIn("if (choice === 'yes') startClarity()", script)
        self.assertIn("clarity('consentv2'", script)
        self.assertIn("analytics_Storage: 'granted'", script)
        self.assertIn("ad_Storage: 'denied'", script)
        self.assertIn("location.reload()", script)

    def test_privacy_notice_exists(self):
        notice = (DIST / "privacy.html").read_text()
        self.assertIn("Microsoft Clarity", notice)
        self.assertIn("분석 설정", notice)


if __name__ == "__main__":
    unittest.main()
