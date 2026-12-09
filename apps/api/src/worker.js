import 'dotenv/config';
import {Worker} from 'bullmq';
import Redis from 'ioredis';
import {prisma} from './db.js';
const connection=new Redis(process.env.REDIS_URL||'redis://localhost:6379',{maxRetriesPerRequest:null});
const worker=new Worker('edusphere-jobs',async job=>{
 if(job.name==='notify-due-assignment'){
  const a=await prisma.assignment.findUnique({where:{id:job.data.assignmentId},include:{course:{include:{enrollments:true}}}});
  if(!a)return {skipped:true};
  for(const e of a.course.enrollments)await prisma.notification.create({data:{userId:e.userId,title:'Assignment deadline',body:`${a.title} is due soon.`}});
 }
 return {processed:true};
},{connection});
worker.on('failed',(job,err)=>process.stderr.write(JSON.stringify({event:'job_failed',jobId:job?.id,error:err.message})+'\n'));
process.on('SIGTERM',async()=>{await worker.close();await connection.quit();process.exit(0)});
