from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field
from typing import Optional
from collections import Counter
import csv, io, hashlib, time

app=FastAPI(title="EduSphere Learning Utilities & Analytics",version="1.0.0")
class MCQ(BaseModel):
    question_id:str
    correct_answer:str
    submitted_answer:str
    points:int=Field(default=1,gt=0)
class GradeRequest(BaseModel):
    questions:list[MCQ]=Field(min_length=1)
class RubricItem(BaseModel):
    criterion:str
    score:float=Field(ge=0,le=100)
    weight:float=Field(gt=0,le=100)
class RubricRequest(BaseModel):
    items:list[RubricItem]=Field(min_length=1)
class LearnerProgress(BaseModel):
    learner_id:str
    completed_lessons:int=Field(ge=0)
    total_lessons:int=Field(gt=0)
    assessment_average:float=Field(ge=0,le=100)
    last_activity_days:int=Field(ge=0)
class CohortRequest(BaseModel):
    learners:list[LearnerProgress]
class CertificateData(BaseModel):
    learner_name:str=Field(min_length=1)
    course_title:str=Field(min_length=1)
    completion_date:str
    certificate_id:str
@app.get("/health")
def health(): return {"status":"ok","service":"learning-utilities"}
@app.post("/grading/mcq")
def grade_mcq(x:GradeRequest):
    possible=sum(q.points for q in x.questions)
    earned=sum(q.points for q in x.questions if q.correct_answer==q.submitted_answer)
    return {"earned_points":earned,"possible_points":possible,"score":round(earned/possible*100,2),"correct_count":sum(q.correct_answer==q.submitted_answer for q in x.questions)}
@app.post("/grading/rubric")
def grade_rubric(x:RubricRequest):
    total=sum(i.weight for i in x.items)
    return {"weighted_score":round(sum(i.score*i.weight for i in x.items)/total,2),"criteria_count":len(x.items)}
@app.post("/imports/assignments")
def import_assignments(csv_text:str):
    try:
        reader=csv.DictReader(io.StringIO(csv_text))
        required={"learner_email","assignment_title","submitted_at"}
        if not required.issubset(set(reader.fieldnames or [])): raise ValueError("Required columns: learner_email, assignment_title, submitted_at")
        rows=[];seen=set();errors=[]
        for index,row in enumerate(reader,start=2):
            key=(row["learner_email"].strip().lower(),row["assignment_title"].strip())
            if not all(key) or not row["submitted_at"].strip(): errors.append({"row":index,"error":"Required values are missing"});continue
            if key in seen: errors.append({"row":index,"error":"Duplicate learner/assignment row"});continue
            seen.add(key);rows.append({k:v.strip() for k,v in row.items()})
        return {"accepted":len(rows),"rejected":len(errors),"rows":rows,"errors":errors}
    except (csv.Error,ValueError) as exc: raise HTTPException(400,str(exc))
@app.post("/analytics/cohort")
def cohort(x:CohortRequest):
    if not x.learners:return {"learner_count":0,"completion_rate":0,"average_assessment":0,"at_risk":[]}
    rates=[l.completed_lessons/l.total_lessons*100 for l in x.learners]
    at_risk=[l.learner_id for l,r in zip(x.learners,rates) if r<40 or l.assessment_average<50 or l.last_activity_days>=14]
    return {"learner_count":len(x.learners),"completion_rate":round(sum(rates)/len(rates),2),"average_assessment":round(sum(l.assessment_average for l in x.learners)/len(x.learners),2),"at_risk":at_risk,"rules":{"completion_below_percent":40,"assessment_below_percent":50,"inactive_days":14}}
@app.post("/certificates/prepare")
def prepare_certificate(x:CertificateData):
    fingerprint=hashlib.sha256(f"{x.learner_name}|{x.course_title}|{x.completion_date}|{x.certificate_id}".encode()).hexdigest()
    return {"certificate_data":x.model_dump(),"verification_fingerprint":fingerprint}
@app.post("/benchmarks/grading")
def benchmark():
    sample=[{"correct":"A","answer":"A"},{"correct":"B","answer":"C"},{"correct":"C","answer":"C"}]
    start=time.perf_counter()
    for _ in range(10000): sum(1 for q in sample if q["correct"]==q["answer"])
    return {"iterations":10000,"sample_questions":len(sample),"elapsed_ms":round((time.perf_counter()-start)*1000,3)}
