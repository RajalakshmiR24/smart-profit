"""Initial Smart Profit database schema

Revision ID: 0001_initial_schema
Revises:
Create Date: 2026-12-28
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "0001_initial_schema"
down_revision: Union[str, None] = None
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "users",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("email", sa.String(length=255), nullable=False),
        sa.Column("full_name", sa.String(length=120), nullable=False),
        sa.Column("hashed_password", sa.String(length=255), nullable=False),
        sa.Column("role", sa.String(length=32), nullable=False, server_default="trader"),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column("last_login_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_users_id", "users", ["id"])
    op.create_index("ix_users_email", "users", ["email"], unique=True)

    op.create_table(
        "user_preferences",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("default_instrument", sa.String(length=32), nullable=False, server_default="NIFTY"),
        sa.Column("default_interval", sa.String(length=16), nullable=False, server_default="5m"),
        sa.Column("auto_refresh_seconds", sa.Integer(), nullable=False, server_default="30"),
        sa.Column("theme", sa.String(length=24), nullable=False, server_default="dark"),
        sa.Column("oi_alert_threshold_pct", sa.Float(), nullable=False, server_default="15.0"),
        sa.Column("compact_tables", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.UniqueConstraint("user_id", name="uq_user_preferences_user_id"),
    )
    op.create_index("ix_user_preferences_user_id", "user_preferences", ["user_id"])

    op.create_table(
        "watchlists",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("name", sa.String(length=80), nullable=False),
        sa.Column("description", sa.String(length=255), nullable=True),
        sa.Column("symbols", sa.JSON(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.UniqueConstraint("user_id", "name", name="uq_watchlists_user_name"),
    )
    op.create_index("ix_watchlists_user_id", "watchlists", ["user_id"])

    op.create_table(
        "audit_logs",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        sa.Column("action", sa.String(length=80), nullable=False),
        sa.Column("resource", sa.String(length=120), nullable=True),
        sa.Column("ip_address", sa.String(length=64), nullable=True),
        sa.Column("details", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_audit_logs_user_created", "audit_logs", ["user_id", "created_at"])
    op.create_index("ix_audit_logs_action", "audit_logs", ["action"])

    op.create_table(
        "exchanges",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("code", sa.String(length=16), nullable=False),
        sa.Column("name", sa.String(length=100), nullable=False),
        sa.Column("country", sa.String(length=64), nullable=False, server_default="India"),
        sa.Column("timezone", sa.String(length=64), nullable=False, server_default="Asia/Kolkata"),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_exchanges_code", "exchanges", ["code"], unique=True)

    op.create_table(
        "instruments",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("exchange_id", sa.Integer(), sa.ForeignKey("exchanges.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("symbol", sa.String(length=32), nullable=False),
        sa.Column("name", sa.String(length=120), nullable=False),
        sa.Column("instrument_type", sa.String(length=24), nullable=False),
        sa.Column("sector", sa.String(length=64), nullable=True),
        sa.Column("lot_size", sa.Integer(), nullable=False),
        sa.Column("strike_step", sa.Float(), nullable=False, server_default="50.0"),
        sa.Column("is_fno_enabled", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.UniqueConstraint("exchange_id", "symbol", name="uq_instrument_exchange_symbol"),
        sa.CheckConstraint("lot_size > 0", name="ck_instrument_lot_size_positive"),
    )
    op.create_index("ix_instruments_exchange_id", "instruments", ["exchange_id"])
    op.create_index("ix_instruments_symbol", "instruments", ["symbol"])

    op.create_table(
        "expiries",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("instrument_id", sa.Integer(), sa.ForeignKey("instruments.id", ondelete="CASCADE"), nullable=False),
        sa.Column("expiry_date", sa.Date(), nullable=False),
        sa.Column("expiry_type", sa.String(length=16), nullable=False, server_default="weekly"),
        sa.Column("is_current", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.UniqueConstraint("instrument_id", "expiry_date", name="uq_expiry_instrument_date"),
    )
    op.create_index("ix_expiries_instrument_active", "expiries", ["instrument_id", "is_active"])

    op.create_table(
        "market_snapshots",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("instrument_id", sa.Integer(), sa.ForeignKey("instruments.id", ondelete="CASCADE"), nullable=False),
        sa.Column("spot_price", sa.Float(), nullable=False),
        sa.Column("prev_close", sa.Float(), nullable=False),
        sa.Column("open_price", sa.Float(), nullable=False),
        sa.Column("high_price", sa.Float(), nullable=False),
        sa.Column("low_price", sa.Float(), nullable=False),
        sa.Column("change", sa.Float(), nullable=False),
        sa.Column("change_pct", sa.Float(), nullable=False),
        sa.Column("volume", sa.BigInteger(), nullable=False, server_default="0"),
        sa.Column("vix", sa.Float(), nullable=True),
        sa.Column("is_mock", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column("data_source", sa.String(length=64), nullable=False, server_default="SAMPLE_DATASET"),
        sa.Column("timestamp", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_market_snapshots_inst_ts", "market_snapshots", ["instrument_id", "timestamp"])

    op.create_table(
        "futures_oi",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("instrument_id", sa.Integer(), sa.ForeignKey("instruments.id", ondelete="CASCADE"), nullable=False),
        sa.Column("expiry_id", sa.Integer(), sa.ForeignKey("expiries.id", ondelete="CASCADE"), nullable=False),
        sa.Column("ltp", sa.Float(), nullable=False),
        sa.Column("prev_close", sa.Float(), nullable=False),
        sa.Column("price_change", sa.Float(), nullable=False),
        sa.Column("price_change_pct", sa.Float(), nullable=False),
        sa.Column("oi", sa.BigInteger(), nullable=False),
        sa.Column("prev_oi", sa.BigInteger(), nullable=False),
        sa.Column("oi_change", sa.BigInteger(), nullable=False),
        sa.Column("oi_change_pct", sa.Float(), nullable=False),
        sa.Column("volume", sa.BigInteger(), nullable=False),
        sa.Column("basis", sa.Float(), nullable=False, server_default="0.0"),
        sa.Column("buildup_type", sa.String(length=32), nullable=False),
        sa.Column("is_mock", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column("timestamp", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_futures_oi_inst_exp_ts", "futures_oi", ["instrument_id", "expiry_id", "timestamp"])

    op.create_table(
        "option_chain",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("instrument_id", sa.Integer(), sa.ForeignKey("instruments.id", ondelete="CASCADE"), nullable=False),
        sa.Column("expiry_id", sa.Integer(), sa.ForeignKey("expiries.id", ondelete="CASCADE"), nullable=False),
        sa.Column("strike_price", sa.Float(), nullable=False),
        sa.Column("ce_ltp", sa.Float(), nullable=False, server_default="0"),
        sa.Column("ce_change", sa.Float(), nullable=False, server_default="0"),
        sa.Column("ce_volume", sa.BigInteger(), nullable=False, server_default="0"),
        sa.Column("ce_oi", sa.BigInteger(), nullable=False, server_default="0"),
        sa.Column("ce_oi_change", sa.BigInteger(), nullable=False, server_default="0"),
        sa.Column("ce_iv", sa.Float(), nullable=False, server_default="0"),
        sa.Column("ce_bid", sa.Float(), nullable=False, server_default="0"),
        sa.Column("ce_ask", sa.Float(), nullable=False, server_default="0"),
        sa.Column("pe_ltp", sa.Float(), nullable=False, server_default="0"),
        sa.Column("pe_change", sa.Float(), nullable=False, server_default="0"),
        sa.Column("pe_volume", sa.BigInteger(), nullable=False, server_default="0"),
        sa.Column("pe_oi", sa.BigInteger(), nullable=False, server_default="0"),
        sa.Column("pe_oi_change", sa.BigInteger(), nullable=False, server_default="0"),
        sa.Column("pe_iv", sa.Float(), nullable=False, server_default="0"),
        sa.Column("pe_bid", sa.Float(), nullable=False, server_default="0"),
        sa.Column("pe_ask", sa.Float(), nullable=False, server_default="0"),
        sa.Column("is_mock", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column("timestamp", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_option_chain_inst_exp_strike", "option_chain", ["instrument_id", "expiry_id", "strike_price"])
    op.create_index("ix_option_chain_ts", "option_chain", ["timestamp"])

    op.create_table(
        "oi_movements",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("instrument_id", sa.Integer(), sa.ForeignKey("instruments.id", ondelete="CASCADE"), nullable=False),
        sa.Column("expiry_id", sa.Integer(), sa.ForeignKey("expiries.id", ondelete="CASCADE"), nullable=False),
        sa.Column("strike_price", sa.Float(), nullable=False),
        sa.Column("option_type", sa.String(length=4), nullable=False),
        sa.Column("oi", sa.BigInteger(), nullable=False),
        sa.Column("oi_change", sa.BigInteger(), nullable=False),
        sa.Column("oi_change_pct", sa.Float(), nullable=False),
        sa.Column("volume", sa.BigInteger(), nullable=False),
        sa.Column("ltp", sa.Float(), nullable=False),
        sa.Column("significance", sa.String(length=24), nullable=False, server_default="HIGH"),
        sa.Column("interpretation", sa.String(length=64), nullable=False),
        sa.Column("is_mock", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column("timestamp", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_oi_movements_inst_ts", "oi_movements", ["instrument_id", "timestamp"])
    op.create_index("ix_oi_movements_type", "oi_movements", ["option_type"])

    op.create_table(
        "historical_market_data",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("instrument_id", sa.Integer(), sa.ForeignKey("instruments.id", ondelete="CASCADE"), nullable=False),
        sa.Column("interval", sa.String(length=16), nullable=False),
        sa.Column("open_price", sa.Float(), nullable=False),
        sa.Column("high_price", sa.Float(), nullable=False),
        sa.Column("low_price", sa.Float(), nullable=False),
        sa.Column("close_price", sa.Float(), nullable=False),
        sa.Column("volume", sa.BigInteger(), nullable=False, server_default="0"),
        sa.Column("call_oi", sa.BigInteger(), nullable=False, server_default="0"),
        sa.Column("put_oi", sa.BigInteger(), nullable=False, server_default="0"),
        sa.Column("pcr", sa.Float(), nullable=False, server_default="1.0"),
        sa.Column("is_mock", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column("timestamp", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_hist_market_inst_interval_ts", "historical_market_data", ["instrument_id", "interval", "timestamp"])


def downgrade() -> None:
    op.drop_table("historical_market_data")
    op.drop_table("oi_movements")
    op.drop_table("option_chain")
    op.drop_table("futures_oi")
    op.drop_table("market_snapshots")
    op.drop_table("expiries")
    op.drop_table("instruments")
    op.drop_table("exchanges")
    op.drop_table("audit_logs")
    op.drop_table("watchlists")
    op.drop_table("user_preferences")
    op.drop_table("users")

