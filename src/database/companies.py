from configparser import RawConfigParser
from pathlib import Path

from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

#--- Read the database URL from the alembic.ini file
alembic_config = RawConfigParser()
alembic_config.read(
    Path(__file__).resolve().parents[1] / "models" / "alembic.ini"
)
database_url = alembic_config.get("alembic", "sqlalchemy.url", fallback="")
if not database_url:
    raise RuntimeError("DATABASE_URL must be configured.")

if database_url.startswith("postgresql://"):
    database_url = database_url.replace(
        "postgresql://",
        "postgresql+psycopg://",
        1,
    )
#--- Read the database URL from the alembic.ini file


engine = create_async_engine(
    database_url,
    pool_size=2,
    max_overflow=1,
    pool_pre_ping=True,
    pool_recycle=1800,
)
async_session_factory = async_sessionmaker(
    engine,
    class_=AsyncSession,
    expire_on_commit=False,
)
