# Incident response runbook

## Incorrect grade
Reproduce with the affected assessment and attempt ID. Compare question version, submitted answer map, score calculation and audit events. Preserve original attempt record. Correct only through an authorized regrade process; add a regression test for the exact scoring defect.

## Duplicate attempts
Inspect attempts by learner and assessment. Verify the configured maxAttempts and concurrent request behavior. Contain by preventing new attempts for the affected assessment; reconcile only after audit review. Add an idempotency/transaction regression test.

## Progress desynchronization
Compare Enrollment, LessonProgress and lesson hierarchy. Verify the prior-lesson unlock rule and enrollment ownership. Recalculate completion from authoritative progress rows; never trust browser state.

## Broken video/file access
Check the lesson reference, provider availability, signed URL expiry and object permissions. Disable the affected external media link while retaining text lesson content. Do not publish private storage URLs.

## Incorrect certificate issuance
Check course completion, all lesson progress, enrollment status, certificate row and audit history. Revoke unauthorized certificates and preserve the record. Add eligibility regression tests.

## AI provider/retrieval failure
Disable AI with `AI_ENABLED=false`; core course, enrollment and grading workflows must remain available. Inspect request IDs, provider errors and retrieval scope. Restore deterministic fallback or approved provider configuration. Record impact, root cause, remediation and preventive test.

Incident report fields: timeline, impact, detection, root cause, containment, recovery, verification, preventive action, owner.
