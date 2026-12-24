"""Data quality audit for exported BaseFerRhin site data.

The audit is **read-only by default**: it detects and reports quality
findings without touching the data. Safe corrections (currently the
``source_references`` absolute-path cleanup) are applied only with the
``--fix`` flag and never fabricate, impute or guess missing values.
"""

from .audit import AuditResult, Finding, audit_sites
from .report import build_report_dict, render_markdown, write_reports

__all__ = [
    "AuditResult",
    "Finding",
    "audit_sites",
    "build_report_dict",
    "render_markdown",
    "write_reports",
]