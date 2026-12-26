"""Database connection and session management."""

from collections.abc import Generator
from typing import Annotated

from fastapi import Depends
from sqlmodel import Session, create_engine

from app.core.config import settings

# SQLite connections cannot cross threads by default; the rate limiter and
# worker intentionally use pooled connections across threads. Postgres needs
# no such flag.
_connect_args = (
    {"check_same_thread": False, "timeout": 0.2} if settings.database_url.startswith("sqlite") else {}
)

engine = create_engine(
    settings.database_url,
    echo=settings.debug,
    pool_pre_ping=True,
    pool_size=settings.db_pool_size,
    max_overflow=settings.db_max_overflow,
    pool_timeout=settings.db_pool_timeout,
    pool_recycle=settings.db_pool_recycle,
    connect_args=_connect_args,
)


def get_session() -> Generator[Session, None, None]:
    """Yield a database session and ensure it is closed afterwards."""
    with Session(engine) as session:
        yield session


SessionDep = Annotated[Session, Depends(get_session)]
