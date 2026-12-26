"""Базовые тесты каркаса FastAPI."""

from fastapi.testclient import TestClient

from app.main import app


client = TestClient(app)


def test_health_endpoint() -> None:
    response = client.get("/api/health")
    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "ok"
    assert data["external_ai_enabled"] is False


def test_reject_non_pdf_upload() -> None:
    response = client.post(
        "/api/intake/upload",
        files={"file": ("notes.txt", b"hello world", "text/plain")},
    )
    assert response.status_code == 400


def test_accept_minimal_pdf() -> None:
    sample_pdf = (
        b"%PDF-1.4\n"
        b"1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n"
        b"2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n"
        b"3 0 obj\n<< /Type /Page /Parent 2 0 R >>\nendobj\n"
        b"%%EOF\n"
    )
    response = client.post(
        "/api/intake/upload",
        files={"file": ("sample.pdf", sample_pdf, "application/pdf")},
    )
    assert response.status_code == 200
    payload = response.json()
    assert payload["accepted"] is True
    assert payload["document"]["pdf_version"] == "1.4"
    assert payload["document"]["estimated_page_count"] == 1
