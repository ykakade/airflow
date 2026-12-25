# Licensed to the Apache Software Foundation (ASF) under one
# or more contributor license agreements.  See the NOTICE file
# distributed with this work for additional information
# regarding copyright ownership.  The ASF licenses this file
# to you under the Apache License, Version 2.0 (the
# "License"); you may not use this file except in compliance
# with the License.  You may obtain a copy of the License at
#
#   http://www.apache.org/licenses/LICENSE-2.0
#
# Unless required by applicable law or agreed to in writing,
# software distributed under the License is distributed on an
# "AS IS" BASIS, WITHOUT WARRANTIES OR CONDITIONS OF ANY
# KIND, either express or implied.  See the License for the
# specific language governing permissions and limitations
# under the License.

"""
Add hitl_answered_request table.

Revision ID: 5b7e2c91d4a6
Revises: c0d0fcb49ef0
Create Date: 2026-12-25 04:00:00.000000
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op

from airflow.utils.sqlalchemy import UtcDateTime

revision = "5b7e2c91d4a6"
down_revision = "c0d0fcb49ef0"
branch_labels = None
depends_on = None
airflow_version = "3.5.0"


def upgrade():
    """Add hitl_answered_request table."""
    op.create_table(
        "hitl_answered_request",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("ti_id", sa.Uuid(), nullable=False),
        sa.Column("options", sa.JSON(), nullable=False),
        sa.Column("subject", sa.Text(), nullable=False),
        sa.Column("body", sa.Text(), nullable=True),
        sa.Column("defaults", sa.JSON(), nullable=True),
        sa.Column("multiple", sa.Boolean(), nullable=True),
        sa.Column("params", sa.JSON(), nullable=False),
        sa.Column("assignees", sa.JSON(), nullable=True),
        sa.Column("created_at", UtcDateTime(), nullable=False),
        sa.Column("responded_at", UtcDateTime(), nullable=True),
        sa.Column("responded_by", sa.JSON(), nullable=True),
        sa.Column("chosen_options", sa.JSON(), nullable=True),
        sa.Column("params_input", sa.JSON(), nullable=False),
        sa.ForeignKeyConstraint(
            ["ti_id"],
            ["task_instance.id"],
            name="hitl_answered_request_ti_fkey",
            ondelete="CASCADE",
            onupdate="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("hitl_answered_request_pkey")),
    )
    with op.batch_alter_table("hitl_answered_request", schema=None) as batch_op:
        batch_op.create_index("idx_hitl_answered_request_ti_id", ["ti_id"], unique=False)


def downgrade():
    """Drop hitl_answered_request table."""
    op.drop_table("hitl_answered_request")
