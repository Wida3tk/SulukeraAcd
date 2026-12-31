import '../../student-account-policy.js';
import {emailCampaignInternals} from './email-campaigns.js';
const fail=(message,status=400)=>{throw Object.assign(new Error(message),{status});};
const clean=value=>String(value||'').trim();
const VALID_DAYS=7;
const hash=async token=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token))),b=>b.toString(16).padStart(2,'0')).join('');
const newToken=()=>Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,'0')).join('');
const fullName=student=>[student.firstName,student.midName,student.lastName].map(clean).filter(Boolean).join(' ');
const activationEmail=(student,token)=>({
 subject:'أهلًا بك في سلوكيرا | فعّل حسابك',
 html:emailCampaignInternals.personalTemplate({
  subject:'أهلًا بك في سلوكيرا | فعّل حسابك',
  message:`نسعد بانضمامك إلى سلوكيرا. حسابك في المنصة الأكاديمية جاهز، وبقي أن تختار كلمة المرور الخاصة بك.\n- رقمك الطلابي: ${clean(student.id).toUpperCase()}\nبعد التفعيل يكون الدخول بالرقم الطلابي وكلمة المرور التي اخترتها، ومن حسابك تتابع مقرراتك وجدولك ودرجاتك.\nالرابط خاص بك وصالح لمدة ${VALID_DAYS} أيام، ويُستخدم مرة واحدة فقط.`,
 },clean(student.firstName),{url:'https://acd.sulukera.com/activate.html#'+token,label:'تفعيل الحساب'}),
});
async function activeStudent(read,key){
 const student=await read('students/'+key);
 if(!student)fail('STUDENT_NOT_FOUND',404);
 if(!globalThis.SulukeraStudentAccount.isActive(student))fail('STUDENT_INACTIVE',409);
 if(!/^SUL-\d+$/i.test(clean(student.id)))fail('INVALID_STUDENT');
 return student;
}
async function sendActivation(request,env,auth,ctx){
 if(auth.profile.role!=='admin'||auth.profile.adminProfile&&auth.profile.adminProfile!=='full')fail('FORBIDDEN',403);
 const body=await request.json(),key=clean(body.studentKey);
 if(!/^[\w-]{1,80}$/.test(key))fail('INVALID_STUDENT');
 const student=await activeStudent(path=>ctx.firebaseRead(path,auth.token),key),to=clean(student.email).toLowerCase();
 if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to))fail('STUDENT_EMAIL_MISSING',409);
 const last=await env.DB.prepare('SELECT MAX(created_at) sent_at,MAX(used_at) used_at FROM student_activations WHERE student_key=?').bind(key).first();
 const info={to,name:fullName(student),lastSentAt:last?.sent_at||null,activatedAt:last?.used_at||null};
 if(body.send!==true)return {...info,sent:false,...activationEmail(student,'')};
 if(!env.RESEND_API_KEY||!env.EMAIL_FROM)fail('EMAIL_PROVIDER_NOT_CONFIGURED',503);
 const token=newToken(),tokenHash=await hash(token),now=new Date(),message=activationEmail(student,token);
 await env.DB.prepare('INSERT INTO student_activations (token_hash,student_key,created_by,created_at,expires_at) VALUES (?,?,?,?,?)').bind(tokenHash,key,auth.uid,now.toISOString(),new Date(now.getTime()+VALID_DAYS*86400000).toISOString()).run();
 const response=await fetch('https://api.resend.com/emails',{method:'POST',headers:{Authorization:`Bearer ${env.RESEND_API_KEY}`,'Content-Type':'application/json'},body:JSON.stringify({from:env.EMAIL_FROM,to:[to],...message})}).catch(()=>null);
 if(!response?.ok){await env.DB.prepare('DELETE FROM student_activations WHERE token_hash=?').bind(tokenHash).run();fail('EMAIL_PROVIDER_FAILED',502);}
 // The newest link is the only one that works.
 await env.DB.prepare('DELETE FROM student_activations WHERE student_key=? AND used_at IS NULL AND token_hash<>?').bind(key,tokenHash).run();
 return {...info,sent:true};
}
async function activate(request,env,ctx){
 const body=await request.json().catch(()=>({})),token=clean(body.token),password=body.password;
 if(!/^[a-f0-9]{64}$/.test(token))fail('ACTIVATION_INVALID',404);
 const tokenHash=await hash(token),now=new Date().toISOString();
 const row=await env.DB.prepare('SELECT student_key FROM student_activations WHERE token_hash=? AND used_at IS NULL AND expires_at>?').bind(tokenHash,now).first();
 if(!row)fail('ACTIVATION_INVALID',404);
 const student=await activeStudent(ctx.firebaseAdminRead,row.student_key),username=clean(student.id).toUpperCase();
 if(password===undefined)return {firstName:clean(student.firstName),username};
 if(typeof password!=='string'||password.length<8||password.length>128)fail('INVALID_PASSWORD_REQUEST');
 // Claim the link before changing the password so two requests cannot both use it.
 const claimed=await env.DB.prepare('UPDATE student_activations SET used_at=? WHERE token_hash=? AND used_at IS NULL').bind(now,tokenHash).run();
 if(!claimed.meta?.changes)fail('ACTIVATION_INVALID',404);
 try{await ctx.setPassword(username.toLowerCase(),password);}
 catch(error){await env.DB.prepare('UPDATE student_activations SET used_at=NULL WHERE token_hash=?').bind(tokenHash).run();throw error;}
 return {activated:true,username};
}
export async function handlePublicActivation(request,env,path,ctx){
 return path==='/student-activation'&&request.method==='POST'?activate(request,env,ctx):null;
}
export async function handleAdminActivation(request,env,auth,path,ctx){
 return path==='/admin/student-activation'&&request.method==='POST'?sendActivation(request,env,auth,ctx):null;
}
