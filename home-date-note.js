/* The one look for dated announcements on the trainee home. Callers pass plain text; it is escaped here. */
function homeDateNote({name,at,title,text}){
 const safe=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const part=options=>new Intl.DateTimeFormat('ar-SA-u-nu-latn',{calendar:'gregory',timeZone:'Asia/Riyadh',...options}).format(new Date(at));
 return `<aside class="home-note" data-${safe(name)} role="note"><div class="home-note-leaf" aria-hidden="true"><b>${safe(part({month:'long'}))}</b><i>${safe(part({day:'numeric'}))}</i></div><div class="home-note-text"><strong>${safe(title)}</strong><p>${safe(text)}</p></div></aside>`;
}
