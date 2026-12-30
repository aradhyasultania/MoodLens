"""Site totals: counted only on the live site, and nothing about them is public."""

import pytest

from moodlens_simplified import app


@pytest.mark.parametrize("host, counting", [
    ("trymoodlens.vercel.app", "true"),
    ("mood-lens-lovat.vercel.app", "true"),
    ("mood-lens-abc123.vercel.app", "false"),
    ("localhost:5001", "false"),
])
def test_only_the_live_site_is_counted(host, counting):
    page = app.test_client().get("/", headers={"Host": host}).get_data(as_text=True)
    assert f"window.MOODLENS_COUNTING = {counting};" in page


def test_numbers_page_holds_no_numbers_itself():
    page = app.test_client().get("/numbers").get_data(as_text=True)
    assert 'content="noindex"' in page
    assert '<div id="numbers" hidden>' in page


def test_privacy_page_explains_site_totals():
    page = app.test_client().get("/privacy").get_data(as_text=True)
    assert 'id="totals"' in page
    assert "Leave me out of site totals" in page


def test_privacy_page_explains_feedback():
    page = app.test_client().get("/privacy").get_data(as_text=True)
    assert 'id="feedback"' in page


@pytest.mark.parametrize("path", ["/check-in", "/name"])
def test_feedback_question_can_check_for_crisis(path):
    page = app.test_client().get(path).get_data(as_text=True)
    assert 'id="feedbackText"' in page
    assert "js/crisis-check.js" in page
