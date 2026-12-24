## ADDED Requirements

### Requirement: Persistent audit trail

The system SHALL write `data/output/audit_trail.json` recording two log arrays:
`modifications` (changes applied by deterministic corrections, with before/after) and
`questions` (open review items awaiting human correction). The file SHALL be deterministic
for the same inputs.

#### Scenario: Audit trail written

- **WHEN** the review is generated
- **THEN** `audit_trail.json` contains `modifications` and `questions` arrays

#### Scenario: Deterministic output

- **WHEN** the review is regenerated with identical inputs
- **THEN** the audit trail is byte-identical

### Requirement: Audit trail served by the API

The Express server SHALL expose `/api/audit-trail` returning the audit trail JSON, and
`/api/review` returning the review report; both SHALL return 404 when the file is absent.

#### Scenario: Missing audit trail

- **WHEN** `/api/audit-trail` is requested and the file does not exist
- **THEN** the server returns 404 with an explanatory message