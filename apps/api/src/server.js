import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import {z} from 'zod';
import {Queue} from 'bullmq';
import Redis from 'ioredis';
import {prisma} from './db.js';
import {auth,allow,signToken} from './auth.js';

const app=express();
const redis=new Redis(process.env.REDIS_URL||'redis://localhost:6379',{maxRetriesPerRequest:null});
const jobs=new Queue('edusphere-jobs',{connection:redis});
app.use(helmet());
app.use(cors({origin:(process.env.WEB_ORIGIN||'http://localhost:3003').split(',')}));
app.use(express.json({limit:'2mb'}));
app.use(rateLimit({windowMs:60000,max:120}));
app.use((req,res,next)=>{req.id=crypto.randomUUID();res.setHeader('X-Request-ID',req.id);next()});
const run=fn=>(req,res,next)=>Promise.resolve(fn(req,res,next)).catch(next);
const fail=(res,code,msg)=>res.status(code).json({error:msg});
const courseInclude={topics:{orderBy:{position:'asc'},include:{lessons:{orderBy:{position:'asc'}}}},author:{select:{id:true,name:true}}};

app.get('/api/v1/health',run(async(req,res)=>{await prisma.$queryRaw`SELECT 1`;await redis.ping();res.json({status:'ok',database:'ready',queue:'ready'})}));
app.post('/api/v1/auth/register',run(async(req,res)=>{
 const v=z.object({name:z.string().min(2).max(100),email:z.string().email(),password:z.string().min(12).max(128)}).safeParse(req.body);
 if(!v.success)return fail(res,400,'Enter a valid name, email and password of at least 12 characters');
 const email=v.data.email.toLowerCase();
 if(await prisma.user.findUnique({where:{email}}))return fail(res,409,'An account with this email already exists');
 const user=await prisma.user.create({data:{name:v.data.name,email,passwordHash:await bcrypt.hash(v.data.password,12)}});
 await prisma.notification.create({data:{userId:user.id,title:'Welcome to EduSphere',body:'Your learner account is ready.'}});
 res.status(201).json({user:{id:user.id,name:user.name,email:user.email,role:user.role},token:signToken(user)});
}));
app.post('/api/v1/auth/login',run(async(req,res)=>{
 const v=z.object({email:z.string().email(),password:z.string().min(1)}).safeParse(req.body);
 if(!v.success)return fail(res,400,'Valid email and password are required');
 const user=await prisma.user.findUnique({where:{email:v.data.email.toLowerCase()}});
 if(!user||!user.active||!(await bcrypt.compare(v.data.password,user.passwordHash)))return fail(res,401,'Invalid email or password');
 res.json({user:{id:user.id,name:user.name,email:user.email,role:user.role},token:signToken(user)});
}));
app.get('/api/v1/me',auth,run(async(req,res)=>{const u=await prisma.user.findUnique({where:{id:req.user.sub},select:{id:true,name:true,email:true,role:true}});res.json(u)}));
app.post('/api/v1/auth/logout',auth,(_req,res)=>res.json({message:'Session ended. Remove the access token from the client.'}));

app.get('/api/v1/courses',run(async(req,res)=>{
 const page=Math.max(1,Number(req.query.page)||1),limit=Math.min(50,Math.max(1,Number(req.query.limit)||12));
 const where={status:'PUBLISHED',...(req.query.q?{OR:[{title:{contains:String(req.query.q),mode:'insensitive'}},{description:{contains:String(req.query.q),mode:'insensitive'}}]}:{}),...(req.query.category?{category:String(req.query.category)}:{})};
 const [data,total]=await prisma.$transaction([prisma.course.findMany({where,include:courseInclude,skip:(page-1)*limit,take:limit,orderBy:{createdAt:'desc'}}),prisma.course.count({where})]);
 res.json({data,total,page,limit});
}));
app.get('/api/v1/courses/:id',run(async(req,res)=>{const c=await prisma.course.findFirst({where:{id:req.params.id,status:'PUBLISHED'},include:courseInclude});if(!c)return fail(res,404,'Course not found');res.json(c)}));
app.get('/api/v1/author/courses',auth,allow('INSTRUCTOR','AUTHOR','ADMIN'),run(async(req,res)=>{const where=req.user.role==='ADMIN'?{}:{authorId:req.user.sub};const courses=await prisma.course.findMany({where,include:courseInclude,orderBy:{updatedAt:'desc'}});res.json(courses)}));
app.get('/api/v1/author/courses/:id',auth,allow('INSTRUCTOR','AUTHOR','ADMIN'),run(async(req,res)=>{const course=await prisma.course.findUnique({where:{id:req.params.id},include:courseInclude});if(!course)return fail(res,404,'Course not found');if(course.authorId!==req.user.sub&&req.user.role!=='ADMIN')return fail(res,403,'You do not own this course');res.json(course)}));
app.post('/api/v1/courses',auth,allow('INSTRUCTOR','AUTHOR','ADMIN'),run(async(req,res)=>{
 const v=z.object({title:z.string().min(3).max(160),description:z.string().min(10),category:z.string().min(2)}).safeParse(req.body);
 if(!v.success)return fail(res,400,'Title, description and category are required');
 const c=await prisma.course.create({data:{...v.data,authorId:req.user.sub},include:courseInclude});res.status(201).json(c);
}));
app.patch('/api/v1/courses/:id',auth,allow('INSTRUCTOR','AUTHOR','ADMIN'),run(async(req,res)=>{
 const c=await prisma.course.findUnique({where:{id:req.params.id}});
 if(!c)return fail(res,404,'Course not found');
 if(c.authorId!==req.user.sub&&req.user.role!=='ADMIN')return fail(res,403,'You do not own this course');
 const v=z.object({title:z.string().min(3).optional(),description:z.string().min(10).optional(),category:z.string().min(2).optional(),status:z.enum(['DRAFT','REVIEW','PUBLISHED','ARCHIVED']).optional()}).safeParse(req.body);
 if(!v.success)return fail(res,400,'Invalid course update');
 const updated=await prisma.course.update({where:{id:c.id},data:v.data,include:courseInclude});
 await prisma.auditEvent.create({data:{actorId:req.user.sub,action:'COURSE_UPDATED',resourceType:'Course',resourceId:c.id,requestId:req.id}});
 res.json(updated);
}));
app.post('/api/v1/courses/:id/topics',auth,allow('INSTRUCTOR','AUTHOR','ADMIN'),run(async(req,res)=>{
 const c=await prisma.course.findUnique({where:{id:req.params.id}});
 if(!c)return fail(res,404,'Course not found');if(c.authorId!==req.user.sub&&req.user.role!=='ADMIN')return fail(res,403,'Not course author');
 const v=z.object({title:z.string().min(2),position:z.number().int().positive()}).safeParse(req.body);if(!v.success)return fail(res,400,'Invalid topic');
 res.status(201).json(await prisma.topic.create({data:{...v.data,courseId:c.id}}));
}));
app.post('/api/v1/topics/:id/lessons',auth,allow('INSTRUCTOR','AUTHOR','ADMIN'),run(async(req,res)=>{
 const t=await prisma.topic.findUnique({where:{id:req.params.id},include:{course:true}});
 if(!t)return fail(res,404,'Topic not found');if(t.course.authorId!==req.user.sub&&req.user.role!=='ADMIN')return fail(res,403,'Not course author');
 const v=z.object({title:z.string().min(2),content:z.string().min(1),position:z.number().int().positive(),durationMinutes:z.number().int().min(0).default(0),videoUrl:z.string().url().optional(),fileUrl:z.string().url().optional()}).safeParse(req.body);
 if(!v.success)return fail(res,400,'Invalid lesson');
 res.status(201).json(await prisma.lesson.create({data:{...v.data,topicId:t.id}}));
}));
app.post('/api/v1/courses/:id/enroll',auth,allow('LEARNER'),run(async(req,res)=>{
 const course=await prisma.course.findFirst({where:{id:req.params.id,status:'PUBLISHED'},include:{prerequisites:{include:{prerequisite:{include:{enrollments:{where:{userId:req.user.sub,status:'COMPLETED'}}}}}}}});
 if(!course)return fail(res,404,'Published course not found');
 if(course.prerequisites.some(p=>!p.prerequisite.enrollments.length))return fail(res,409,'Complete prerequisite courses before enrolling');
 const enrollment=await prisma.enrollment.upsert({where:{userId_courseId:{userId:req.user.sub,courseId:course.id}},create:{userId:req.user.sub,courseId:course.id},update:{status:'ACTIVE'}});
 res.status(201).json(enrollment);
}));
app.get('/api/v1/my/enrollments',auth,run(async(req,res)=>{const rows=await prisma.enrollment.findMany({where:{userId:req.user.sub},include:{course:{include:courseInclude},progress:true},orderBy:{enrolledAt:'desc'}});res.json(rows)}));
app.post('/api/v1/lessons/:id/complete',auth,allow('LEARNER'),run(async(req,res)=>{
 const lesson=await prisma.lesson.findUnique({where:{id:req.params.id},include:{topic:{include:{course:{include:{topics:{include:{lessons:true}}}}}}}});
 if(!lesson)return fail(res,404,'Lesson not found');
 const enrollment=await prisma.enrollment.findUnique({where:{userId_courseId:{userId:req.user.sub,courseId:lesson.topic.courseId}}});
 if(!enrollment||enrollment.status!=='ACTIVE')return fail(res,403,'Active course enrollment required');
 const allLessons=lesson.topic.course.topics.flatMap(t=>t.lessons).sort((a,b)=>a.position-b.position);
 const index=allLessons.findIndex(l=>l.id===lesson.id);
 if(index>0){const prior=await prisma.lessonProgress.findUnique({where:{enrollmentId_lessonId:{enrollmentId:enrollment.id,lessonId:allLessons[index-1].id}}});if(!prior?.completed)return fail(res,409,'Complete the previous lesson first');}
 const progress=await prisma.lessonProgress.upsert({where:{enrollmentId_lessonId:{enrollmentId:enrollment.id,lessonId:lesson.id}},create:{enrollmentId:enrollment.id,lessonId:lesson.id,completed:true,completedAt:new Date()},update:{completed:true,completedAt:new Date()}});
 const count=await prisma.lessonProgress.count({where:{enrollmentId:enrollment.id,completed:true}});
 if(count===allLessons.length&&allLessons.length){await prisma.enrollment.update({where:{id:enrollment.id},data:{status:'COMPLETED',completedAt:new Date()}});}
 res.json(progress);
}));

app.post('/api/v1/courses/:id/assessments',auth,allow('INSTRUCTOR','AUTHOR','ADMIN'),run(async(req,res)=>{
 const c=await prisma.course.findUnique({where:{id:req.params.id}});if(!c)return fail(res,404,'Course not found');if(c.authorId!==req.user.sub&&req.user.role!=='ADMIN')return fail(res,403,'Not course author');
 const v=z.object({title:z.string().min(2),description:z.string(),maxAttempts:z.number().int().min(1).max(20),passMark:z.number().int().min(0).max(100),questions:z.array(z.object({prompt:z.string().min(2),options:z.array(z.string()).min(2),correctAnswer:z.string(),points:z.number().int().positive()})).min(1)}).safeParse(req.body);
 if(!v.success)return fail(res,400,'Invalid assessment definition');
 for(const q of v.data.questions)if(!q.options.includes(q.correctAnswer))return fail(res,400,'Each correct answer must be one of its options');
 const a=await prisma.assessment.create({data:{title:v.data.title,description:v.data.description,maxAttempts:v.data.maxAttempts,passMark:v.data.passMark,courseId:c.id,questions:{create:v.data.questions.map(q=>({...q,options:q.options}))}},include:{questions:{select:{id:true,prompt:true,options:true,points:true}}}});
 res.status(201).json(a);
}));
app.get('/api/v1/courses/:id/assessments',auth,run(async(req,res)=>{
 const enrolled=await prisma.enrollment.findUnique({where:{userId_courseId:{userId:req.user.sub,courseId:req.params.id}}});
 if(!enrolled&& !['INSTRUCTOR','AUTHOR','ADMIN','ASSESSOR'].includes(req.user.role))return fail(res,403,'Enrollment required');
 res.json(await prisma.assessment.findMany({where:{courseId:req.params.id},include:{questions:{select:{id:true,prompt:true,options:true,points:true}}}}));
}));
app.post('/api/v1/assessments/:id/attempts',auth,allow('LEARNER'),run(async(req,res)=>{
 const a=await prisma.assessment.findUnique({where:{id:req.params.id},include:{course:true}});
 if(!a)return fail(res,404,'Assessment not found');
 const enrollment=await prisma.enrollment.findUnique({where:{userId_courseId:{userId:req.user.sub,courseId:a.courseId}}});
 if(!enrollment||enrollment.status!=='ACTIVE')return fail(res,403,'Active enrollment required');
 if(a.dueAt&&a.dueAt<new Date())return fail(res,409,'Assessment deadline has passed');
 const count=await prisma.attempt.count({where:{assessmentId:a.id,userId:req.user.sub}});
 if(count>=a.maxAttempts)return fail(res,409,'Maximum attempts reached');
 const attempt=await prisma.attempt.create({data:{assessmentId:a.id,userId:req.user.sub}});
 res.status(201).json(attempt);
}));
app.post('/api/v1/attempts/:id/submit',auth,allow('LEARNER'),run(async(req,res)=>{
 const attempt=await prisma.attempt.findUnique({where:{id:req.params.id},include:{assessment:{include:{questions:true}}}});
 if(!attempt)return fail(res,404,'Attempt not found');if(attempt.userId!==req.user.sub)return fail(res,403,'Attempt belongs to another learner');if(attempt.status!=='IN_PROGRESS')return fail(res,409,'Attempt already submitted');
 const v=z.object({answers:z.record(z.string())}).safeParse(req.body);if(!v.success)return fail(res,400,'Answers must be supplied as question ID to option mapping');
 const total=attempt.assessment.questions.reduce((n,q)=>n+q.points,0);
 const earned=attempt.assessment.questions.reduce((n,q)=>n+(v.data.answers[q.id]===q.correctAnswer?q.points:0),0);
 const score=total?Math.round(earned/total*100):0;
 const updated=await prisma.attempt.updateMany({where:{id:attempt.id,status:'IN_PROGRESS',userId:req.user.sub},data:{answers:v.data.answers,score,status:'GRADED',submittedAt:new Date(),gradedAt:new Date()}});
 if(!updated.count)return fail(res,409,'Attempt was already submitted');
 const result=await prisma.attempt.findUnique({where:{id:attempt.id},select:{id:true,status:true,score:true,submittedAt:true}});
 await prisma.notification.create({data:{userId:req.user.sub,title:'Assessment graded',body:`Your assessment score is ${score}%.`}});
 res.json({...result,passed:score>=attempt.assessment.passMark,passMark:attempt.assessment.passMark});
}));
app.get('/api/v1/courses/:id/assignments',auth,run(async(req,res)=>{const course=await prisma.course.findUnique({where:{id:req.params.id}});if(!course)return fail(res,404,'Course not found');const enrolled=await prisma.enrollment.findUnique({where:{userId_courseId:{userId:req.user.sub,courseId:course.id}}});if(!enrolled&&!['INSTRUCTOR','AUTHOR','ADMIN','ASSESSOR'].includes(req.user.role))return fail(res,403,'Enrollment required');if(['INSTRUCTOR','AUTHOR'].includes(req.user.role)&&course.authorId!==req.user.sub)return fail(res,403,'Not course author');const rows=await prisma.assignment.findMany({where:{courseId:course.id},orderBy:{dueAt:'asc'}});res.json(rows)}));
app.post('/api/v1/courses/:id/assignments',auth,allow('INSTRUCTOR','AUTHOR','ADMIN'),run(async(req,res)=>{
 const c=await prisma.course.findUnique({where:{id:req.params.id}});if(!c)return fail(res,404,'Course not found');if(c.authorId!==req.user.sub&&req.user.role!=='ADMIN')return fail(res,403,'Not course author');
 const v=z.object({title:z.string().min(2),instructions:z.string().min(5),dueAt:z.string().datetime().optional()}).safeParse(req.body);if(!v.success)return fail(res,400,'Invalid assignment');
 res.status(201).json(await prisma.assignment.create({data:{...v.data,dueAt:v.data.dueAt?new Date(v.data.dueAt):null,courseId:c.id}}));
}));
app.post('/api/v1/assignments/:id/submissions',auth,allow('LEARNER'),run(async(req,res)=>{
 const a=await prisma.assignment.findUnique({where:{id:req.params.id}});
 if(!a)return fail(res,404,'Assignment not found');
 const e=await prisma.enrollment.findUnique({where:{userId_courseId:{userId:req.user.sub,courseId:a.courseId}}});
 if(!e||e.status!=='ACTIVE')return fail(res,403,'Active enrollment required');
 if(a.dueAt&&a.dueAt<new Date())return fail(res,409,'Assignment deadline has passed');
 const v=z.object({content:z.string().min(1).max(50000),fileUrl:z.string().url().optional()}).safeParse(req.body);if(!v.success)return fail(res,400,'Submission content is required');
 const s=await prisma.submission.upsert({where:{assignmentId_userId:{assignmentId:a.id,userId:req.user.sub}},create:{assignmentId:a.id,userId:req.user.sub,...v.data},update:{...v.data,status:'SUBMITTED',grade:null,feedback:null,submittedAt:new Date()}});
 res.status(201).json(s);
}));
app.patch('/api/v1/submissions/:id/grade',auth,allow('ASSESSOR','INSTRUCTOR','ADMIN'),run(async(req,res)=>{
 const s=await prisma.submission.findUnique({where:{id:req.params.id},include:{assignment:{include:{course:true}}}});
 if(!s)return fail(res,404,'Submission not found');if(req.user.role==='INSTRUCTOR'&&s.assignment.course.authorId!==req.user.sub)return fail(res,403,'Not course instructor');
 const v=z.object({grade:z.number().min(0).max(100),feedback:z.string().max(10000)}).safeParse(req.body);if(!v.success)return fail(res,400,'Grade must be 0–100 and feedback is required');
 const updated=await prisma.submission.update({where:{id:s.id},data:{grade:v.data.grade,feedback:v.data.feedback,status:'GRADED',gradedAt:new Date()}});
 await prisma.notification.create({data:{userId:s.userId,title:'Assignment graded',body:`Your assignment received ${v.data.grade}%. ${v.data.feedback}`}});
 res.json(updated);
}));
app.get('/api/v1/my/submissions',auth,run(async(req,res)=>res.json(await prisma.submission.findMany({where:{userId:req.user.sub},include:{assignment:true}}))));
app.post('/api/v1/courses/:id/certificates',auth,allow('LEARNER'),run(async(req,res)=>{
 const enrollment=await prisma.enrollment.findUnique({where:{userId_courseId:{userId:req.user.sub,courseId:req.params.id}},include:{progress:true,course:{include:{topics:{include:{lessons:true}}}}}});
 if(!enrollment||enrollment.status!=='COMPLETED')return fail(res,403,'Course must be completed before certificate issue');
 const lessons=enrollment.course.topics.flatMap(t=>t.lessons);
 const done=enrollment.progress.filter(p=>p.completed).length;
 if(!lessons.length||done!==lessons.length)return fail(res,409,'All lessons must be completed');
 const certificate=await prisma.certificate.upsert({where:{userId_courseId:{userId:req.user.sub,courseId:req.params.id}},create:{userId:req.user.sub,courseId:req.params.id},update:{}});
 res.status(201).json(certificate);
}));
app.get('/api/v1/my/certificates',auth,run(async(req,res)=>res.json(await prisma.certificate.findMany({where:{userId:req.user.sub,status:'ISSUED'},include:{course:{select:{title:true}}}}))));
app.get('/api/v1/notifications',auth,run(async(req,res)=>res.json(await prisma.notification.findMany({where:{userId:req.user.sub},orderBy:{createdAt:'desc'},take:100}))));
app.patch('/api/v1/notifications/:id/read',auth,run(async(req,res)=>{const n=await prisma.notification.findFirst({where:{id:req.params.id,userId:req.user.sub}});if(!n)return fail(res,404,'Notification not found');res.json(await prisma.notification.update({where:{id:n.id},data:{readAt:new Date()}}));}));
app.get('/api/v1/admin/analytics',auth,allow('ADMIN','INSTRUCTOR','AUTHOR'),run(async(req,res)=>{
 const owned=req.user.role==='ADMIN'?{}:{authorId:req.user.sub};
 const [courses,learners,enrollments,completed,attempts,submissions]=await Promise.all([
  prisma.course.count({where:owned}),prisma.user.count({where:{role:'LEARNER'}}),
  prisma.enrollment.count({where:{course:owned}}),prisma.enrollment.count({where:{status:'COMPLETED',course:owned}}),
  prisma.attempt.count(),prisma.submission.count()
 ]);
 res.json({courses,learners,enrollments,completedEnrollments:completed,completionRate:enrollments?Math.round(completed/enrollments*100):0,attempts,submissions});
}));
app.post('/api/v1/ai/assistant',auth,run(async(req,res)=>{
 if(process.env.AI_ENABLED==='false')return fail(res,503,'AI assistant is disabled');
 const v=z.object({question:z.string().min(3).max(2000),courseId:z.string().optional()}).safeParse(req.body);if(!v.success)return fail(res,400,'Question must contain 3–2000 characters');
 let evidence=[];
 if(v.data.courseId){
  const e=await prisma.enrollment.findUnique({where:{userId_courseId:{userId:req.user.sub,courseId:v.data.courseId}},include:{course:{include:{topics:{include:{lessons:true}}}}}});
  if(!e&&!['INSTRUCTOR','AUTHOR','ADMIN'].includes(req.user.role))return fail(res,403,'You cannot access this course content');
  if(e)evidence=e.course.topics.flatMap(t=>t.lessons).map(l=>({title:l.title,content:l.content.slice(0,1000)}));
 }
 const answer=evidence.length?`Based on the course material, review: ${evidence.map(x=>x.title).join(', ')}. ${evidence[0].content.slice(0,500)}`:'I can help organize your learning. No course records were supplied for this question, so this is a general suggestion: break the topic into learning objectives, study the lesson, and test your understanding.';
 res.json({answer,provider:'deterministic-local',promptVersion:'edusphere-assistant-v1',evidence:evidence.map(x=>({title:x.title})),requestId:req.id,disclaimer:'Suggestions are not verified facts unless supported by listed course material.'});
}));
app.post('/api/v1/ai/knowledge',auth,allow('INSTRUCTOR','AUTHOR','ADMIN'),run(async(req,res)=>{
 const v=z.object({sourceType:z.string().min(2),sourceId:z.string().min(1),content:z.string().min(20),accessRole:z.enum(['LEARNER','INSTRUCTOR','AUTHOR','ASSESSOR','ADMIN'])}).safeParse(req.body);
 if(!v.success)return fail(res,400,'Invalid knowledge source');
 const chunk=await prisma.knowledgeChunk.create({data:{tenantId:'default',ownerId:req.user.sub,accessRole:v.data.accessRole,sourceType:v.data.sourceType,sourceId:v.data.sourceId,content:v.data.content,embeddingVersion:'lexical-v1'}});
 res.status(201).json({id:chunk.id,embeddingVersion:chunk.embeddingVersion});
}));
app.post('/api/v1/ai/retrieve',auth,run(async(req,res)=>{
 const v=z.object({query:z.string().min(2)}).safeParse(req.body);if(!v.success)return fail(res,400,'Query required');
 const allowed=await prisma.knowledgeChunk.findMany({where:{tenantId:'default',revokedAt:null,OR:[{accessRole:req.user.role},{ownerId:req.user.sub},{accessRole:'LEARNER'}]},take:100});
 const terms=v.data.query.toLowerCase().split(/\W+/).filter(Boolean);
 const results=allowed.map(c=>({...c,score:terms.filter(t=>c.content.toLowerCase().includes(t)).length})).filter(c=>c.score>0).sort((a,b)=>b.score-a.score).slice(0,5);
 res.json({results:results.map(({id,sourceType,sourceId,content,score})=>({id,sourceType,sourceId,content,score})),method:'deterministic-lexical-v1'});
}));
app.post('/api/v1/ai/agent/plan',auth,run(async(req,res)=>{
 const v=z.object({task:z.enum(['summarize_progress','prepare_course_outline']),courseId:z.string()}).safeParse(req.body);if(!v.success)return fail(res,400,'Unsupported task');
 const course=await prisma.course.findUnique({where:{id:v.data.courseId},include:{topics:{include:{lessons:true}}}});
 if(!course)return fail(res,404,'Course not found');
 if(req.user.role==='LEARNER'){const e=await prisma.enrollment.findUnique({where:{userId_courseId:{userId:req.user.sub,courseId:course.id}}});if(!e)return fail(res,403,'Enrollment required');}
 res.json({workflowId:crypto.randomUUID(),state:'AWAITING_APPROVAL',task:v.data.task,proposedAction:'Generate a course outline/progress summary for review',steps:['authorize','read_course_records','prepare_draft','human_approval','complete'],evidence:{courseId:course.id,title:course.title,topicCount:course.topics.length},requiresHumanApproval:true});
}));
app.post('/api/v1/ai/agent/approve',auth,allow('INSTRUCTOR','AUTHOR','ADMIN'),run(async(req,res)=>{
 const v=z.object({workflowId:z.string().uuid(),approved:z.boolean(),reason:z.string().max(500).optional()}).safeParse(req.body);if(!v.success)return fail(res,400,'Invalid approval decision');
 await prisma.auditEvent.create({data:{actorId:req.user.sub,action:v.data.approved?'AI_WORKFLOW_APPROVED':'AI_WORKFLOW_REJECTED',resourceType:'AIWorkflow',resourceId:v.data.workflowId,metadata:{reason:v.data.reason||''},requestId:req.id}});
 res.json({workflowId:v.data.workflowId,state:v.data.approved?'APPROVED':'REJECTED',approvedBy:req.user.sub});
}));
app.use((err,req,res,_next)=>{console.error('API REQUEST FAILED',{requestId:req.id,method:req.method,path:req.originalUrl,errorName:err.name,errorCode:err.code,message:err.message,stack:err.stack});const code=err.code==='P2002'?409:500;res.status(code).json({error:code===409?'A conflicting record already exists':'Internal server error',requestId:req.id});});
const port = Number(process.env.PORT || process.env.API_PORT || 4000);

const server = app.listen(port, '0.0.0.0', () => {
  process.stdout.write(`EduSphere API listening on ${port}\n`);
});
async function shutdown(){server.close();await jobs.close();await redis.quit();await prisma.$disconnect();process.exit(0);}
process.on('SIGTERM',shutdown);process.on('SIGINT',shutdown);
