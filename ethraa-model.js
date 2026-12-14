/* Ethraa (graduates' membership): pure rules shared by the student portal, administration and the Worker. */
(function(root){
  const KINDS=['announcement','exam','card','session','resource','roadmap'];
  const BOX_DAYS=[0,1,3,7,14,30];
  const DAY=864e5;
  const riyadhDay=(now=Date.now())=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Riyadh'}).format(new Date(now));
  const https=value=>{try{return new URL(String(value||'')).protocol==='https:';}catch{return false;}};
  const text=(value,max)=>String(value??'').trim().slice(0,max);

  const CARD_RESULTS=['again','good','easy'];
  // Leitner boxes: "again" returns the card later today, "good" moves it up one box, "easy" two.
  function nextCard(prev,result,now=Date.now()){
    const last=BOX_DAYS.length-1,current=Number(prev?.box)||0;
    const box=result==='again'?1:Math.min(current+(result==='easy'?2:1),last);
    const due=result==='again'?now+10*60e3:now+BOX_DAYS[box]*DAY;
    return {status:result==='again'?'review':'known',box,next_review_at:new Date(due).toISOString(),reviews:(Number(prev?.reviews)||0)+1};
  }
  const isDue=(progress,now=Date.now())=>!progress?.next_review_at||Date.parse(progress.next_review_at)<=now;
  const mastered=progress=>(Number(progress?.box)||0)>=3;

  function score(questions,answers){
    const domains={},review=[];let correct=0;
    (questions||[]).forEach((question,index)=>{
      const chosen=Number.isInteger(answers?.[index])?answers[index]:null,right=chosen===question.answer,domain=question.domain||'عام';
      if(right)correct++;
      domains[domain]=domains[domain]||{correct:0,total:0};domains[domain].total++;if(right)domains[domain].correct++;
      review.push({chosen,answer:question.answer,correct:right,explain:question.explain||''});
    });
    const total=(questions||[]).length;
    return {correct,total,percent:total?Math.round(correct/total*100):0,domains,review};
  }

  // Readiness: recent mock-exam average weighs most, then mastered cards, then watched sessions.
  function readiness({examPercents=[],cardsMastered=0,cardTotal=0,sessionsDone=0,sessionTotal=0}={}){
    const recent=examPercents.slice(-3),parts=[];
    if(recent.length)parts.push([recent.reduce((a,b)=>a+b,0)/recent.length,0.6]);
    if(cardTotal)parts.push([cardsMastered/cardTotal*100,0.25]);
    if(sessionTotal)parts.push([sessionsDone/sessionTotal*100,0.15]);
    const weight=parts.reduce((sum,[,w])=>sum+w,0);
    return weight?Math.round(parts.reduce((sum,[value,w])=>sum+value*w,0)/weight):0;
  }
  const READY_TARGET=85;
  const LEVELS=[[0,'مبتدئ'],[150,'مثابر'],[400,'متمكّن'],[800,'متقدّم'],[1400,'خبير'],[2200,'جاهز للرخصة']];
  // Points reward steady practice more than one-off bursts.
  function points({activeDays=0,exams=0,mastered=0,done=0,dailyCorrect=0}={}){return activeDays*10+exams*30+mastered*5+done*5+dailyCorrect*5;}
  function level(value){
    let index=0;LEVELS.forEach(([min],i)=>{if(value>=min)index=i;});
    const next=LEVELS[index+1];
    return {index:index+1,name:LEVELS[index][1],points:value,from:LEVELS[index][0],to:next?next[0]:null,nextName:next?next[1]:null};
  }
  function daysUntil(date,now=Date.now()){
    if(!/^\d{4}-\d{2}-\d{2}$/.test(String(date||'')))return null;
    return Math.round((Date.parse(date+'T00:00:00Z')-Date.parse(riyadhDay(now)+'T00:00:00Z'))/DAY);
  }
  // Per-question correct rate across attempts; rows = [{answers:[..]}], questions = exam questions.
  function questionStats(questions,attempts){
    return (questions||[]).map((q,index)=>{const seen=(attempts||[]).filter(a=>a.answers?.[index]!==undefined);const right=seen.filter(a=>a.answers[index]===q.answer).length;return {index,q:q.q,domain:q.domain||'عام',seen:seen.length,rate:seen.length?Math.round(right/seen.length*100):null};});
  }
  const readinessLabel=value=>value>=85?'جاهز للاختبار':value>=70?'قريب جدًا':value>=50?'في الطريق الصحيح':'بداية الرحلة';

  // Consecutive Riyadh days with activity, ending today or yesterday.
  function streak(days,now=Date.now()){
    const set=new Set(days||[]);let count=0,cursor=now;
    if(!set.has(riyadhDay(cursor)))cursor-=DAY;
    while(set.has(riyadhDay(cursor))){count++;cursor-=DAY;}
    return count;
  }

  function hash(value){let h=2166136261;for(const ch of String(value)){h^=ch.codePointAt(0);h=Math.imul(h,16777619);}return h>>>0;}
  // Same question for the same student all day; pool = [{itemId,index,question}].
  function dailyPick(pool,studentKey,day){return pool?.length?pool[hash(studentKey+'|'+day)%pool.length]:null;}

  /* Paste format, blocks separated by an empty line:
     نص السؤال
     أ) خيار
     *ب) الخيار الصحيح
     التفسير: ...
     المجال: ...            */
  function parseQuestions(raw){
    const questions=[],errors=[];
    String(raw||'').replace(/\r/g,'').split(/\n\s*\n/).map(block=>block.trim()).filter(Boolean).forEach((block,blockIndex)=>{
      const lines=block.split('\n').map(line=>line.trim()).filter(Boolean),question={q:'',options:[],answer:-1,explain:'',domain:''};
      for(const line of lines){
        const option=line.match(/^(\*)?\s*([A-Za-zأ-ي0-9])\s*[)\-.:]\s*(.+)$/);
        const meta=line.match(/^(التفسير|الشرح|explanation|المجال|domain)\s*[:：]\s*(.+)$/i);
        if(meta){if(/المجال|domain/i.test(meta[1]))question.domain=meta[2];else question.explain=meta[2];}
        else if(option&&question.q){if(option[1])question.answer=question.options.length;question.options.push(option[3]);}
        else question.q=question.q?question.q+' '+line:line;
      }
      if(question.options.length<2||question.answer<0)errors.push(blockIndex+1);else questions.push(question);
    });
    return {questions,errors};
  }

  function validateItem(input){
    const kind=String(input?.kind||''),data=input?.data||{},fail=code=>({error:code});
    if(!KINDS.includes(kind))return fail('INVALID_KIND');
    const publishAt=input.publishAt?new Date(input.publishAt):null;
    if(publishAt&&isNaN(publishAt))return fail('INVALID_PUBLISH_AT');
    const item={kind,title:text(input.title,160),body:text(input.body,8000),published:input.published?1:0,pinned:input.pinned?1:0,sort_order:Math.trunc(Number(input.sortOrder)||0),publish_at:publishAt?publishAt.toISOString():null};
    if(!item.title)return fail('TITLE_REQUIRED');
    let clean={};
    if(kind==='exam'){
      const minutes=Math.trunc(Number(data.minutes)||0),questions=Array.isArray(data.questions)?data.questions:[];
      if(minutes<1||minutes>300)return fail('INVALID_MINUTES');
      if(!questions.length||questions.length>200)return fail('INVALID_QUESTIONS');
      clean={minutes,questions:[]};
      for(const q of questions){
        const options=(Array.isArray(q?.options)?q.options:[]).map(o=>text(o,500)).filter(Boolean),answer=Number(q?.answer);
        if(!text(q?.q,2000)||options.length<2||options.length>6||!Number.isInteger(answer)||answer<0||answer>=options.length)return fail('INVALID_QUESTION');
        clean.questions.push({q:text(q.q,2000),options,answer,explain:text(q.explain,2000),domain:text(q.domain,60)});
      }
    }
    if(kind==='card'){clean={front:text(data.front,300),back:text(data.back,2000),example:text(data.example,600),domain:text(data.domain,60)};if(!clean.front||!clean.back)return fail('CARD_SIDES_REQUIRED');}
    if(kind==='session'){
      clean={group:text(data.group,80)||'جلسات عامة',videoUrl:text(data.videoUrl,1000),slidesUrl:text(data.slidesUrl,1000),minutes:Math.max(0,Math.trunc(Number(data.minutes)||0))};
      if(!https(clean.videoUrl)||(clean.slidesUrl&&!https(clean.slidesUrl)))return fail('HTTPS_LINK_REQUIRED');
    }
    if(kind==='resource'){clean={url:text(data.url,1000),type:text(data.type,30)};if(!https(clean.url))return fail('HTTPS_LINK_REQUIRED');}
    if(kind==='announcement')clean={category:['announcement','tip','event','policy'].includes(data.category)?data.category:'announcement'};
    return {item:{...item,data:clean}};
  }

  // Student copy of an item: an exam never carries its answers before submission.
  function publicItem(row){
    const data=typeof row.data==='string'?JSON.parse(row.data||'{}'):row.data||{};
    const base={id:row.id,kind:row.kind,title:row.title,body:row.body,pinned:!!row.pinned,sortOrder:row.sort_order,createdAt:row.created_at,updatedAt:row.updated_at};
    if(row.kind==='exam')return {...base,data:{minutes:data.minutes,count:(data.questions||[]).length,domains:[...new Set((data.questions||[]).map(q=>q.domain||'عام'))]}};
    return {...base,data};
  }
  const examQuestions=row=>{const data=typeof row.data==='string'?JSON.parse(row.data||'{}'):row.data||{};return (data.questions||[]).map(({q,options,domain})=>({q,options,domain:domain||'عام'}));};

  // A session embeds only from hosts that allow it; anything else opens in a new tab.
  function embedUrl(url){
    try{
      const u=new URL(url);
      if(/(^|\.)youtube\.com$/.test(u.hostname)&&u.searchParams.get('v'))return 'https://www.youtube-nocookie.com/embed/'+encodeURIComponent(u.searchParams.get('v'));
      if(u.hostname==='youtu.be')return 'https://www.youtube-nocookie.com/embed/'+encodeURIComponent(u.pathname.slice(1));
      if(u.hostname==='drive.google.com'){const id=u.pathname.match(/\/file\/d\/([^/]+)/)?.[1];if(id)return 'https://drive.google.com/file/d/'+encodeURIComponent(id)+'/preview';}
      if(u.hostname==='vimeo.com'&&/^\/\d+/.test(u.pathname))return 'https://player.vimeo.com/video/'+u.pathname.slice(1).split('/')[0];
    }catch{}
    return '';
  }

  root.SulukeraEthraa={KINDS,BOX_DAYS,CARD_RESULTS,READY_TARGET,LEVELS,points,level,daysUntil,questionStats,riyadhDay,https,nextCard,isDue,mastered,score,readiness,readinessLabel,streak,dailyPick,parseQuestions,validateItem,publicItem,examQuestions,embedUrl};
})(typeof window!=='undefined'?window:globalThis);
