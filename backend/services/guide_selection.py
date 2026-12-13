"""Validate the optional, single-question answers from Visable's easy guide.

Never interpret general AskRequest.context as a prompt. These arguments can
narrow what a response claims, but cannot grant access to documents or change
the normal safety, source or model policy.
"""
from __future__ import annotations

from typing import Literal, Optional

from pydantic import BaseModel, ConfigDict, Field, model_validator

from .manual_locator import status_kind
from .status_code_parser import explicit_codes


_BRANCHES = {
    "stay": {"same", "change", "unsure"},
    "work": {"here", "abroad", "unsure"},
    "job": {"switch", "add", "unsure"},
    "papers": {"form", "list", "unsure"},
    "move": set(),
    "unsure": set(),
}


class GuideSelection(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True, frozen=True)
    goal: Literal["stay", "work", "job", "move", "papers", "unsure"]
    branch: str = Field(max_length=10)
    status: Literal["parent", "exact", "unknown", "unset"]
    current: str = Field(max_length=16)
    target: str = Field(max_length=16)
    forOther: bool

    @model_validator(mode="after")
    def validate_answers(self) -> GuideSelection:
        if self.branch and self.branch not in _BRANCHES[self.goal]:
            raise ValueError("Invalid answer for goal")
        if self.target and not status_kind(self.target):
            raise ValueError("Unknown target")
        expected = {"parent": "status", "exact": "substatus"}.get(self.status)
        if (expected and status_kind(self.current) != expected) or (not expected and self.current):
            raise ValueError("Current code and answer do not agree")
        return self

    def clarification(self, question: str, task: Optional[str]) -> Optional[str]:
        """Keep targets and ambiguous selections out of current-status evidence."""
        codes = set(explicit_codes(question))
        if codes - {self.current, self.target}:
            return "guide_conflict"
        if self.target and (self.target != self.current or self.branch == "change"):
            return "guide_change"
        if self.status != "exact" and (
            self.branch in {"same", "change", "here", "switch", "add"} or
            task in {"workplace_change", "extension", "status_change", "activities_outside_status"}
        ):
            return "guide_needs_status"
        return None

    def directive(self) -> str:
        return (
            "\n\n[User-selected categories for this question, not official verification]\n"
            + self.model_dump_json()
            + "\nThe subject is " + ("another person." if self.forOther else "the person seeking guidance.")
            + " Goal means a desired activity, never proof of permission or a particular procedure."
            " Stay=same activity only if branch=same. Job switch/add concerns a workplace."
            " Move concerns an address. Papers concerns forms or a list. Unsure is not a negative answer."
            " Unknown means the person does not know. Unset means not provided."
            " Parent means subtype unknown. Never infer any missing or unconfirmed code."
            " Keep the current status separate from aspirations. Do not repeat answered questions."
            " Explain what can be checked now and what needs official confirmation."
        )


def clarification_text(reason: str, lang: Optional[str]) -> str:
    messages = {
        "guide_conflict": (
            "질문과 선택한 답의 코드가 달라요. 이전 답을 수정하거나 질문에 적힌 코드가 누구의 어떤 자격인지 확인해 주세요.",
            "The question and selected answers mention different codes. Edit the answers or clarify whose status the question refers to.",
        ),
        "guide_change": (
            "희망 자격은 현재 자격과 별개예요. 전환 가능 여부와 개인별 서류는 확정할 수 없어요. "
            "1345에 “지금 하려는 활동에 체류자격 변경이 필요한가요?”라고 물어보세요.",
            "A target code does not identify the current status. Eligibility and personal documents are unconfirmed. "
            "Ask 1345 whether the intended activity requires a change of status.",
        ),
        "guide_needs_status": (
            "세부 유형에 따라 절차와 준비서류가 달라질 수 있어요. 지금은 개인별 서류를 정할 수 없어요. "
            "1345에 “현재 체류자격의 세부 유형과 필요한 절차를 어떻게 확인하나요?”라고 물어보세요.",
            "The procedure and documents may vary by subtype. A personal list cannot yet be confirmed. "
            "Ask 1345 how to check the current subtype and which procedure applies.",
        ),
    }
    return messages[reason][0 if lang == "ko" else 1]
