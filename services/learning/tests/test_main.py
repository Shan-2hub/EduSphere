from fastapi.testclient import TestClient
from app.main import app
client=TestClient(app)
def test_health(): assert client.get('/health').json()['status']=='ok'
def test_mcq_grade():
    r=client.post('/grading/mcq',json={'questions':[{'question_id':'q1','correct_answer':'A','submitted_answer':'A','points':2},{'question_id':'q2','correct_answer':'B','submitted_answer':'A','points':1}]})
    assert r.status_code==200 and r.json()['score']==66.67
def test_rubric_weighted():
    r=client.post('/grading/rubric',json={'items':[{'criterion':'content','score':80,'weight':2},{'criterion':'clarity','score':60,'weight':1}]})
    assert r.json()['weighted_score']==73.33
def test_at_risk_rule():
    r=client.post('/analytics/cohort',json={'learners':[{'learner_id':'l1','completed_lessons':1,'total_lessons':10,'assessment_average':30,'last_activity_days':20}]})
    assert r.json()['at_risk']==['l1']
def test_invalid_rubric_rejected():
    r=client.post('/grading/rubric',json={'items':[{'criterion':'x','score':120,'weight':1}]})
    assert r.status_code==422
def test_csv_duplicate_rejected():
    csv='learner_email,assignment_title,submitted_at\na@b.com,Essay,2026-01-01\na@b.com,Essay,2026-01-02'
    r=client.post('/imports/assignments',params={'csv_text':csv})
    assert r.json()['accepted']==1 and r.json()['rejected']==1
