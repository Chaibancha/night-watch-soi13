"""
Lightweight local server for Night Watch: Soi 13 (Thai CCTV Horror Prototype).
Serves static/ at http://127.0.0.1:8091 and exposes PSIC Health Contract v1.0.
"""

from __future__ import annotations

import argparse
import functools
import json
from datetime import datetime, timezone
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any, Dict

PROJECT_ROOT = Path(__file__).resolve().parent
STATIC_DIR = PROJECT_ROOT / "static"
DATA_DIR = PROJECT_ROOT / "data"
HEALTH_FILE = DATA_DIR / "health.json"
DEFAULT_PORT = 8091


def build_health_payload(port: int = DEFAULT_PORT, status: str = "healthy") -> Dict[str, Any]:
    return {
        "schema_version": "1.0",
        "project_id": "11_night_watch_soi13",
        "name": "Night Watch: Soi 13 (Thai CCTV Horror Demo v1.1)",
        "status": status,
        "url": f"http://127.0.0.1:{port}",
        "port": port,
        "cameras": 6,
        "anomalies": 27,
        "modes": ["quick_shift", "standard_shift", "maniac_shift"],
        "languages": ["th", "en"],
        "updated_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
    }


def write_health_file(port: int = DEFAULT_PORT, status: str = "healthy") -> Path:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    payload = build_health_payload(port=port, status=status)
    HEALTH_FILE.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return HEALTH_FILE


class NightWatchHandler(SimpleHTTPRequestHandler):
    extensions_map = {
        **SimpleHTTPRequestHandler.extensions_map,
        ".js": "application/javascript; charset=utf-8",
        ".mjs": "application/javascript; charset=utf-8",
        ".css": "text/css; charset=utf-8",
        ".html": "text/html; charset=utf-8",
        ".json": "application/json; charset=utf-8",
        ".svg": "image/svg+xml",
        ".mp4": "video/mp4",
    }

    def __init__(self, *args: Any, server_port: int = DEFAULT_PORT, **kwargs: Any) -> None:
        self._server_port = server_port
        super().__init__(*args, directory=str(STATIC_DIR), **kwargs)

    def do_GET(self) -> None:  # noqa: N802
        clean_path = self.path.split("?", 1)[0]
        if clean_path == "/api/health":
            body = json.dumps(build_health_payload(port=self._server_port), ensure_ascii=False).encode("utf-8")
            self.send_response(200)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Cache-Control", "no-store")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return
        if clean_path == "/favicon.ico":
            self.send_response(204)
            self.end_headers()
            return
        super().do_GET()

    def end_headers(self) -> None:
        # Ensure live development reloads reflect JS/CSS edits immediately
        self.send_header("Cache-Control", "no-cache")
        super().end_headers()

    def log_message(self, format: str, *args: Any) -> None:  # noqa: A002
        print(f"[NightWatch] {self.address_string()} - {format % args}")


def main() -> int:
    parser = argparse.ArgumentParser(description="Night Watch: Soi 13 local prototype server")
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=DEFAULT_PORT)
    parser.add_argument("--write-health-only", action="store_true")
    args = parser.parse_args()

    write_health_file(port=args.port, status="healthy")
    if args.write_health_only:
        print(f"Wrote {HEALTH_FILE}")
        return 0

    handler = functools.partial(NightWatchHandler, server_port=args.port)
    httpd = ThreadingHTTPServer((args.host, args.port), handler)
    print(f"Night Watch: Soi 13 listening on http://{args.host}:{args.port}")
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        print("\nShutting down...")
    finally:
        httpd.server_close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
