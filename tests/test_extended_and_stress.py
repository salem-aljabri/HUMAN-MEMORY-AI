from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor
import os
from pathlib import Path
import sys
import tempfile

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

_ROOT = Path(__file__).resolve().parents[1]
_BACKEND = _ROOT / "backend"
if str(_BACKEND) not in sys.path:
    sys.path.insert(0, str(_BACKEND))
if str(_ROOT) not in sys.path:
    sys.path.insert(0, str(_ROOT))

_STRESS_DB_DIR = tempfile.mkdtemp(prefix="hmai_stress_")
os.environ["DATABASE_URL"] = f"sqlite:///{_STRESS_DB_DIR}/stress_hm.db"
os.environ["AUDIO_UPLOAD_DIR"] = f"{_STRESS_DB_DIR}/audio"
os.environ["AI_PROVIDER"] = "demo"

from app.core.database import Base, get_db  # noqa: E402
from app.main import app  # noqa: E402
from database.seed import seed_database  # noqa: E402

_stress_engine = create_engine(
    os.environ["DATABASE_URL"], connect_args={"check_same_thread": False}
)
_StressSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=_stress_engine)


def override_get_db():
    db = _StressSessionLocal()
    try:
        yield db
    finally:
        db.close()


@pytest.fixture(scope="module")
def client():
    Base.metadata.create_all(bind=_stress_engine)
    with _StressSessionLocal() as db:
        seed_database(db)
    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as c:
        yield c
    app.dependency_overrides.clear()


def _headers(client: TestClient, role: str) -> dict:
    r = client.post("/api/auth/demo", json={"role": role})
    assert r.status_code == 200
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


def test_ambiguous_question_clarification_and_smart_assistant(client: TestClient):
    emp = _headers(client, "employee")

    # 1. Ambiguous query must trigger clarification instead of guessing
    amb = client.post(
        "/api/assistant/ask",
        headers=emp,
        json={"question": "عندي مشكلة في المضخة."},
    )
    assert amb.status_code == 200
    amb_body = amb.json()
    assert amb_body["status"] == "clarification_needed"
    assert len(amb_body["clarifying_questions"]) >= 3
    assert amb_body["sources"] == []

    # 2. Follow-up with clarification context retrieves the exact grounded pump solution
    followup = client.post(
        "/api/assistant/ask",
        headers=emp,
        json={
            "question": "عندي مشكلة في المضخة.",
            "clarification_context": "تصدر صوت طقطقة واهتزاز وتسرب من العمود مع انخفاض ضغط السحب",
            "parent_question_id": amb_body["question_id"],
        },
    )
    assert followup.status_code == 200
    fu_body = followup.json()
    assert fu_body["status"] in {"grounded", "partial"}
    assert len(fu_body["sources"]) >= 1
    assert "مضخة" in fu_body["sources"][0]["title"]
    assert fu_body["source_reliability_score"] >= 0.75
    assert len(fu_body["processing_stages"]) == 5

    # 3. Smart Question Assistant grounded in actual DB experiences
    suggest = client.post(
        "/api/assistant/suggest",
        headers=emp,
        json={"draft_query": "الشبكة لا تعمل"},
    )
    assert suggest.status_code == 200
    s_body = suggest.json()
    assert len(s_body["suggested_rewrite"]) > 10
    assert len(s_body["related_prompts"]) >= 2


def test_disambiguation_colloquial_and_extended_diagnostics(client: TestClient):
    emp = _headers(client, "employee")

    # Extended diagnostic suite covers colloquialisms, non-tech, bilingual, ambiguity, disambiguation, refusal
    ext = client.post("/api/evaluation/run-extended", headers=emp)
    assert ext.status_code == 200
    ext_body = ext.json()
    assert ext_body["total_cases"] == 7
    assert ext_body["passed_cases"] >= 6, ext_body
    assert ext_body["pass_rate_percent"] >= 85.0

    # Verify baseline 10 still achieves >= 80% + 100% source reliability
    base_eval = client.post("/api/evaluation/run", headers=emp).json()
    assert base_eval["accuracy_percent"] >= 80.0
    assert base_eval["source_reliability_percent"] == 100.0
    assert base_eval["problem_understanding_percent"] >= 80.0


def test_completeness_check_revisions_speed_and_feedback(client: TestClient):
    exp_h = _headers(client, "expert")
    depts = client.get("/api/knowledge/departments", headers=exp_h).json()

    # 1. Completeness check catches missing outcome & causes
    comp = client.post(
        "/api/experiences/completeness-check",
        headers=exp_h,
        json={
            "raw_description": "توقف سير النقل في وحدة الفرز.",
            "unknown_fields": [],
        },
    ).json()
    assert comp["is_complete"] is False
    assert len(comp["missing_prompts"]) >= 4

    # 2. Long bilingual narrative capture + revision log tracking
    long_text = (
        "أثناء التشغيل الليلي لمحول الجهد المتوسط (Medium Voltage Transformer 11kV/400V) "
        "ظهر ارتفاع تدريجي في حرارة الزيت مع إنذار Buchholz Relay Pre-Alarm. "
    ) * 15
    created = client.post(
        "/api/experiences",
        headers=exp_h,
        json={
            "title": "إنذار حرارة زيت محول الجهد المتوسط 11kV",
            "expert_name": "م. سارة القحطاني",
            "department_id": depts[1]["id"],
            "problem_type": "عطل محولات قدرة",
            "raw_description": long_text,
            "symptoms_raw": "إنذار Buchholz Relay\nارتفاع حرارة الزيت إلى 78°C",
            "incident_context": "أثناء الذروة الصيفية والحمل 85%",
            "possible_causes": "انخفاض مستوى زيت التبريد وتسرب خفيف عند جوانات الخزان الاحتياطي",
            "tools_used": ["كاميرا حرارية", "جهاز فحص عزل الزيت BDV"],
            "solution_steps_raw": "1. فحص مستوى الزيت وعينة BDV.\n2. سد التسرب واستكمال الزيت المعالج.",
            "final_outcome": "انخفضت حرارة الزيت إلى 54°C واختفى الإنذار.",
            "lessons_learned": "فحص مستوى زيت المحول شهريًا قبل الصيف.",
            "warnings_raw": "لا تفتح صمام التمدد أثناء ارتفاع الحرارة القصوى.",
            "keywords": ["محول", "Buchholz", "زيت", "11kV"],
            "capture_method": "text",
            "auto_extract": True,
        },
    )
    assert created.status_code == 201
    exp_id = created.json()["id"]

    # Approve and verify revision history has both extracted and approved entries
    app_res = client.post(
        f"/api/experiences/{exp_id}/approve",
        headers=exp_h,
        json={"notes": "مراجعة شاملة ومعتمدة"},
    )
    assert app_res.status_code == 200
    revs = client.get(f"/api/experiences/{exp_id}/revisions", headers=exp_h).json()
    actions = [r["action"] for r in revs]
    assert "extracted" in actions and "approved" in actions

    # 3. Speed comparison & user feedback
    spd = client.post(
        "/api/evaluation/speed-comparison",
        headers=exp_h,
        json={
            "case_title": "استرجاع حل المحول",
            "question_text": "كيف نعالج إنذار Buchholz وارتفاع حرارة زيت المحول؟",
            "traditional_seconds": 120.0,
            "notes": "اختبار مقارنة فعلي",
        },
    )
    assert spd.status_code == 200
    assert spd.json()["time_reduction_percent"] >= 30.0
    assert spd.json()["found_verified_source"] is True

    fb = client.post(
        "/api/evaluation/feedback",
        headers=exp_h,
        json={
            "tester_name": "صالح بن وهلان",
            "task_completed": True,
            "found_solution": True,
            "question_formulation_easy": True,
            "time_to_solution_seconds": 18,
            "difficulty_faced": "",
            "suggested_improvement": "ممتاز وسريع",
        },
    )
    assert fb.status_code == 200
    fb_sum = client.get("/api/evaluation/feedback", headers=exp_h).json()
    assert fb_sum["total_responses"] >= 1


def test_concurrent_load_and_error_handling(client: TestClient):
    emp = _headers(client, "employee")

    # Concurrent multi-user assistant & knowledge queries
    queries = [
        "كيف تعامل الفريق سابقًا مع تعطل مضخة المياه؟",
        "ما الأسباب التي أدت إلى ارتفاع حرارة المحرك؟",
        "ما خطوات معالجة انقطاع الاتصال بالشبكة؟",
        "كيف نحل مشكلة ظهور الطابعة الشبكية بحالة Offline؟",
        "لماذا يفصل نظام UPS أثناء انقطاع الكهرباء رغم أن الشحن 100%؟",
    ]

    def _call_ask(q: str) -> int:
        res = client.post("/api/assistant/ask", headers=emp, json={"question": q})
        return res.status_code

    with ThreadPoolExecutor(max_workers=5) as pool:
        statuses = list(pool.map(_call_ask, queries))
    assert all(code == 200 for code in statuses)

    # Validation & missing resource error handling
    assert client.post("/api/assistant/ask", headers=emp, json={"question": "ab"}).status_code == 422
    assert client.get("/api/experiences/00000000-0000-0000-0000-000000000000", headers=emp).status_code == 404
    assert client.get("/api/knowledge/related/00000000-0000-0000-0000-000000000000", headers=emp).status_code == 404
