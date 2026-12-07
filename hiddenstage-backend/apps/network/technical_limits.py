"""Atomic technical limits for secure messaging and realtime streams."""

from __future__ import annotations

import os
import threading
import time
from collections import defaultdict, deque

from rest_framework.exceptions import APIException, Throttled


LIMITS = {
    "message": (30, 60),
    "conversation": (10, 60),
    "report": (5, 60 * 60),
}


class TechnicalLimitUnavailable(APIException):
    status_code = 503
    default_detail = "Distributed technical limits are temporarily unavailable."
    default_code = "technical_limits_unavailable"


class TechnicalLimiter:
    _local_lock = threading.Lock()
    _local_windows: dict[str, deque[float]] = defaultdict(deque)
    _stream_lock = threading.Lock()
    _local_streams: dict[str, int] = defaultdict(int)

    def __init__(self) -> None:
        self._redis = None
        url = os.environ.get("HIDDENSTAGE_REDIS_URL", "").strip()
        if url:
            try:
                import redis
                self._redis = redis.Redis.from_url(url, socket_connect_timeout=0.5, socket_timeout=1.0, decode_responses=True)
                self._redis.ping()
            except Exception:
                self._redis = None

    @property
    def distributed(self) -> bool:
        return self._redis is not None

    def _allow_local(self) -> bool:
        return os.environ.get("HIDDENSTAGE_LOCAL_RUNTIME") == "1"

    def check(self, kind: str, account_id: str, *, idempotent: bool = False) -> None:
        limit, window = LIMITS[kind]
        key = f"hiddenstage:limit:{kind}:{account_id}"
        now = time.monotonic()
        if self._redis:
            script = """
            local key = KEYS[1]
            local now = tonumber(ARGV[1])
            local window = tonumber(ARGV[2])
            local limit = tonumber(ARGV[3])
            redis.call('ZREMRANGEBYSCORE', key, 0, now - window)
            local count = redis.call('ZCARD', key)
            if count >= limit then return {0, redis.call('ZRANGE', key, 0, 0, 'WITHSCORES')[2]} end
            redis.call('ZADD', key, now, ARGV[4])
            redis.call('EXPIRE', key, window + 1)
            return {1, count + 1}
            """
            try:
                result = self._redis.eval(script, 1, key, int(time.time()), window, limit, f"{time.time_ns()}")
                if int(result[0]) == 0:
                    raise Throttled(detail=f"Too many {kind} operations.", wait=window)
                return
            except Throttled:
                raise
            except Exception as exc:
                if not self._allow_local():
                    raise TechnicalLimitUnavailable("Distributed technical limits are unavailable") from exc
        elif not self._allow_local():
            raise TechnicalLimitUnavailable("Distributed technical limits are not configured")

        with self._local_lock:
            values = self._local_windows[key]
            cutoff = now - window
            while values and values[0] <= cutoff:
                values.popleft()
            if len(values) >= limit:
                raise Throttled(detail=f"Too many {kind} operations.", wait=max(1, int(window - (now - values[0]))))
            values.append(now)

    def acquire_stream(self, account_id: str) -> str:
        key = f"hiddenstage:streams:{account_id}"
        token = f"{time.time_ns()}"
        if self._redis:
            try:
                count = int(self._redis.incr(key))
                self._redis.expire(key, 90)
                if count > 3:
                    self._redis.decr(key)
                    raise Throttled(detail="The maximum number of realtime streams is already open.", wait=30)
                return token
            except Throttled:
                raise
            except Exception as exc:
                if not self._allow_local():
                    raise TechnicalLimitUnavailable("Distributed stream limits are unavailable") from exc
        elif not self._allow_local():
            raise TechnicalLimitUnavailable("Distributed stream limits are not configured")
        with self._stream_lock:
            if self._local_streams[account_id] >= 3:
                raise Throttled(detail="The maximum number of realtime streams is already open.", wait=30)
            self._local_streams[account_id] += 1
        return token

    def release_stream(self, account_id: str) -> None:
        key = f"hiddenstage:streams:{account_id}"
        if self._redis:
            try:
                self._redis.decr(key)
                return
            except Exception:
                pass
        with self._stream_lock:
            self._local_streams[account_id] = max(0, self._local_streams[account_id] - 1)


technical_limiter = TechnicalLimiter()
