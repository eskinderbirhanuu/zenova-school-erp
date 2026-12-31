"""Class rank, computed once from the exam results.

Rank is scoped per section (class + stream) and computed from the sum of a
student's exam results; ties share a rank. Every dashboard reads this service
instead of ranking students itself.
"""
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.models.exam import ExamResult
from app.models.student import Student


def _student_name(student) -> str:
    parts = [student.first_name, getattr(student, "middle_name", None), student.last_name]
    return " ".join(part for part in parts if part).strip()


def assign_ranks(rows: list[dict]) -> None:
    """Sort by total (desc) and give ties the same rank (competition ranking)."""
    rows.sort(key=lambda r: (-r["total"], r["name"]))
    previous_total = None
    previous_rank = 0
    for index, row in enumerate(rows, start=1):
        if previous_total is not None and row["total"] == previous_total:
            row["rank"] = previous_rank
        else:
            row["rank"] = index
            previous_rank = index
            previous_total = row["total"]


def section_leaderboard(db: Session, school_id: str, section_id: str) -> dict:
    """Every student of one section with total, average and rank."""
    students = db.query(Student).filter(
        Student.school_id == school_id,
        Student.section_id == section_id,
        Student.deleted_at.is_(None),
    ).all()
    if not students:
        return {"class_size": 0, "class_average": 0.0, "items": []}

    ids = [s.id for s in students]
    totals = dict(
        db.query(ExamResult.student_id, func.coalesce(func.sum(ExamResult.score), 0))
        .filter(
            ExamResult.school_id == school_id,
            ExamResult.student_id.in_(ids),
            ExamResult.deleted_at.is_(None),
        )
        .group_by(ExamResult.student_id)
        .all()
    )
    counts = dict(
        db.query(ExamResult.student_id, func.count(ExamResult.id))
        .filter(
            ExamResult.school_id == school_id,
            ExamResult.student_id.in_(ids),
            ExamResult.deleted_at.is_(None),
        )
        .group_by(ExamResult.student_id)
        .all()
    )

    rows = []
    for student in students:
        total = float(totals.get(student.id, 0) or 0)
        count = int(counts.get(student.id, 0) or 0)
        rows.append({
            "student_id": student.id,
            "name": _student_name(student),
            "total": round(total, 2),
            "average": round(total / count, 2) if count else 0.0,
        })

    assign_ranks(rows)

    averaged = [r["average"] for r in rows if r["average"] > 0]
    return {
        "class_size": len(rows),
        "class_average": round(sum(averaged) / len(averaged), 2) if averaged else 0.0,
        "items": rows,
    }


def rank_for_student(db: Session, school_id: str, student: Student) -> dict | None:
    """That student's own line from the section leaderboard."""
    if not student.section_id:
        return None
    board = section_leaderboard(db, school_id, student.section_id)
    line = next((r for r in board["items"] if r["student_id"] == student.id), None)
    if line is None:
        return None
    return {
        "rank": line["rank"],
        "class_size": board["class_size"],
        "total": line["total"],
        "average": line["average"],
        "class_average": board["class_average"],
    }
