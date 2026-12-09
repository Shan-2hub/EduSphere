# Operations and demonstration

## First administrator/instructor account
Registration intentionally creates a LEARNER account. Do not hard-code a privileged account. Promote a trusted account only in a controlled local assessment database:
```sql
UPDATE "User" SET role='ADMIN' WHERE email='<your-registered-email>';
```
Use `INSTRUCTOR` or `AUTHOR` for course authoring. This is an operator-controlled bootstrap action; never expose public role assignment at registration.

## Suggested demonstration
1. Register a learner, sign out, sign in.
2. Browse published course catalog and enroll.
3. Complete lessons in sequence; try to skip a lesson to demonstrate server enforcement.
4. Start an assessment attempt and submit answers; exceed max attempts to verify rejection.
5. Submit assignment; grade it using an assessor/instructor account.
6. Complete the course and request certificate; verify server-side eligibility.
7. Promote a separate account to INSTRUCTOR and create a course, topics, lessons, assessment and assignment using documented APIs.
8. Open `/docs` for FastAPI utilities; demonstrate deterministic grading and analytics.
9. Demonstrate AI assistant and approval workflow; disable with `AI_ENABLED=false` and verify normal LMS routes still work.

## API examples
Register:
```bash
curl -X POST http://localhost:4000/api/v1/auth/register -H "Content-Type: application/json" -d '{"name":"Learner One","email":"learner@example.com","password":"a-long-password-123"}'
```
Login:
```bash
curl -X POST http://localhost:4000/api/v1/auth/login -H "Content-Type: application/json" -d '{"email":"learner@example.com","password":"a-long-password-123"}'
```
Create course as instructor/admin:
```bash
curl -X POST http://localhost:4000/api/v1/courses -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" -d '{"title":"Course title","description":"A sufficiently detailed course description.","category":"Technology"}'
```

## Security notes
- Set unique high-entropy JWT secrets before use; `.env.example` values are configuration names/examples, not production secrets.
- Use TLS, secure cookies/refresh token rotation, upload scanning, object storage ACLs, backup encryption and monitoring before public production.
- The default local DB password is development-only and must be replaced outside local assessment.
