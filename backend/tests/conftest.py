"""
Pytest configuration and test harness fixtures.
Provides:
  - Function-scoped transactional isolation using savepoint rollback on NullPool
  - Redis fixture (DB 15 flush / fakeredis fallback)
  - Async HTTP client via ASGITransport
  - External service mocking (email, Turnstile, PDF generator)
  - Predefined user roles and session auth headers
  - Backward-compatible unit test fixtures
"""
import asyncio
import os
from datetime import datetime, timezone
from typing import AsyncGenerator, Dict, Any, Optional
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
import pytest_asyncio
import httpx
from httpx import ASGITransport
from sqlalchemy.ext.asyncio import create_async_engine, AsyncSession, AsyncConnection
from sqlalchemy.pool import NullPool
from sqlalchemy import text

from app.core.config import settings
from app.core.database import get_db
from app.main import app
from tests.factories import make_user, login_as


# ── Database Fixtures ─────────────────────────────────────────────────────────

def _get_test_database_url() -> str:
    import socket
    url = os.getenv("TEST_DATABASE_URL") or os.getenv("DATABASE_URL") or settings.DATABASE_URL
    if "localhost:5434" in url:
        try:
            with socket.create_connection(("127.0.0.1", 5434), timeout=0.2):
                pass
        except OSError:
            url = "postgresql+asyncpg://postgres:postgres@localhost:5432/riseup_db"
    if url.startswith("postgres://"):
        url = url.replace("postgres://", "postgresql+asyncpg://", 1)
    elif url.startswith("postgresql://") and "+asyncpg" not in url:
        url = url.replace("postgresql://", "postgresql+asyncpg://", 1)
    return url


@pytest.fixture(scope="session", autouse=True)
def setup_sequences():
    async def _init():
        url = _get_test_database_url()
        if "localhost:5432/riseup_db" in url:
            import asyncpg
            c = await asyncpg.connect(host="localhost", port=5432, user="postgres", password="postgres", database="postgres")
            exists = await c.fetchval("SELECT 1 FROM pg_database WHERE datname = 'riseup_db'")
            if not exists:
                await c.execute("CREATE DATABASE riseup_db")
            await c.close()

        from app.models import Base
        from app.core.rbac_seed import seed_system_rbac

        engine = create_async_engine(url, poolclass=NullPool)
        async with engine.begin() as conn:
            await conn.run_sync(Base.metadata.create_all)
        async with engine.connect() as conn:
            for seq in ["estimate_number_seq", "job_number_seq", "contract_number_seq", "invoice_number_seq", "inspection_number_seq", "warranty_number_seq"]:
                await conn.execute(text(f"CREATE SEQUENCE IF NOT EXISTS {seq}"))
            for ddl in [
                "CREATE TABLE IF NOT EXISTS document_sequences (kind VARCHAR(32) PRIMARY KEY, year INTEGER NOT NULL, last_value INTEGER NOT NULL DEFAULT 0)",
                "CREATE TABLE IF NOT EXISTS invitations (id SERIAL PRIMARY KEY, email VARCHAR(255) NOT NULL, invited_role_ids INTEGER[] DEFAULT '{}', token VARCHAR(128) UNIQUE NOT NULL, status VARCHAR(32) DEFAULT 'pending', expires_at TIMESTAMPTZ, accepted_at TIMESTAMPTZ, created_by_user_id INTEGER, created_at TIMESTAMPTZ DEFAULT NOW())",
                "CREATE TABLE IF NOT EXISTS company_signature_versions (id BIGSERIAL PRIMARY KEY, version INTEGER NOT NULL, action TEXT NOT NULL, signer_name TEXT, signer_title TEXT, signature_type TEXT, signature_data TEXT, reason TEXT, changed_fields TEXT[] DEFAULT '{}', changed_by_user_id BIGINT, changed_by_name TEXT, changed_by_email TEXT, ip_address TEXT, created_at TIMESTAMPTZ DEFAULT NOW())",
                "ALTER TABLE company_signature_versions ADD COLUMN IF NOT EXISTS ip_address TEXT",
                "ALTER TABLE roles ADD COLUMN IF NOT EXISTS signature_access VARCHAR(16) NOT NULL DEFAULT 'none'",
                "CREATE SEQUENCE IF NOT EXISTS admin_sessions_id_seq",
                "ALTER TABLE admin_sessions ADD COLUMN IF NOT EXISTS id BIGINT DEFAULT nextval('admin_sessions_id_seq')",
                "ALTER TABLE admin_sessions ALTER COLUMN id SET DEFAULT nextval('admin_sessions_id_seq')",
                "UPDATE admin_sessions SET id = nextval('admin_sessions_id_seq') WHERE id IS NULL",
                "ALTER TABLE admin_sessions ADD COLUMN IF NOT EXISTS ip_address TEXT",
                "ALTER TABLE admin_sessions ADD COLUMN IF NOT EXISTS user_agent TEXT",
                "ALTER TABLE admin_sessions ADD COLUMN IF NOT EXISTS last_seen_at TIMESTAMPTZ DEFAULT NOW()",
                "ALTER TABLE audit_logs ADD COLUMN IF NOT EXISTS actor_type VARCHAR(32) DEFAULT 'user'",
                "ALTER TABLE audit_logs ADD COLUMN IF NOT EXISTS actor_id VARCHAR(64)",
                "ALTER TABLE activities ADD COLUMN IF NOT EXISTS actor_type VARCHAR(32) DEFAULT 'user'",
                "ALTER TABLE activities ADD COLUMN IF NOT EXISTS actor_id VARCHAR(64)",
            ]:
                await conn.execute(text(ddl))
            import importlib.util
            spec04 = importlib.util.spec_from_file_location(
                "m0004", os.path.join(os.path.dirname(__file__), "..", "alembic", "versions", "0004_staff_activity_log.py")
            )
            m0004 = importlib.util.module_from_spec(spec04)
            spec04.loader.exec_module(m0004)
            await conn.execute(text(m0004.CREATE_TABLE))
            for idx_sql in m0004.INDEXES:
                await conn.execute(text(idx_sql))
            for fn_sql in (m0004.SCRUB_FN, m0004.OMIT_FN, m0004.CATEGORIES_FN, m0004.CAPTURE_FN, m0004.MIRROR_FN, m0004.BLOCK_FN):
                await conn.execute(text(fn_sql))
            for tbl in ("staff_activity_log", "audit_logs", "company_signature_versions"):
                await conn.execute(text(f"DROP TRIGGER IF EXISTS trg_{tbl}_immutable_row ON {tbl}"))
                await conn.execute(text(f"CREATE TRIGGER trg_{tbl}_immutable_row BEFORE UPDATE OR DELETE ON {tbl} FOR EACH ROW EXECUTE FUNCTION activity_block_mutation()"))
                await conn.execute(text(f"DROP TRIGGER IF EXISTS trg_{tbl}_immutable_truncate ON {tbl}"))
                await conn.execute(text(f"CREATE TRIGGER trg_{tbl}_immutable_truncate BEFORE TRUNCATE ON {tbl} FOR EACH STATEMENT EXECUTE FUNCTION activity_block_mutation()"))
            await conn.execute(text("DROP TRIGGER IF EXISTS trg_audit_logs_mirror ON audit_logs"))
            await conn.execute(text("CREATE TRIGGER trg_audit_logs_mirror AFTER INSERT ON audit_logs FOR EACH ROW EXECUTE FUNCTION activity_mirror_security()"))
            for tbl, labels, client_col, omit in m0004.AUDITED_TABLES:
                await conn.execute(text(f"DROP TRIGGER IF EXISTS trg_activity_{tbl} ON {tbl}"))
                await conn.execute(text(f"CREATE TRIGGER trg_activity_{tbl} AFTER INSERT OR UPDATE OR DELETE ON {tbl} FOR EACH ROW EXECUTE FUNCTION activity_capture('{labels}', '{client_col}', '{omit}')"))
            await conn.execute(text("INSERT INTO audit_logs (action, resource_type) SELECT 'seed', 'system' WHERE NOT EXISTS (SELECT 1 FROM audit_logs)"))
            await conn.commit()
        async with AsyncSession(engine, expire_on_commit=False) as sess:
            await seed_system_rbac(sess)
            await sess.execute(text("""
                INSERT INTO roles (id, name, description, is_protected, signature_access, created_at, updated_at)
                VALUES (4, 'Sales Rep', 'Field sales representative', false, 'none', NOW(), NOW())
                ON CONFLICT (name) DO NOTHING
            """))
            await sess.execute(text("""
                INSERT INTO users (id, name, email, password_hash, salt, role, status, created_at, updated_at)
                VALUES (1, 'System Owner', 'owner_seed@riseuproofing.com', 'seeded_hash', 'seeded_salt', 'owner', 'active', NOW(), NOW())
                ON CONFLICT (id) DO NOTHING
            """))
            await sess.execute(text("SELECT setval('users_id_seq', GREATEST((SELECT COALESCE(MAX(id), 1) FROM users), 1))"))
            await sess.execute(text("SELECT setval('roles_id_seq', GREATEST((SELECT COALESCE(MAX(id), 1) FROM roles), 4))"))
            await sess.commit()
        await engine.dispose()
    asyncio.run(_init())


@pytest_asyncio.fixture
async def db() -> AsyncGenerator[AsyncSession, None]:
    """
    Function-scoped session with outer transaction and savepoint rollback using NullPool.
    Guarantees no connections leak across event loops on Windows or CI,
    and tests never leave persistent data behind.
    Overrides FastAPI's get_db dependency.
    """
    engine = create_async_engine(
        _get_test_database_url(),
        poolclass=NullPool,
    )
    conn: AsyncConnection = await engine.connect()
    trans = await conn.begin()

    session = AsyncSession(
        bind=conn,
        join_transaction_mode="create_savepoint",
        expire_on_commit=False,
    )

    db_mutex = asyncio.Lock()

    async def _override_get_db():
        async with db_mutex:
            req_session = AsyncSession(
                bind=conn,
                join_transaction_mode="create_savepoint",
                expire_on_commit=False,
            )
            try:
                yield req_session
                if req_session.is_active:
                    await req_session.commit()
            except Exception:
                try:
                    await req_session.rollback()
                except Exception:
                    pass
                raise
            finally:
                try:
                    await req_session.rollback()
                except Exception:
                    pass
                await req_session.close()

    app.dependency_overrides[get_db] = _override_get_db

    try:
        yield session
    finally:
        app.dependency_overrides.pop(get_db, None)
        try:
            await session.rollback()
        except Exception:
            pass
        await session.close()
        if trans.is_active:
            await trans.rollback()
        await conn.close()
        await engine.dispose()


# ── Redis Fixture ─────────────────────────────────────────────────────────────

@pytest_asyncio.fixture
async def redis_client():
    """
    Provides isolated Redis client (DB index 15) or fakeredis fallback.
    Flushes DB 15 upon teardown.
    """
    import redis.asyncio as aioredis
    try:
        r = aioredis.from_url("redis://localhost:6379/15")
        await r.ping()
        await r.flushdb()
        yield r
        await r.flushdb()
        await r.aclose()
    except Exception:
        import fakeredis.aioredis as fake
        f = fake.FakeRedis()
        yield f
        await f.flushdb()


# ── HTTP Client Fixture ───────────────────────────────────────────────────────

@pytest_asyncio.fixture
async def client(db) -> AsyncGenerator[httpx.AsyncClient, None]:
    """
    Async HTTP client bound to the FastAPI app via ASGITransport.
    Exercises full middleware and routing stack.
    """
    transport = ASGITransport(app=app)
    with patch("app.main._check_database", new=AsyncMock(return_value=True)), patch(
        "app.main._check_redis", new=AsyncMock(return_value=True)
    ):
        async with httpx.AsyncClient(transport=transport, base_url="http://test") as c:
            yield c


# ── External Service Stubs ───────────────────────────────────────────────────

@pytest.fixture(autouse=True)
def stub_external_services():
    """
    Autouse fixture that stubs out third-party network services:
    Resend/email, Turnstile, and Playwright PDF generation.
    """
    with patch("app.services.email_service.send_contract_email", new=AsyncMock(return_value={"success": True, "id": "mock_email"})), \
         patch("app.api.admin.contracts.send_contract_email", new=AsyncMock(return_value={"success": True, "id": "mock_email"})), \
         patch("app.services.email_service.send_estimate_proposal_email", new=AsyncMock(return_value={"success": True, "id": "mock_email"})), \
         patch("app.services.pdf_generator.generate_estimate_proposal_pdf", new=AsyncMock(return_value=b"%PDF-1.4 Mock PDF Document")), \
         patch("app.services.pdf_generator._sync_generate_pdf_worker", return_value=b"%PDF-1.4 Mock PDF Document"), \
         patch("app.services.contract_pdf_generator._sync_generate_contract_pdf_worker", return_value=b"%PDF-1.4 Mock Contract PDF"), \
         patch("app.services.turnstile.verify_turnstile_token", new=AsyncMock(return_value=True)):
        yield


# ── Roles and Auth Fixtures ──────────────────────────────────────────────────

@pytest_asyncio.fixture
async def user_owner(db: AsyncSession):
    return await make_user(db, role="owner", name="Test Owner", email="owner@test.local")


@pytest_asyncio.fixture
async def user_admin(db: AsyncSession):
    return await make_user(db, role="admin", name="Test Admin", email="admin@test.local")


@pytest_asyncio.fixture
async def user_sales_rep(db: AsyncSession):
    return await make_user(db, role="sales_rep", name="Test Sales Rep", email="salesrep@test.local")


@pytest_asyncio.fixture
async def user_estimator(db: AsyncSession):
    return await make_user(db, role="estimator", name="Test Estimator", email="estimator@test.local")


@pytest_asyncio.fixture
async def user_viewer(db: AsyncSession):
    return await make_user(db, role="viewer", name="Test Viewer", email="viewer@test.local")


@pytest_asyncio.fixture
async def user_no_permissions(db: AsyncSession):
    return await make_user(db, role="guest", name="Test Guest", email="guest@test.local", permissions=[])


@pytest_asyncio.fixture
async def auth_owner(user_owner, db: AsyncSession) -> Dict[str, str]:
    return await login_as(user_owner, db)


@pytest_asyncio.fixture
async def auth_admin(user_admin, db: AsyncSession) -> Dict[str, str]:
    return await login_as(user_admin, db)


@pytest_asyncio.fixture
async def auth_sales_rep(user_sales_rep, db: AsyncSession) -> Dict[str, str]:
    return await login_as(user_sales_rep, db)


@pytest_asyncio.fixture
async def auth_estimator(user_estimator, db: AsyncSession) -> Dict[str, str]:
    return await login_as(user_estimator, db)


@pytest_asyncio.fixture
async def auth_viewer(user_viewer, db: AsyncSession) -> Dict[str, str]:
    return await login_as(user_viewer, db)


# ── Backward-Compatible Fixtures for Existing Unit Tests ──────────────────────

@pytest.fixture
def mock_db():
    """Async SQLAlchemy session mock that mimics the real session interface."""
    m = AsyncMock()
    m.execute = AsyncMock()
    m.commit = AsyncMock()
    m.rollback = AsyncMock()
    m.close = AsyncMock()
    m.is_active = True
    return m


@pytest.fixture
def mock_user_owner():
    """Default active owner user with wildcard permissions."""
    try:
        from app.core.permissions import AuthUser
        return AuthUser(
            id=1,
            name="Test Owner",
            email="owner@test.local",
            role="owner",
            status="active",
            permissions={"*": "all"},
            is_protected_owner=True,
        )
    except Exception:
        return MagicMock(id=1, name="Test Owner", role="owner", status="active")


@pytest.fixture
def mock_user_sales_rep():
    """Active sales rep with limited permissions."""
    try:
        from app.core.permissions import AuthUser
        return AuthUser(
            id=2,
            name="Test Sales Rep",
            email="salesrep@test.local",
            role="sales_rep",
            status="active",
            permissions={"leads.view": "own", "leads.create": "all"},
            is_protected_owner=False,
        )
    except Exception:
        return MagicMock(id=2, name="Test Sales Rep", role="sales_rep", status="active")


@pytest.fixture
def mock_redis_unavailable():
    """Mock Redis as unavailable — forces in-memory fallback."""
    with patch("app.core.redis.is_redis_available", new=AsyncMock(return_value=False)):
        yield


@pytest.fixture
def mock_redis_available():
    """Mock Redis as available."""
    with patch("app.core.redis.is_redis_available", new=AsyncMock(return_value=True)):
        yield


@pytest.fixture
def sample_lead_data():
    """A realistic lead payload for testing lead-related code."""
    return {
        "name": "John Homeowner",
        "email": "john@example.com",
        "phone": "760-555-1234",
        "address": "123 Roof Street",
        "city": "Escondido",
        "zip": "92025",
        "serviceType": "residential tile",
        "roofSqf": 2500,
        "source": "website",
        "leadSource": "Google Ads",
    }


@pytest.fixture
def sample_estimate_data():
    """A realistic estimate payload."""
    return {
        "client": {"leadId": 42, "name": "John Homeowner"},
        "photo1": "https://example.com/photo.jpg",
        "proposalDate": datetime.now(timezone.utc).strftime("%Y-%m-%d"),
        "plans": [
            {
                "name": "Plan A — Tile Relay",
                "subtitle": "Reuse Existing Tiles",
                "price": 26870,
                "scopeItems": [
                    "Remove and stage existing tiles",
                    "Remove old underlayment",
                    "Install new underlayment",
                    "Install new flashings",
                    "Reinstall tiles",
                ],
                "warrantyChips": ["10 YEAR WORKMANSHIP"],
            }
        ],
        "pricing": {"lockInDays": 20},
    }
