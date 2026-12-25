import io
import uuid

from reportlab.pdfgen import canvas


def post(client, url, key=None, **options):
    headers = {"Idempotency-Key": key or str(uuid.uuid4())}
    return client.post(url, headers=headers, **options)


def pdf(title="Loan Application", pages=1):
    buffer = io.BytesIO()
    page = canvas.Canvas(buffer)
    for _ in range(pages):
        page.drawString(72, 750, title)
        page.showPage()
    page.save()
    return buffer.getvalue()


def upload(client, case_id, name, content, key=None):
    files = {"file": (name, content, "application/pdf")}
    return post(client, f"/cases/{case_id}/documents", key, files=files)
