"""advanced tools suite

Revision ID: 20260204_advanced_tools
Revises: 
Create Date: 2026-02-04
"""
from alembic import op
import sqlalchemy as sa

revision = "20260204_advanced_tools"
down_revision = None
branch_labels = None
depends_on = None

def upgrade() -> None:
    op.add_column("user", sa.Column("full_name", sa.String(), nullable=True))
    op.add_column("user", sa.Column("created_at", sa.DateTime(), nullable=True))

    op.create_table(
        "hunt",
        sa.Column("id", sa.String(), primary_key=True),
        sa.Column("tenant_id", sa.String(), sa.ForeignKey("tenant.id"), nullable=False),
        sa.Column("name", sa.String(), nullable=False),
        sa.Column("description", sa.String(), nullable=True),
        sa.Column("query", sa.String(), nullable=False),
        sa.Column("mitre_tags", sa.Text(), nullable=True),
        sa.Column("enabled", sa.Boolean(), nullable=False, server_default=sa.text("1")),
        sa.Column("created_at", sa.DateTime(), nullable=True),
        sa.Column("updated_at", sa.DateTime(), nullable=True),
    )

    op.create_table(
        "huntrun",
        sa.Column("id", sa.String(), primary_key=True),
        sa.Column("tenant_id", sa.String(), sa.ForeignKey("tenant.id"), nullable=False),
        sa.Column("hunt_id", sa.String(), sa.ForeignKey("hunt.id"), nullable=False),
        sa.Column("status", sa.String(), nullable=False),
        sa.Column("matches", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("output_json", sa.Text(), nullable=True),
        sa.Column("triggered_by", sa.String(), nullable=True),
        sa.Column("started_at", sa.DateTime(), nullable=True),
        sa.Column("finished_at", sa.DateTime(), nullable=True),
    )

    op.create_table(
        "detectionrule",
        sa.Column("id", sa.String(), primary_key=True),
        sa.Column("tenant_id", sa.String(), sa.ForeignKey("tenant.id"), nullable=False),
        sa.Column("name", sa.String(), nullable=False),
        sa.Column("description", sa.String(), nullable=True),
        sa.Column("severity", sa.String(), nullable=False),
        sa.Column("query", sa.String(), nullable=False),
        sa.Column("mitre_tags", sa.Text(), nullable=True),
        sa.Column("enabled", sa.Boolean(), nullable=False, server_default=sa.text("1")),
        sa.Column("created_at", sa.DateTime(), nullable=True),
        sa.Column("updated_at", sa.DateTime(), nullable=True),
    )

    op.create_table(
        "detectionmatch",
        sa.Column("id", sa.String(), primary_key=True),
        sa.Column("tenant_id", sa.String(), sa.ForeignKey("tenant.id"), nullable=False),
        sa.Column("rule_id", sa.String(), sa.ForeignKey("detectionrule.id"), nullable=False),
        sa.Column("asset_id", sa.String(), sa.ForeignKey("asset.id"), nullable=True),
        sa.Column("evidence_id", sa.String(), sa.ForeignKey("evidence.id"), nullable=True),
        sa.Column("matched_at", sa.DateTime(), nullable=True),
        sa.Column("details", sa.Text(), nullable=True),
    )

    op.create_table(
        "playbook",
        sa.Column("id", sa.String(), primary_key=True),
        sa.Column("tenant_id", sa.String(), sa.ForeignKey("tenant.id"), nullable=False),
        sa.Column("name", sa.String(), nullable=False),
        sa.Column("description", sa.String(), nullable=True),
        sa.Column("steps_json", sa.Text(), nullable=True),
        sa.Column("enabled", sa.Boolean(), nullable=False, server_default=sa.text("1")),
        sa.Column("created_at", sa.DateTime(), nullable=True),
        sa.Column("updated_at", sa.DateTime(), nullable=True),
    )

    op.create_table(
        "playbookrun",
        sa.Column("id", sa.String(), primary_key=True),
        sa.Column("tenant_id", sa.String(), sa.ForeignKey("tenant.id"), nullable=False),
        sa.Column("playbook_id", sa.String(), sa.ForeignKey("playbook.id"), nullable=False),
        sa.Column("status", sa.String(), nullable=False),
        sa.Column("target_asset_id", sa.String(), sa.ForeignKey("asset.id"), nullable=True),
        sa.Column("output_json", sa.Text(), nullable=True),
        sa.Column("triggered_by", sa.String(), nullable=True),
        sa.Column("started_at", sa.DateTime(), nullable=True),
        sa.Column("finished_at", sa.DateTime(), nullable=True),
    )

def downgrade() -> None:
    op.drop_table("playbookrun")
    op.drop_table("playbook")
    op.drop_table("detectionmatch")
    op.drop_table("detectionrule")
    op.drop_table("huntrun")
    op.drop_table("hunt")
    op.drop_column("user", "created_at")
    op.drop_column("user", "full_name")
