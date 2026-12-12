"""Server-side session backend with authoritative expiry validation."""

from django.contrib.sessions.backends.cached_db import SessionStore as CachedDBSessionStore
from django.utils import timezone


class SessionStore(CachedDBSessionStore):
    """Do not let a cached session outlive its database expiry timestamp."""

    def load(self):
        try:
            cached = self._cache.get(self.cache_key)
        except Exception:
            # Match Django's cached_db failover: a cache outage may fall back to
            # the authoritative session table, but must never authenticate from
            # an unverified stale cache value.
            session = self._get_session_from_db()
            return self.decode(session.session_data) if session else {}
        if cached is not None:
            valid = self.model.objects.filter(
                session_key=self.session_key,
                expire_date__gt=timezone.now(),
            ).exists()
            if not valid:
                self._cache.delete(self.cache_key)
                self._session_key = None
                return {}
        return super().load()
