"""add behaviour records, chat threads/messages and timetable period numbers

Revision ID: c7d8e9f0a1b2
Revises: ab1c2d3e4f50
Create Date: 2026-12-31 09:00:00.000000

Elevation of the "Today" experience:

* ``timetable_entries.period_number`` — the 1..7 teaching slot of the day.
  Legacy rows keep ``NULL``; the services derive the number from the
  ``start_time`` ordering.
* ``behavior_records`` — teacher observations (comment + discipline point)
  that feed the parent behaviour card, the student points badge and the
  teacher QR-scan flow.
* ``chat_threads`` / ``chat_messages`` — real two-way conversations between a
  parent and a teacher, and between a teacher and the director.
"""
from alembic import op
import sqlalchemy as sa

revision = 'c7d8e9f0a1b2'
down_revision = 'ab1c2d3e4f50'
branch_labels = None
depends_on = None


def upgrade() -> None:
    # ── 1. period number on the timetable ────────────────────────────────
    with op.batch_alter_table('timetable_entries') as batch_op:
        batch_op.add_column(sa.Column('period_number', sa.Integer(), nullable=True))
        batch_op.create_index('ix_timetable_entries_period_number', ['period_number'])

    # ── 2. behaviour records ─────────────────────────────────────────────
    op.create_table(
        'behavior_records',
        sa.Column('id', sa.String(length=36), nullable=False),
        sa.Column('school_id', sa.String(length=36), nullable=False),
        sa.Column('student_id', sa.String(length=36), nullable=False),
        sa.Column('section_id', sa.String(length=36), nullable=True),
        sa.Column('teacher_id', sa.String(length=36), nullable=True),
        sa.Column('recorded_by', sa.String(length=36), nullable=False),
        sa.Column('record_date', sa.Date(), nullable=False),
        sa.Column('period_number', sa.Integer(), nullable=True),
        sa.Column('category', sa.String(length=30), nullable=False),
        sa.Column('points', sa.Integer(), nullable=False),
        sa.Column('severity', sa.String(length=20), nullable=True),
        sa.Column('note', sa.Text(), nullable=True),
        sa.Column('action_taken', sa.Text(), nullable=True),
        sa.Column('parent_notified', sa.Boolean(), nullable=False),
        sa.Column('notified_at', sa.DateTime(), nullable=True),
        sa.Column('created_at', sa.DateTime(), nullable=True),
        sa.Column('deleted_at', sa.DateTime(), nullable=True),
        sa.ForeignKeyConstraint(['school_id'], ['schools.id'], ),
        sa.ForeignKeyConstraint(['student_id'], ['students.id'], ),
        sa.ForeignKeyConstraint(['section_id'], ['sections.id'], ),
        sa.ForeignKeyConstraint(['teacher_id'], ['teacher_profiles.id'], ),
        sa.ForeignKeyConstraint(['recorded_by'], ['users.id'], ),
        sa.PrimaryKeyConstraint('id'),
    )
    op.create_index('ix_behavior_records_school_id', 'behavior_records', ['school_id'])
    op.create_index('ix_behavior_records_student_id', 'behavior_records', ['student_id'])
    op.create_index('ix_behavior_records_section_id', 'behavior_records', ['section_id'])
    op.create_index('ix_behavior_records_teacher_id', 'behavior_records', ['teacher_id'])
    op.create_index('ix_behavior_records_period_number', 'behavior_records', ['period_number'])
    op.create_index('idx_behavior_student_date', 'behavior_records', ['student_id', 'record_date'])
    op.create_index('idx_behavior_school_section', 'behavior_records', ['school_id', 'section_id'])

    # ── 3. chat threads + messages ───────────────────────────────────────
    op.create_table(
        'chat_threads',
        sa.Column('id', sa.String(length=36), nullable=False),
        sa.Column('school_id', sa.String(length=36), nullable=False),
        sa.Column('thread_type', sa.String(length=30), nullable=False),
        sa.Column('parent_id', sa.String(length=36), nullable=True),
        sa.Column('student_id', sa.String(length=36), nullable=True),
        sa.Column('teacher_id', sa.String(length=36), nullable=True),
        sa.Column('director_id', sa.String(length=36), nullable=True),
        sa.Column('subject', sa.String(length=255), nullable=True),
        sa.Column('last_message_at', sa.DateTime(), nullable=True),
        sa.Column('last_message_preview', sa.String(length=300), nullable=True),
        sa.Column('is_archived', sa.Boolean(), nullable=False),
        sa.Column('created_at', sa.DateTime(), nullable=True),
        sa.Column('updated_at', sa.DateTime(), nullable=True),
        sa.Column('deleted_at', sa.DateTime(), nullable=True),
        sa.ForeignKeyConstraint(['school_id'], ['schools.id'], ),
        sa.ForeignKeyConstraint(['parent_id'], ['parents.id'], ),
        sa.ForeignKeyConstraint(['student_id'], ['students.id'], ),
        sa.ForeignKeyConstraint(['teacher_id'], ['teacher_profiles.id'], ),
        sa.ForeignKeyConstraint(['director_id'], ['users.id'], ),
        sa.PrimaryKeyConstraint('id'),
    )
    op.create_index('ix_chat_threads_school_id', 'chat_threads', ['school_id'])
    op.create_index('ix_chat_threads_parent_id', 'chat_threads', ['parent_id'])
    op.create_index('ix_chat_threads_student_id', 'chat_threads', ['student_id'])
    op.create_index('ix_chat_threads_teacher_id', 'chat_threads', ['teacher_id'])
    op.create_index('ix_chat_threads_director_id', 'chat_threads', ['director_id'])
    op.create_index('ix_chat_threads_last_message_at', 'chat_threads', ['last_message_at'])
    op.create_index('idx_chat_thread_parent', 'chat_threads', ['parent_id', 'student_id'])
    op.create_index('idx_chat_thread_teacher', 'chat_threads', ['teacher_id'])

    op.create_table(
        'chat_messages',
        sa.Column('id', sa.String(length=36), nullable=False),
        sa.Column('thread_id', sa.String(length=36), nullable=False),
        sa.Column('school_id', sa.String(length=36), nullable=False),
        sa.Column('sender_id', sa.String(length=36), nullable=False),
        sa.Column('sender_role', sa.String(length=30), nullable=True),
        sa.Column('message_kind', sa.String(length=20), nullable=False),
        sa.Column('body', sa.Text(), nullable=False),
        sa.Column('created_at', sa.DateTime(), nullable=True),
        sa.Column('read_at', sa.DateTime(), nullable=True),
        sa.Column('deleted_at', sa.DateTime(), nullable=True),
        sa.ForeignKeyConstraint(['thread_id'], ['chat_threads.id'], ),
        sa.ForeignKeyConstraint(['school_id'], ['schools.id'], ),
        sa.ForeignKeyConstraint(['sender_id'], ['users.id'], ),
        sa.PrimaryKeyConstraint('id'),
    )
    op.create_index('ix_chat_messages_thread_id', 'chat_messages', ['thread_id'])
    op.create_index('ix_chat_messages_school_id', 'chat_messages', ['school_id'])
    op.create_index('ix_chat_messages_created_at', 'chat_messages', ['created_at'])
    op.create_index('idx_chat_message_thread', 'chat_messages', ['thread_id', 'created_at'])


def downgrade() -> None:
    op.drop_index('idx_chat_message_thread', table_name='chat_messages')
    op.drop_index('ix_chat_messages_created_at', table_name='chat_messages')
    op.drop_index('ix_chat_messages_school_id', table_name='chat_messages')
    op.drop_index('ix_chat_messages_thread_id', table_name='chat_messages')
    op.drop_table('chat_messages')

    op.drop_index('idx_chat_thread_teacher', table_name='chat_threads')
    op.drop_index('idx_chat_thread_parent', table_name='chat_threads')
    op.drop_index('ix_chat_threads_last_message_at', table_name='chat_threads')
    op.drop_index('ix_chat_threads_director_id', table_name='chat_threads')
    op.drop_index('ix_chat_threads_teacher_id', table_name='chat_threads')
    op.drop_index('ix_chat_threads_student_id', table_name='chat_threads')
    op.drop_index('ix_chat_threads_parent_id', table_name='chat_threads')
    op.drop_index('ix_chat_threads_school_id', table_name='chat_threads')
    op.drop_table('chat_threads')

    op.drop_index('idx_behavior_school_section', table_name='behavior_records')
    op.drop_index('idx_behavior_student_date', table_name='behavior_records')
    op.drop_index('ix_behavior_records_period_number', table_name='behavior_records')
    op.drop_index('ix_behavior_records_teacher_id', table_name='behavior_records')
    op.drop_index('ix_behavior_records_section_id', table_name='behavior_records')
    op.drop_index('ix_behavior_records_student_id', table_name='behavior_records')
    op.drop_index('ix_behavior_records_school_id', table_name='behavior_records')
    op.drop_table('behavior_records')

    with op.batch_alter_table('timetable_entries') as batch_op:
        batch_op.drop_index('ix_timetable_entries_period_number')
        batch_op.drop_column('period_number')
