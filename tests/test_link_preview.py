"""The picture and text apps show when someone shares a MoodLens link."""

import re
import struct

from moodlens_simplified import app


def test_shared_links_show_the_logo():
    client = app.test_client()
    page = client.get("/").get_data(as_text=True)
    tags = dict(re.findall(r'<meta (?:property|name)="((?:og|twitter):[^"]+)" content="([^"]+)">', page))

    assert tags["og:title"].startswith("MoodLens")
    assert tags["og:description"]
    # With a site name, LinkedIn shows that on the card instead of the address.
    assert "og:site_name" not in tags
    # Slack and others need a full address, and don't show SVGs.
    host = "https://trymoodlens.vercel.app"
    assert tags["og:image"].startswith(host + "/static/")
    image = client.get(tags["og:image"].removeprefix(host))
    assert image.mimetype == "image/png"
    size = struct.unpack(">II", image.data[16:24])
    assert size == (int(tags["og:image:width"]), int(tags["og:image:height"]))
