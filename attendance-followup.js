const attendanceFollowup = { actor: null, data: null, view: 'lectures', batch: '', subject: '', recent: true, onlyNeeds: false, open: '' };
const AF_FULL = 3, AF_RECENT_DAYS = 35, AF_REPORT_DUE_HOURS = 5;

async function attendanceFollowupLoad(refresh) {
  const state = attendanceFollowup, actor = currentUser;
  if (state.actor !== actor) Object.assign(state, { actor, data: null, view: 'lectures', batch: '', subject: '', recent: true, onlyNeeds: false, open: '' });
  if (!state.data || refresh) {
    const loading = (async () => {
      const response = await steadyFetch(EXAM_API_BASE + '/admin/zoom-attendance', { headers: { Authorization: 'Bearer ' + await firebase.auth().currentUser.getIdToken() } });
      const data = await response.json();
      if (!response.ok) throw Error(data.error || 'تعذر تحميل الحضور');
      return data;
    })();
    state.data = loading;
    loading.catch(() => { if (state.data === loading) state.data = null; });
  }
  const data = await state.data;
  if (currentUser !== actor) throw Error('تغيّر الحساب');
  return data;
}

function attendanceGradeOf(subjectKey, studentKey, week) {
  const subject = subjects.findIndex(item => item._fbKey === subjectKey), student = students.findIndex(item => item._fbKey === studentKey);
  const grade = grades[subject]?.[student]?.['w' + week]?.attend;
  return grade === null || grade === undefined || grade === '' ? null : Number(grade);
}

// The recorded grade settles it first, so work a person already credited is never listed as missing.
function attendanceStanding(lecture, student) {
  const grade = attendanceGradeOf(lecture.subjectKey, student.key, lecture.week), percent = Math.round(student.percent || 0);
  if (!student.recorded && percent >= 50) return { group: 'live', text: `حضر ${percent}%` };
  const watched = Math.max(student.watched, student.recorded ? percent : 0);
  if (watched >= 80 || grade >= AF_FULL) return { group: 'recording', text: watched >= 80 ? `شاهد التسجيل ${watched}%` : 'درجته كاملة' };
  const parts = [!student.recorded && percent ? `حضر ${percent}% فقط` : '', watched ? `شاهد ${watched}% من التسجيل` : ''].filter(Boolean);
  return { group: 'need', text: parts.join('، ') || 'لم يحضر ولم يشاهد التسجيل' };
}

function attendanceFollowupModel(data, state) {
  const now = Date.now(), byKey = new Map(data.students.map(student => [student.key, student]));
  const period = data.lectures.filter(lecture => !state.recent || now - Date.parse(lecture.opensAt) < AF_RECENT_DAYS * 86400000);
  const lectures = period
    .filter(lecture => (!state.batch || lecture.batch === state.batch) && (!state.subject || lecture.subjectKey === state.subject))
    .sort((a, b) => b.opensAt.localeCompare(a.opensAt) || a.batch.localeCompare(b.batch))
    .map(lecture => {
      const reportLate = !lecture.hasReport && now - Date.parse(lecture.opensAt) > AF_REPORT_DUE_HOURS * 3600000;
      const people = lecture.students.map(student => ({ ...byKey.get(student.key), key: student.key, ...attendanceStanding(lecture, student) }));
      return { ...lecture, reportLate, closed: Date.parse(lecture.closesAt) < now, people, count: group => people.filter(person => person.group === group).length };
    });
  const waiting = new Map();
  for (const lecture of lectures) for (const person of lecture.people) if (person.group === 'need') {
    if (!waiting.has(person.key)) waiting.set(person.key, { ...person, lectures: [] });
    waiting.get(person.key).lectures.push({ lecture, text: person.text });
  }
  const reports = data.reports.filter(report => report.state === 'review' || report.state === 'fetched' || zaPending(report).length);
  return { period, lectures, reports, people: [...waiting.values()].sort((a, b) => b.lectures.length - a.lectures.length || String(a.name).localeCompare(String(b.name), 'ar')),
    late: lectures.filter(lecture => lecture.reportLate).length, names: reports.reduce((sum, report) => sum + zaPending(report).length, 0) };
}

async function renderAttendanceFollowup(refresh = false) {
  if (currentUser?.role !== 'admin') return;
  const host = document.getElementById('attendanceFollowupContent');
  host.innerHTML = '<div class="card" role="status">جاري تحميل الحضور…</div>';
  try {
    attendanceFollowupRender(await attendanceFollowupLoad(refresh));
  } catch (error) {
    host.innerHTML = `<div class="card"><p role="alert">تعذر تحميل الحضور. ${cwEscape(error.message)}</p><button class="btn" onclick="renderAttendanceFollowup(true)">إعادة المحاولة</button></div>`;
  }
}

function attendanceFollowupRender(data) {
  const state = attendanceFollowup, esc = cwEscape, model = attendanceFollowupModel(data, state);
  const batches = [...new Set(model.period.map(lecture => lecture.batch))].sort();
  const courses = [...new Map(model.period.filter(lecture => !state.batch || lecture.batch === state.batch).map(lecture => [lecture.subjectKey, `${lecture.subject} · ${lecture.batch}`]))];
  const day = value => new Date(value).toLocaleDateString('ar-SA-u-ca-gregory-nu-latn', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Asia/Riyadh' });
  const person = item => `<li class="af-person is-${item.group}"><b>${esc(item.name)}</b><small>${esc(item.text)}</small></li>`;
  const lectureCard = lecture => {
    const live = lecture.count('live'), recording = lecture.count('recording'), need = lecture.count('need'), total = lecture.people.length || 1;
    const groups = [['need', 'يحتاجون متابعة'], ['recording', 'أكملوا بالتسجيل'], ['live', 'حضروا المحاضرة']];
    return `<details class="card af-lecture" data-af-lecture="${esc(lecture.id)}" ${state.open === lecture.id ? 'open' : ''}><summary>
      <span class="af-when">${day(lecture.opensAt)}</span><h3>${esc(lecture.subject)}</h3><span class="af-meta">${esc(lecture.batch)} · المحاضرة ${lecture.week}</span>
      <span class="af-bar" aria-hidden="true">${[['live', live], ['recording', recording], ['need', need]].map(([group, count]) => count ? `<i class="is-${group}" style="width:${count / total * 100}%"></i>` : '').join('')}</span>
      <span class="af-counts"><span class="is-live"><b>${live}</b> حضور</span><span class="is-recording"><b>${recording}</b> بالتسجيل</span><span class="is-need"><b>${need}</b> متابعة</span></span>
      <span class="af-tags">${lecture.reportLate ? '<span class="af-tag is-need">لم يصل تقرير الحضور</span>' : ''}${lecture.hasRecording ? '' : '<span class="af-tag is-wait">التسجيل غير مضاف</span>'}${need && lecture.closed ? '<span class="af-tag is-wait">انتهى موعد الاستكمال</span>' : ''}</span></summary>
      ${groups.map(([group, title]) => lecture.count(group) ? `<h4>${title}</h4><ul class="af-people">${lecture.people.filter(item => item.group === group).sort((a, b) => String(a.name).localeCompare(String(b.name), 'ar')).map(person).join('')}</ul>` : '').join('')}</details>`;
  };
  const studentCard = item => `<article class="card af-student"><header><h3>${esc(item.name)}</h3><span class="af-badge">${item.lectures.length}</span></header><span class="af-meta">${esc(item.id)} · ${esc(item.batch)}</span>
    <ul>${item.lectures.map(({ lecture, text }) => `<li><b>${esc(lecture.subject)} · المحاضرة ${lecture.week}</b><small>${esc(text)}</small></li>`).join('')}</ul></article>`;
  const shownLectures = model.lectures.filter(lecture => !state.onlyNeeds || lecture.reportLate || lecture.count('need'));
  const views = {
    lectures: shownLectures.length ? `<div class="af-grid">${shownLectures.map(lectureCard).join('')}</div>` : '<div class="card af-empty">لا توجد محاضرات ضمن الاختيار.</div>',
    students: model.people.length ? `<div class="af-grid">${model.people.map(studentCard).join('')}</div>` : '<div class="card af-empty">لا يوجد طلاب يحتاجون متابعة ضمن الاختيار.</div>',
    names: model.reports.length ? model.reports.map(report => zaReportCard(report, data)).join('') : '<div class="card af-empty">كل أسماء زوم مربوطة بالطلاب.</div>',
  };
  const tabs = [['lectures', 'المحاضرات', model.lectures.length], ['students', 'طلاب يحتاجون متابعة', model.people.length], ['names', 'أسماء زوم للاعتماد', model.names]];
  document.getElementById('attendanceFollowupContent').innerHTML = `<div class="af-page">
    <header class="af-head"><div><h2>متابعة الحضور</h2><p>${model.late ? `${model.late} محاضرة لم يصل تقرير حضورها` : 'وصلت تقارير الحضور لكل المحاضرات المعروضة'}</p></div><button class="btn" id="afRefresh">تحديث</button></header>
    <div class="af-tabs" role="group" aria-label="طريقة العرض">${tabs.map(([id, label, count]) => `<button type="button" data-af-view="${id}" aria-pressed="${state.view === id}"><b>${count}</b><span>${label}</span></button>`).join('')}</div>
    ${state.view === 'names' ? '<p class="af-note">الربط الذي تعتمدينه يُحفظ للقاءات القادمة، وتُجمع دقائق الاسمين للطالب نفسه. لا يُرصد غياب بسبب اسم غير معروف.</p>' : `<div class="af-filters">
      <label>الفترة<select id="afPeriod"><option value="recent">آخر خمسة أسابيع</option><option value="all" ${state.recent ? '' : 'selected'}>آخر عشرة أسابيع</option></select></label>
      <label>الدفعة<select id="afBatch"><option value="">كل الدفعات</option>${batches.map(batch => `<option ${state.batch === batch ? 'selected' : ''}>${esc(batch)}</option>`).join('')}</select></label>
      <label>المقرر<select id="afSubject"><option value="">كل المقررات</option>${courses.map(([key, name]) => `<option value="${esc(key)}" ${state.subject === key ? 'selected' : ''}>${esc(name)}</option>`).join('')}</select></label>
      ${state.view === 'lectures' ? `<label class="af-check"><input type="checkbox" id="afNeeds" ${state.onlyNeeds ? 'checked' : ''}> ما يحتاج متابعة فقط</label>` : ''}</div>`}
    ${views[state.view]}</div>`;
  const change = update => { Object.assign(state, update); attendanceFollowupRender(data); };
  document.getElementById('afRefresh').onclick = () => renderAttendanceFollowup(true);
  document.querySelectorAll('[data-af-view]').forEach(button => { button.onclick = () => { change({ view: button.dataset.afView }); document.querySelector(`[data-af-view="${state.view}"]`).focus(); }; });
  document.querySelectorAll('[data-af-lecture]').forEach(card => { card.ontoggle = () => { if (card.open) state.open = card.dataset.afLecture; else if (state.open === card.dataset.afLecture) state.open = ''; }; });
  if (state.view === 'names') return;
  document.getElementById('afPeriod').onchange = event => change({ recent: event.target.value === 'recent', batch: '', subject: '' });
  document.getElementById('afBatch').onchange = event => change({ batch: event.target.value, subject: '' });
  document.getElementById('afSubject').onchange = event => change({ subject: event.target.value });
  if (state.view === 'lectures') document.getElementById('afNeeds').onchange = event => change({ onlyNeeds: event.target.checked });
}

async function renderAttendanceSummary(anchor) {
  if (!anchor || currentUser?.role !== 'admin') return;
  let model;
  try { model = attendanceFollowupModel(await attendanceFollowupLoad(), { recent: true }); } catch { return; }
  if (!anchor.isConnected || document.getElementById('afSummary')) return;
  const items = [[model.late, 'محاضرة لم يصل تقريرها', 'lectures'], [model.people.length, 'طالب يحتاج متابعة حضور', 'students'], [model.names, 'اسم زوم ينتظر اعتمادك', 'names']].filter(([count]) => count);
  anchor.insertAdjacentHTML('afterend', `<section class="ops-card af-summary" id="afSummary"><h3>متابعة الحضور</h3>${items.length ? items.map(([count, label, view]) => `<button type="button" data-af-go="${view}"><b>${count}</b> ${label}</button>`).join('') : '<p>كل الحضور مكتمل في آخر خمسة أسابيع.</p>'}</section>`);
  document.querySelectorAll('[data-af-go]').forEach(button => { button.onclick = () => { attendanceFollowup.view = button.dataset.afGo; navTo('attendance'); }; });
}
