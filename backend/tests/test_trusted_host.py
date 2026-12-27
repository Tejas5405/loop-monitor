from starlette.applications import Starlette
from starlette.responses import PlainTextResponse
from starlette.routing import Route
from starlette.testclient import TestClient

from app.main import TrustedHostMiddleware


async def homepage(request):
    return PlainTextResponse("ok")


def make_client(allowed_hosts):
    app = Starlette(routes=[Route("/", homepage), Route("/health", homepage), Route("/ready", homepage)])
    app.add_middleware(TrustedHostMiddleware, allowed_hosts=allowed_hosts)
    return TestClient(app)


def test_ready_accepts_alb_private_ip_host():
    client = make_client(["example.com"])
    response = client.get("/ready", headers={"Host": "10.0.0.1"})
    assert response.status_code == 200


def test_health_accepts_alb_host():
    client = make_client(["example.com"])
    response = client.get("/health", headers={"Host": "10.0.0.1"})
    assert response.status_code == 200


def test_configured_host_accepted():
    client = make_client(["example.com"])
    response = client.get("/", headers={"Host": "example.com"})
    assert response.status_code == 200


def test_untrusted_host_rejected():
    client = make_client(["example.com"])
    response = client.get("/", headers={"Host": "evil.example"})
    assert response.status_code == 400


def test_wildcard_host_behavior():
    client = make_client(["*.example.com"])
    response = client.get("/", headers={"Host": "app.example.com"})
    assert response.status_code == 200
