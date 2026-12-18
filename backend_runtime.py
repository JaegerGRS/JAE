from __future__ import annotations

import argparse
import json
import sys


def run_native_bridge() -> None:
    from fastapi.testclient import TestClient

    from backend.main import app

    with TestClient(app) as client:
        for line in sys.stdin:
            try:
                request = json.loads(line)
                method = str(request.get("method", "GET")).upper()
                path = str(request["path"])
                payload = request.get("payload")
                response = client.request(method, path, json=payload)
                body = response.json()
                if response.is_success:
                    result = {"ok": True, "data": body}
                else:
                    result = {"ok": False, "error": body.get("detail", f"Request failed: {response.status_code}")}
            except Exception as exc:
                result = {"ok": False, "error": str(exc) or "Native request failed"}
            print(json.dumps(result), flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--native-bridge", action="store_true")
    args = parser.parse_args()
    if not args.native_bridge:
        parser.error("This runtime is only available through the native Tauri bridge.")
    run_native_bridge()
