import time
from collections import defaultdict, deque
from functools import wraps
from threading import Lock

from flask import current_app, request

from app.utils.responses import error_response


class SlidingWindowRateLimiter:
    """Thread-safe in-memory sliding window rate limiter for auth endpoints."""

    def __init__(self):
        self._hits = defaultdict(deque)
        self._lock = Lock()

    def is_allowed(self, key: str, max_attempts: int, window_seconds: int) -> tuple[bool, int]:
        now = time.monotonic()
        cutoff = now - window_seconds
        with self._lock:
            dq = self._hits[key]
            while dq and dq[0] < cutoff:
                dq.popleft()
            if len(dq) >= max_attempts:
                retry_after = max(1, int(dq[0] + window_seconds - now) + 1)
                return False, retry_after
            dq.append(now)
            return True, 0

    def reset(self):
        with self._lock:
            self._hits.clear()


rate_limiter = SlidingWindowRateLimiter()


def limit_auth_requests(bucket_name: str):
    """Apply rate limiting per client IP + bucket on sensitive authentication routes."""

    def decorator(fn):
        @wraps(fn)
        def wrapper(*args, **kwargs):
            max_attempts = current_app.config.get("AUTH_RATE_LIMIT_MAX_ATTEMPTS", 20)
            window_seconds = current_app.config.get("AUTH_RATE_LIMIT_WINDOW_SECONDS", 60)
            forwarded = request.headers.get("X-Forwarded-For", "").split(",")[0].strip()
            client_ip = forwarded or request.remote_addr or "unknown"
            key = f"{bucket_name}:{client_ip}"
            allowed, retry_after = rate_limiter.is_allowed(key, max_attempts, window_seconds)
            if not allowed:
                resp, status = error_response(
                    "Too many requests. Please wait before trying again.",
                    status_code=429,
                    code="RATE_LIMIT_EXCEEDED",
                    details={"retry_after_seconds": retry_after},
                )
                resp.headers["Retry-After"] = str(retry_after)
                return resp, status
            return fn(*args, **kwargs)

        return wrapper

    return decorator
