import os, psycopg, dotenv
from configparser import RawConfigParser
from pathlib import Path
dotenv.load_dotenv()
cp = RawConfigParser()
cp.read(Path("src/models/alembic.ini"))
url = cp.get("alembic", "sqlalchemy.url")
url = url.replace("postgresql+psycopg://", "postgresql://").replace("postgresql+asyncpg://", "postgresql://")
if "sslmode" not in url:
    url += ("&" if "?" in url else "?") + "sslmode=require"
print("db:", url.split("@")[-1])
print("env owner:", os.environ.get("TELEGRAM_REVIEW_OWNER_ID"))
print("env chat :", os.environ.get("TELEGRAM_CHAT_ID"))
with psycopg.connect(url) as c:
    print("reviews:", c.execute("select status, count(*) from telegram_post_reviews group by 1").fetchall())
    print("runs:", c.execute("select id, owner_id, status from autopilot_runs order by created_at desc limit 3").fetchall())
