from __future__ import annotations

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

# Point test database to an isolated temporary SQLite file before importing app
_TEST_DB_DIR = tempfile.mkdtemp(prefix="hmai_test_")
os.environ["DATABASE_URL"] = f"sqlite:///{_TEST_DB_DIR}/test_hm.db"
os.environ["AUDIO_UPLOAD_DIR"] = f"{_TEST_DB_DIR}/audio"
os.environ["AI_PROVIDER"] = "demo"

from app.core.database import Base, get_db  # noqa: E402
from app.main import app  # noqa: E402
from database.seed import seed_database  # noqa: E402

_test_engine = create_engine(
    os.environ["DATABASE_URL"], connect_args={"check_same_thread": False}
)
_TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=_test_engine)


def override_get_db():
    db = _TestingSessionLocal()
    try:
        yield db
    finally:
        db.close()


@pytest.fixture(scope="module")
def client():
    Base.metadata.create_all(bind=_test_engine)
    with _TestingSessionLocal() as db:
        seed_database(db)
    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as c:
        yield c
    app.dependency_overrides.clear()


def _demo_headers(client: TestClient, role: str) -> dict:
    res = client.post("/api/auth/demo", json={"role": role})
    assert res.status_code == 200, res.text
    token = res.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


def test_health_and_auth_rbac(client: TestClient):
    r = client.get("/api/health")
    assert r.status_code == 200
    assert r.json()["status"] == "ok"

    # Unauthenticated blocked
    assert client.get("/api/dashboard/stats").status_code == 401

    emp_headers = _demo_headers(client, "employee")
    exp_headers = _demo_headers(client, "expert")
    adm_headers = _demo_headers(client, "admin")

    # Employee cannot access admin endpoints or create experiences
    assert client.get("/api/admin/users", headers=emp_headers).status_code == 403
    assert client.get("/api/admin/users", headers=exp_headers).status_code == 403
    assert client.get("/api/admin/users", headers=adm_headers).status_code == 200

    depts = client.get("/api/knowledge/departments", headers=emp_headers).json()
    assert len(depts) >= 4

    forbidden_create = client.post(
        "/api/experiences",
        headers=emp_headers,
        json={
            "title": "محاولة غير مخولة",
            "expert_name": "موظف",
            "department_id": depts[0]["id"],
            "problem_type": "اختبار",
            "raw_description": "وصف اختباري طويل بما يكفي للتحقق من الصلاحيات.",
        },
    )
    assert forbidden_create.status_code == 403


def test_full_knowledge_lifecycle_and_unapproved_isolation(client: TestClient):
    exp_headers = _demo_headers(client, "expert")
    emp_headers = _demo_headers(client, "employee")
    depts = client.get("/api/knowledge/departments", headers=exp_headers).json()

    # 1. Create a brand new experience (should NOT be approved yet)
    unique_phrase = "صمام أمان الغلاية البخارية رقم 99"
    create_res = client.post(
        "/api/experiences",
        headers=exp_headers,
        json={
            "title": f"تسرب بخار من {unique_phrase}",
            "expert_name": "م. خالد العتيبي",
            "department_id": depts[0]["id"],
            "problem_type": "عطل صمامات ضغط",
            "raw_description": f"رصدنا تسرب بخار مستمر حول {unique_phrase} بسبب تآكل الحلقة النحاسية.",
            "possible_causes": "تآكل الحلقة النحاسية العازلة وتجاوز عزم الربط.",
            "tools_used": ["مفتاح عزم", "طقم حلقات نحاسية"],
            "solution_steps_raw": "1. عزل الغلاية وتخفيف الضغط.\n2. استبدال الحلقة النحاسية وربط الصمام.",
            "final_outcome": "توقف تسرب البخار بالكامل.",
            "lessons_learned": "عدم إعادة استخدام الحلقات النحاسية القديمة.",
            "keywords": ["غلاية", "بخار", "صمام أمان"],
            "capture_method": "text",
            "auto_extract": True,
        },
    )
    assert create_res.status_code == 201, create_res.text
    exp_data = create_res.json()
    exp_id = exp_data["id"]
    assert exp_data["status"] == "pending_review"
    assert exp_data["extracted_knowledge"] is not None

    # 2. Prevent retrieving unapproved experience for Employees & Assistant!
    emp_list = client.get("/api/experiences", headers=emp_headers).json()
    assert all(item["id"] != exp_id for item in emp_list)
    assert client.get(f"/api/experiences/{exp_id}", headers=emp_headers).status_code == 403

    kb_search_before = client.get(
        "/api/knowledge", params={"q": unique_phrase}, headers=emp_headers
    ).json()
    assert all(item["experience"]["id"] != exp_id for item in kb_search_before)

    ask_before = client.post(
        "/api/assistant/ask",
        headers=emp_headers,
        json={"question": f"كيف نعالج تسرب {unique_phrase}؟"},
    ).json()
    assert all(src["experience_id"] != exp_id for src in ask_before["sources"])

    # 3. Re-analyze / extract & edit extracted knowledge without losing raw_description
    re_extract = client.post(
        "/api/ai/extract",
        headers=exp_headers,
        json={"experience_id": exp_id},
    )
    assert re_extract.status_code == 200

    ek = exp_data["extracted_knowledge"]
    edit_res = client.put(
        f"/api/experiences/{exp_id}/knowledge",
        headers=exp_headers,
        json={
            "problem": f"تسرب بخار حاد حول {unique_phrase}",
            "root_cause": "تلف الحلقة النحاسية بسبب الشد الزائد",
            "symptoms": ["صوت تسرب بخار", "تآكل الحلقة"],
            "tools": ["مفتاح عزم", "حلقة نحاسية جديدة"],
            "solution_steps": ["عزل الغلاية وتفريغ الضغط", "تركيب حلقة نحاسية جديدة"],
            "outcome": "تم إيقاف التسرب بنجاح تام",
            "lessons_learned": ["استبدال الحلقة في كل صيانة"],
            "warnings": ["تجنب فك الصمام قبل تصريف البخار تمامًا"],
            "keywords": ["غلاية", "بخار", "صمام أمان"],
            "review_notes": "تم التحقق من الخطوات",
        },
    )
    assert edit_res.status_code == 200
    assert edit_res.json()["version"] >= 2

    # Confirm original raw_description is intact
    exp_check = client.get(f"/api/experiences/{exp_id}", headers=exp_headers).json()
    assert unique_phrase in exp_check["raw_description"]

    # 4. Approve the experience
    approve_res = client.post(
        f"/api/experiences/{exp_id}/approve",
        headers=exp_headers,
        json={"notes": "معتمد للاستخدام المؤسسي"},
    )
    assert approve_res.status_code == 200
    assert approve_res.json()["status"] == "approved"
    assert approve_res.json()["extracted_knowledge"]["review_badge"] == "human_approved"

    # 5. Now Employee & Assistant CAN retrieve it with citations!
    ask_after = client.post(
        "/api/assistant/ask",
        headers=emp_headers,
        json={"question": f"ما خطوات إصلاح تسرب {unique_phrase}؟"},
    )
    assert ask_after.status_code == 200
    ans_body = ask_after.json()
    assert ans_body["status"] in {"grounded", "partial"}
    assert any(s["experience_id"] == exp_id for s in ans_body["sources"])


def test_grounded_answer_related_graph_and_antihallucination(client: TestClient):
    emp_headers = _demo_headers(client, "employee")

    # Grounded query on seeded pump failure
    res = client.post(
        "/api/assistant/ask",
        headers=emp_headers,
        json={"question": "كيف تعامل الفريق سابقًا مع تعطل مضخة المياه؟"},
    )
    assert res.status_code == 200
    body = res.json()
    assert body["status"] == "grounded"
    assert len(body["sources"]) >= 1
    assert "مضخة" in body["sources"][0]["title"]

    # Related experiences graph
    pump_id = body["sources"][0]["experience_id"]
    rel_res = client.get(f"/api/knowledge/related/{pump_id}", headers=emp_headers)
    assert rel_res.status_code == 200
    rel_data = rel_res.json()
    assert rel_data["primary"]["id"] == pump_id
    assert len(rel_data["related"]) >= 1

    # Anti-hallucination refusal for completely out-of-scope query
    refusal_res = client.post(
        "/api/assistant/ask",
        headers=emp_headers,
        json={"question": "ما هي خطة التسويق ورواتب المبيعات للربع القادم؟"},
    )
    assert refusal_res.status_code == 200
    ref_body = refusal_res.json()
    assert ref_body["status"] == "insufficient"
    assert ref_body["sources"] == []
    assert "لم نعثر على معرفة موثقة كافية" in ref_body["refusal_message"]


def test_audio_transcription_and_evaluation_benchmark(client: TestClient):
    exp_headers = _demo_headers(client, "expert")

    # Audio transcription in Demo Mode
    fake_wav = b"RIFF0000WAVEfmt " + b"\x00" * 64
    tr_res = client.post(
        "/api/ai/transcribe",
        headers=exp_headers,
        files={"file": ("water_pump_check.wav", fake_wav, "audio/wav")},
        data={"duration_seconds": "12"},
    )
    assert tr_res.status_code == 200
    assert tr_res.json()["is_demo_mode"] is True
    assert len(tr_res.json()["transcript"]) > 10

    # Evaluation Center must show not run initially, then achieve >= 80% when executed
    pre_eval = client.get("/api/evaluation/results", headers=exp_headers).json()
    assert pre_eval["has_run"] is False
    assert pre_eval["accuracy_percent"] is None

    run_eval = client.post("/api/evaluation/run", headers=exp_headers)
    assert run_eval.status_code == 200
    eval_data = run_eval.json()
    assert eval_data["has_run"] is True
    assert eval_data["total_questions"] == 10
    assert eval_data["correct_count"] >= 8
    assert eval_data["accuracy_percent"] >= 80.0

    # Dashboard stats reflect real DB values
    dash = client.get("/api/dashboard/stats", headers=exp_headers).json()
    assert dash["evaluation_has_run"] is True
    assert dash["retrieval_success_rate"] == eval_data["accuracy_percent"]
    assert dash["total_experiences"] >= 11
