"""Behaviour records and chat threads/messages/participants.

Reversible Alembic migration (single head chained on b7c9d1e5a2f4). The four
tables back the role dashboards: behaviour points (teachers record, students
see the positive side, parents their children, directors aggregates) and the
conversation threads between parents, teachers and the director.

Revision ID: c8d0e2f6b3a5
Revises: b7c9d1e5a2f4
Create Date: 2026-12-31
"""
from alembic import op
import sqlalchemy as sa


revision = "c8d0e2f6b3a5"
down_revision = "b7c9d1e5a2f4"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "behavior_records",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("school_id", sa.String(length=36), nullable=False),
        sa.Column("student_id", sa.String(length=36), nullable=False),
        sa.Column("section_id", sa.String(length=36), nullable=True),
        sa.Column("category", sa.String(length=20), nullable=False),
        sa.Column("points", sa.Integer(), nullable=False),
        sa.Column("note", sa.Text(), nullable=True),
        sa.Column("recorded_by", sa.String(length=36), nullable=True),
        sa.Column("created_at", sa.DateTime(), nullable=True),
        sa.Column("deleted_at", sa.DateTime(), nullable=True),
        sa.ForeignKeyConstraint(["school_id"], ["schools.id"]),
        sa.ForeignKeyConstraint(["student_id"], ["students.id"]),
        sa.ForeignKeyConstraint(["section_id"], ["sections.id"]),
        sa.ForeignKeyConstraint(["recorded_by"], ["users.id"]),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(op.f("ix_behavior_records_school_id"), "behavior_records", ["school_id"])
    op.create_index(op.f("ix_behavior_records_student_id"), "behavior_records", ["student_id"])
    op.create_index(op.f("ix_behavior_records_section_id"), "behavior_records", ["section_id"])
    op.create_index(op.f("ix_behavior_records_recorded_by"), "behavior_records", ["recorded_by"])

    op.create_table(
        "chat_threads",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("school_id", sa.String(length=36), nullable=False),
        sa.Column("thread_type", sa.String(length=30), nullable=False),
        sa.Column("title", sa.String(length=255), nullable=True),
        sa.Column("student_id", sa.String(length=36), nullable=True),
        sa.Column("section_id", sa.String(length=36), nullable=True),
        sa.Column("created_by", sa.String(length=36), nullable=True),
        sa.Column("created_at", sa.DateTime(), nullable=True),
        sa.Column("deleted_at", sa.DateTime(), nullable=True),
        sa.ForeignKeyConstraint(["school_id"], ["schools.id"]),
        sa.ForeignKeyConstraint(["student_id"], ["students.id"]),
        sa.ForeignKeyConstraint(["section_id"], ["sections.id"]),
        sa.ForeignKeyConstraint(["created_by"], ["users.id"]),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(op.f("ix_chat_threads_school_id"), "chat_threads", ["school_id"])
    op.create_index(op.f("ix_chat_threads_student_id"), "chat_threads", ["student_id"])
    op.create_index(op.f("ix_chat_threads_section_id"), "chat_threads", ["section_id"])

    op.create_table(
        "chat_messages",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("school_id", sa.String(length=36), nullable=False),
        sa.Column("thread_id", sa.String(length=36), nullable=False),
        sa.Column("sender_id", sa.String(length=36), nullable=True),
        sa.Column("body", sa.Text(), nullable=False),
        sa.Column("kind", sa.String(length=20), nullable=False),
        sa.Column("created_at", sa.DateTime(), nullable=True),
        sa.Column("deleted_at", sa.DateTime(), nullable=True),
        sa.ForeignKeyConstraint(["school_id"], ["schools.id"]),
        sa.ForeignKeyConstraint(["thread_id"], ["chat_threads.id"]),
        sa.ForeignKeyConstraint(["sender_id"], ["users.id"]),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(op.f("ix_chat_messages_school_id"), "chat_messages", ["school_id"])
    op.create_index(op.f("ix_chat_messages_thread_id"), "chat_messages", ["thread_id"])

    op.create_table(
        "chat_participants",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("school_id", sa.String(length=36), nullable=False),
        sa.Column("thread_id", sa.String(length=36), nullable=False),
        sa.Column("user_id", sa.String(length=36), nullable=False),
        sa.Column("created_at", sa.DateTime(), nullable=True),
        sa.ForeignKeyConstraint(["school_id"], ["schools.id"]),
        sa.ForeignKeyConstraint(["thread_id"], ["chat_threads.id"]),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"]),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(op.f("ix_chat_participants_school_id"), "chat_participants", ["school_id"])
    op.create_index(op.f("ix_chat_participants_thread_id"), "chat_participants", ["thread_id"])
    op.create_index(op.f("ix_chat_participants_user_id"), "chat_participants", ["user_id"])


def downgrade() -> None:
    op.drop_index(op.f("ix_chat_participants_user_id"), table_name="chat_participants")
    op.drop_index(op.f("ix_chat_participants_thread_id"), table_name="chat_participants")
    op.drop_index(op.f("ix_chat_participants_school_id"), table_name="chat_participants")
    op.drop_table("chat_participants")
    op.drop_index(op.f("ix_chat_messages_thread_id"), table_name="chat_messages")
    op.drop_index(op.f("ix_chat_messages_school_id"), table_name="chat_messages")
    op.drop_table("chat_messages")
    op.drop_index(op.f("ix_chat_threads_section_id"), table_name="chat_threads")
    op.drop_index(op.f("ix_chat_threads_student_id"), table_name="chat_threads")
    op.drop_index(op.f("ix_chat_threads_school_id"), table_name="chat_threads")
    op.drop_table("chat_threads")
    op.drop_index(op.f("ix_behavior_records_recorded_by"), table_name="behavior_records")
    op.drop_index(op.f("ix_behavior_records_section_id"), table_name="behavior_records")
    op.drop_index(op.f("ix_behavior_records_student_id"), table_name="behavior_records")
    op.drop_index(op.f("ix_behavior_records_school_id"), table_name="behavior_records")
    op.drop_table("behavior_records")
