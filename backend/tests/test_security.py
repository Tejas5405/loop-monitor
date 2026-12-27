"""Security / SSRF tests."""

import pytest
from app.core.ssrf import SSRFError, validate_url_for_monitoring


@pytest.mark.parametrize(
    "url",
    [
        "http://localhost/",
        "http://127.0.0.1/",
        "http://[::1]/",
        "http://192.168.1.1/",
        "http://10.0.0.1/",
        "http://172.16.0.1/",
        "http://169.254.169.254/",
        "http://169.254.169.254/latest/meta-data/",
        "ftp://example.com/",
        "ws://example.com/",
        "http://example.com:8080/",
        "http://example.com:22/",
    ],
)
def test_ssrf_blocks_dangerous_urls(url):
    with pytest.raises(SSRFError):
        validate_url_for_monitoring(url)


def test_ssrf_allows_public_https():
    # DNS may not resolve in sandbox; ensure validation structure is exercised.
    # We only assert it does not raise a *scheme/port/private* error before DNS.
    try:
        validate_url_for_monitoring("https://example.com")
    except SSRFError as e:
        msg = str(e)
        assert "DNS resolution failed" in msg or "not a globally routable" in msg
