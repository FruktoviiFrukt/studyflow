"""Internal Vercel endpoint for the existing pdfplumber importers."""
import hashlib
import hmac
import io
import json
import os
from pathlib import Path
import sys
import time
from http.server import BaseHTTPRequestHandler

import psycopg

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts" / "schedule-import"))
import parse_pdf
import parse_assessment_pdf


class handler(BaseHTTPRequestHandler):
    def do_POST(self):
        length = int(self.headers.get("Content-Length", "0"))
        secret = os.environ.get("AUTH_SECRET")
        if not secret or not 0 < length <= 1024:
            return self.send_error(403)
        body = self.rfile.read(length)
        signature = hmac.new(secret.encode(), b"schedule:" + body, hashlib.sha256).hexdigest()
        if not hmac.compare_digest(signature, self.headers.get("X-Schedule-Signature", "")):
            return self.send_error(403)
        request = json.loads(body)
        if abs(time.time() * 1000 - request["time"]) > 120000:
            return self.send_error(403)
        with psycopg.connect(os.environ["DATABASE_URL"], connect_timeout=10) as connection:
            rows = connection.execute(
                'SELECT data FROM "FilePart" WHERE key=%s AND owner=%s AND expires > NOW() ORDER BY part',
                (request["key"], request["owner"]),
            ).fetchall()
        pdf = b"".join(row[0] for row in rows)
        if not pdf.startswith(b"%PDF-") or len(pdf) > 20 * 1024 * 1024:
            return self.send_error(400)
        parser = parse_assessment_pdf if request["kind"] == "ASSESSMENT" else parse_pdf
        result = json.dumps(parser.extract(io.BytesIO(pdf)), ensure_ascii=False).encode()
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(result)
