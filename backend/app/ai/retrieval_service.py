from __future__ import annotations

from dataclasses import dataclass
from typing import List, Optional, Tuple
import uuid

from sqlalchemy.orm import Session, joinedload

from app.ai.embedding_service import EmbeddingService
from app.ai.providers import BaseAIProvider, get_ai_provider
from app.ai.text_utils import cosine_similarity, extract_concepts, lexical_overlap_score
from app.models.entities import (
    Department,
    Experience,
    ExperienceEmbedding,
    ExperienceRelationship,
)


@dataclass
class RetrievedExperience:
    experience: Experience
    similarity_score: float
    vector_score: float
    lexical_score: float
    matched_terms: List[str]
    matched_excerpt: str


class RetrievalService:
    """
    Service D: Retrieves ONLY human-approved experiences using hybrid semantic
    vector similarity + bilingual lexical/concept scoring.
    """

    def __init__(self, provider: Optional[BaseAIProvider] = None):
        self.provider = provider or get_ai_provider()
        self.embedding_service = EmbeddingService(self.provider)

    def retrieve_approved(
        self,
        db: Session,
        query: str,
        top_k: int = 4,
        department_name: Optional[str] = None,
    ) -> List[RetrievedExperience]:
        query_vec = self.embedding_service.embed_text(query)

        q = (
            db.query(Experience)
            .options(
                joinedload(Experience.extracted_knowledge),
                joinedload(Experience.embedding_record),
                joinedload(Experience.department),
            )
            .filter(Experience.status == "approved")
        )
        if department_name:
            q = q.join(Department).filter(Department.name == department_name)

        approved_experiences = q.all()
        if not approved_experiences:
            return []

        scored: List[RetrievedExperience] = []
        for exp in approved_experiences:
            emb_rec: Optional[ExperienceEmbedding] = exp.embedding_record
            if emb_rec is None:
                emb_rec = self.embedding_service.upsert_experience_embedding(
                    db, exp, exp.extracted_knowledge
                )

            vec_score = cosine_similarity(query_vec, emb_rec.embedding)
            lex_score, matched_terms = lexical_overlap_score(query, emb_rec.content_text)

            # Hybrid score: favors semantic concept match + direct lexical grounding
            combined = round(min(1.0, 0.58 * vec_score + 0.42 * lex_score), 4)

            excerpt = (
                exp.extracted_knowledge.problem
                if exp.extracted_knowledge
                else exp.raw_description[:220]
            )
            scored.append(
                RetrievedExperience(
                    experience=exp,
                    similarity_score=combined,
                    vector_score=round(vec_score, 4),
                    lexical_score=round(lex_score, 4),
                    matched_terms=matched_terms,
                    matched_excerpt=excerpt,
                )
            )

        scored.sort(key=lambda r: r.similarity_score, reverse=True)
        return scored[:top_k]

    def sync_relationships_for_experience(
        self,
        db: Session,
        experience: Experience,
        min_score: float = 0.28,
        max_links: int = 3,
    ) -> List[ExperienceRelationship]:
        """Compute and persist real semantic relationships between approved experiences."""
        if experience.status != "approved":
            return []

        if experience.embedding_record is None:
            self.embedding_service.upsert_experience_embedding(
                db, experience, experience.extracted_knowledge
            )

        others = (
            db.query(Experience)
            .options(
                joinedload(Experience.extracted_knowledge),
                joinedload(Experience.embedding_record),
                joinedload(Experience.department),
            )
            .filter(Experience.status == "approved", Experience.id != experience.id)
            .all()
        )

        candidates: List[Tuple[Experience, float]] = []
        src_vec = experience.embedding_record.embedding
        src_text = experience.embedding_record.content_text

        for other in others:
            if other.embedding_record is None:
                self.embedding_service.upsert_experience_embedding(
                    db, other, other.extracted_knowledge
                )
            vec_sim = cosine_similarity(src_vec, other.embedding_record.embedding)
            lex_sim, _ = lexical_overlap_score(src_text[:400], other.embedding_record.content_text)
            same_dept_bonus = 0.08 if other.department_id == experience.department_id else 0.0
            score = round(min(0.98, 0.65 * vec_sim + 0.27 * lex_sim + same_dept_bonus), 3)
            if score >= min_score:
                candidates.append((other, score))

        candidates.sort(key=lambda item: item[1], reverse=True)
        top_candidates = candidates[:max_links]

        # Clear existing outgoing links for clean refresh
        db.query(ExperienceRelationship).filter(
            ExperienceRelationship.source_experience_id == experience.id
        ).delete()

        created: List[ExperienceRelationship] = []
        for other, score in top_candidates:
            similarities, differences = self._compare_experiences(experience, other)
            rel_type = (
                "same_domain_pattern"
                if other.department_id == experience.department_id
                else "cross_domain_dependency"
            )
            rel = ExperienceRelationship(
                source_experience_id=experience.id,
                target_experience_id=other.id,
                similarity_score=score,
                relationship_type=rel_type,
                similarities=similarities,
                differences=differences,
            )
            db.add(rel)
            created.append(rel)

        db.flush()
        return created

    @staticmethod
    def _compare_experiences(
        src: Experience, dst: Experience
    ) -> Tuple[List[str], List[str]]:
        similarities: List[str] = []
        differences: List[str] = []

        if src.department_id == dst.department_id and src.department:
            similarities.append(f"نفس القسم التشغيلي: {src.department.name_ar}")
        elif src.department and dst.department:
            differences.append(
                f"اختلاف القسم: ({src.department.name_ar}) مقابل ({dst.department.name_ar})"
            )

        src_kw = set(src.keywords or [])
        dst_kw = set(dst.keywords or [])
        shared_kw = sorted(src_kw.intersection(dst_kw))
        if shared_kw:
            similarities.append(f"كلمات مفتاحية مشتركة: {', '.join(shared_kw[:4])}")

        src_tools = set(src.tools_used or [])
        dst_tools = set(dst.tools_used or [])
        shared_tools = sorted(src_tools.intersection(dst_tools))
        if shared_tools:
            similarities.append(f"أدوات فحص مشتركة: {', '.join(shared_tools[:3])}")
        elif src_tools and dst_tools:
            differences.append(
                f"اختلاف الأدوات: ({', '.join(list(src_tools)[:2])}) مقابل ({', '.join(list(dst_tools)[:2])})"
            )

        src_concepts = set(extract_concepts(src.raw_description).keys())
        dst_concepts = set(extract_concepts(dst.raw_description).keys())
        if src_concepts.intersection(dst_concepts):
            similarities.append("تشابه في الأعراض أو طبيعة العطل الفني")

        if src.problem_type != dst.problem_type:
            differences.append(
                f"نوع المشكلة: ({src.problem_type}) مقابل ({dst.problem_type})"
            )

        if not similarities:
            similarities.append("نمط تشخيصي متقارب في خطوات العزل والفحص الميداني")
        if not differences:
            differences.append("اختلاف المكون المتأثر وسياق الحادثة الميدانية")

        return similarities, differences

    def get_related_graph(self, db: Session, experience_id: uuid.UUID) -> dict:
        primary = (
            db.query(Experience)
            .options(joinedload(Experience.department), joinedload(Experience.extracted_knowledge))
            .filter(Experience.id == experience_id, Experience.status == "approved")
            .first()
        )
        if not primary:
            return {"primary": None, "related": []}

        rels = (
            db.query(ExperienceRelationship)
            .options(
                joinedload(ExperienceRelationship.target_experience).joinedload(Experience.department),
                joinedload(ExperienceRelationship.source_experience).joinedload(Experience.department),
            )
            .filter(
                (ExperienceRelationship.source_experience_id == experience_id)
                | (ExperienceRelationship.target_experience_id == experience_id)
            )
            .all()
        )

        # Deduplicate symmetric pairs
        seen_ids = set()
        related_items = []
        for r in rels:
            other = (
                r.target_experience
                if r.source_experience_id == experience_id
                else r.source_experience
            )
            if not other or other.status != "approved" or other.id in seen_ids:
                continue
            seen_ids.add(other.id)
            related_items.append(
                {
                    "experience": other,
                    "similarity_score": r.similarity_score,
                    "relationship_type": r.relationship_type,
                    "similarities": r.similarities,
                    "differences": r.differences,
                }
            )
        related_items.sort(key=lambda x: x["similarity_score"], reverse=True)
        return {"primary": primary, "related": related_items}
