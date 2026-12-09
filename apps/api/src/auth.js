import jwt from 'jsonwebtoken';
export function signToken(user) {
  if (!process.env.JWT_SECRET) throw new Error('JWT_SECRET is required');
  return jwt.sign({sub:user.id, role:user.role, email:user.email}, process.env.JWT_SECRET, {expiresIn:'20m', issuer:'edusphere'});
}
export function auth(req,res,next) {
  const token=(req.headers.authorization||'').replace(/^Bearer\s+/i,'');
  if(!token) return res.status(401).json({error:'Authentication required',requestId:req.id});
  try { req.user=jwt.verify(token,process.env.JWT_SECRET,{issuer:'edusphere'}); next(); }
  catch { return res.status(401).json({error:'Invalid or expired session',requestId:req.id}); }
}
export const allow=(...roles)=>(req,res,next)=>roles.includes(req.user.role)?next():res.status(403).json({error:'Insufficient permissions',requestId:req.id});
