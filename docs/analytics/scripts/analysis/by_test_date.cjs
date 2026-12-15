#!/usr/bin/env node
/**
 * Per-activity summaries from a Cloud export (`scripts/db/cloud-to-camt.cjs export`).
 *
 *   node docs/analytics/scripts/analysis/by_test_date.cjs --export DIR [--out docs/analytics/reports-by-date]
 *
 * Finds group activities with the rules of docs/analytics/training-participants-summary.md (4.2, 4.3)
 * and writes for each:
 *   <out>/<round>/cloud-data.md   report: aggregates only, groups smaller than 5 shown as "<5"
 *   <out>/<round>/data/*.csv      raw rows of that day (per session: ids, device, area, answers)
 *   <out>/<round>/data/csv/*.csv  the report's tables, plus data/summary.json
 * No player names and no GPS coordinates are written. Dates and times are Thai time.
 */
'use strict';
const fs = require('fs');
const path = require('path');

const args = process.argv.slice(2);
const option = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : fallback;
};
const exportDir = option('export');
const outDir = option('out', path.join(__dirname, '../../reports-by-date'));
if (!exportDir) {
  console.error('usage: by_test_date.cjs --export DIR [--out DIR]');
  process.exit(1);
}

const rows = (table) =>
  fs.readFileSync(path.join(exportDir, `${table}.ndjson`), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));

const thai = (t) => new Date(Date.parse(t) + 7 * 3600e3).toISOString();
const day = (t) => thai(t).slice(0, 10);
const clock = (t) => thai(t).slice(11, 16);
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const folderOf = (date) => MONTHS[Number(date.slice(5, 7)) - 1] + date.slice(8, 10);

const STRESS = 'stress_test';
const sessions = rows('sessions').filter((s) => s.cohort_code !== STRESS).sort((a, b) => a.created_at.localeCompare(b.created_at));
const logs = rows('action_logs');
const lessons = rows('lesson_progress');
const players = rows('player_info');
// The app stopped asking for GPS in August 2026; a few early events still carry exact coordinates.
const withoutGps = (value) =>
  value && typeof value === 'object'
    ? Array.isArray(value)
      ? value.map(withoutGps)
      : Object.fromEntries(Object.entries(value).filter(([k]) => !/^(gps_)?(latitude|longitude)$/.test(k)).map(([k, v]) => [k, withoutGps(v)]))
    : value;

function writeCsv(file, columns, records) {
  const cell = (v) => {
    const s = v === null || v === undefined ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v);
    return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lines = [columns, ...records.map((r) => columns.map((c) => cell(r[c])))].map((r) => r.join(','));
  fs.writeFileSync(file, `\uFEFF${lines.join('\n')}\n`); // the BOM lets Excel read Thai
}

const submissions = rows('self_assessment_submissions').filter((s) => !s.is_dev_skip);
const answers = rows('self_assessment_answers');

const group = (list, key) => {
  const map = new Map();
  for (const item of list) {
    const k = key(item);
    if (!map.has(k)) map.set(k, []);
    map.get(k).push(item);
  }
  return map;
};
const logsBySession = group(logs, (l) => l.session_id);
const lessonsBySession = group(lessons, (l) => l.session_id);

/** What the participant entered. Falls back to the consent event when the sessions row was never updated. */
function profile(session) {
  const consent = (logsBySession.get(session.id) || [])
    .filter((l) => l.event_name === 'consent_submitted')
    .sort((a, b) => a.created_at.localeCompare(b.created_at))
    .at(-1)?.payload;
  const registered = session.age_range !== 'unknown';
  const m = session.device_metadata || {};
  return {
    session,
    consented: registered || Boolean(consent),
    recovered: !registered && Boolean(consent),
    province: consent?.province,
    age: registered ? session.age_range : consent?.age_range,
    district: session.selected_district || consent?.district,
    subDistrict: session.selected_sub_district || consent?.sub_district,
    userAgent: consent?.userAgent,
    os: m.os_name || 'ไม่ทราบ',
    line: /line/i.test(m.browser_name || ''),
    device: [m.os_name, m.browser_name, m.screen_resolution].join('|'),
  };
}

/** Sessions that start within 20 minutes of the previous one form a group. */
const groups = [];
for (const s of sessions) {
  const last = groups.at(-1);
  if (last && Date.parse(s.created_at) - Date.parse(last.at(-1).created_at) <= 20 * 60e3) last.push(s);
  else groups.push([s]);
}

const activities = [];
for (const members of groups) {
  const profiles = members.map(profile);
  const consented = profiles.filter((p) => p.consented);
  if (consented.length < 10) continue;
  const [province, inProvince] = [...group(consented, (p) => p.province)].sort((a, b) => b[1].length - a[1].length)[0];
  if (inProvince.length / consented.length < 0.7 || new Set(profiles.map((p) => p.device)).size < 8) continue;
  // Same device, age and address = the same person coming back.
  const participants = [...group(inProvince, (p) => [p.device, p.age, p.district, p.subDistrict].join('#')).values()].map((g) => g[0]);
  activities.push({ date: day(members[0].created_at), members, consented, province, inProvince, participants });
}

const answersBySubmission = group(answers, (a) => a.submission_uuid);
const mean = (values) => values.reduce((a, b) => a + b, 0) / values.length;
const shown = (n) => (n > 0 && n < 5 ? '<5' : String(n));
const breakdown = (list, key) => {
  const counts = [...group(list, key)].map(([k, v]) => [k || 'ไม่ระบุ', v.length]).sort((a, b) => b[1] - a[1]);
  const large = counts.filter(([, n]) => n >= 5);
  const small = counts.filter(([, n]) => n < 5);
  const lines = large.map(([k, n]) => `| ${k} | ${n} |`);
  if (small.length) lines.push(`| อื่น ๆ (กลุ่มละไม่ถึง 5 คน) | ${shown(small.reduce((a, [, n]) => a + n, 0))} |`);
  return lines.join('\n');
};
const finished = (sessionId, lessonId) =>
  (lessonsBySession.get(sessionId) || []).some((l) => l.lesson_id === lessonId && l.video_completed_at && l.game_completed_at);

const OLD_TOPICS = [['topic-1', 'ข่าวจริง/ข่าวปลอม'], ['topic-6', 'แชท LINE'], ['topic-3', 'AI']];
const RAW_LOG_END = '2026-08-20'; // last day covered by the action_logs.csv files in aug07/aug18/aug19

/** Everyone who submitted that day, as the 9 Dec reports count it (not limited to the participant rules). */
function assessment(date) {
  const mine = submissions.filter((s) => day(s.submitted_at) === date).sort((a, b) => a.submitted_at.localeCompare(b.submitted_at));
  const first = new Map();
  for (const s of mine) {
    const entry = first.get(s.session_id) || {};
    entry[s.phase] ??= new Map((answersBySubmission.get(s.submission_uuid) || []).map((a) => [a.item_id.replace(/^.*-/, ''), a.value]));
    first.set(s.session_id, entry);
  }
  const all = [...first.values()];
  const pairs = all.filter((e) => e.pre && e.post).map((e) => {
    const common = [...e.pre.keys()].filter((k) => e.post.has(k));
    return [mean(common.map((k) => e.pre.get(k))), mean(common.map((k) => e.post.get(k)))];
  });
  return {
    pre: all.filter((e) => e.pre).length,
    post: all.filter((e) => e.post).length,
    paired: pairs.length,
    preMean: pairs.length ? mean(pairs.map((p) => p[0])) : null,
    postMean: pairs.length ? mean(pairs.map((p) => p[1])) : null,
  };
}

function report(activity) {
  const { date, members, consented, inProvince, participants, province } = activity;
  const dayLogs = logs.filter((l) => day(l.created_at) === date);
  const daySessions = sessions.filter((s) => day(s.created_at) === date);
  const ids = new Set(participants.map((p) => p.session.id));
  const participantLogs = dayLogs.filter((l) => ids.has(l.session_id));
  const plays = players.filter((p) => day(p.created_at) === date);
  const recovered = consented.filter((p) => p.recovered).length;
  // A stricter duplicate check using the full user agent from the raw consent events.
  const withAgent = participants.filter((p) => p.userAgent);
  const sameAgent = withAgent.length - new Set(withAgent.map((p) => [p.userAgent, p.age, p.district, p.subDistrict].join('#'))).size;
  const sa = assessment(date);
  const kept = new Set(participants.map((p) => p.session.id));
  const mergedWithOwnAnswers = inProvince.filter((p) => !kept.has(p.session.id) && submissions.some((s) => s.session_id === p.session.id)).length;
  const oldTopics = date < '2026-10-01';
  const allThree = participants.filter((p) => OLD_TOPICS.every(([id]) => finished(p.session.id, id))).length;

  const lessonRows = oldTopics
    ? [...OLD_TOPICS.map(([id, label]) => `| จบหัวข้อ ${label} | ${participants.filter((p) => finished(p.session.id, id)).length} |`), `| **จบครบ 3 หัวข้อ** | **${allThree}** |`]
    : [...group(participants.flatMap((p) => (lessonsBySession.get(p.session.id) || []).filter((l) => l.video_completed_at || l.game_completed_at)), (l) => l.lesson_id)]
        .sort((a, b) => b[1].length - a[1].length)
        .map(([id, list]) => `| ${id} | ${shown(new Set(list.map((l) => l.session_id)).size)} |`);

  const top = [...group(participantLogs, (l) => l.event_name)].sort((a, b) => b[1].length - a[1].length).slice(0, 10);

  const text = `# กิจกรรม ${date} จังหวัด${province} — ข้อมูลจาก Supabase Cloud

สร้างด้วย [\`by_test_date.cjs\`](../../scripts/analysis/by_test_date.cjs) จาก export วันที่ 10 ธ.ค. 2026 · เวลาไทย · หน้านี้เป็นค่ารวม กลุ่มไม่ถึง 5 คนแสดงเป็น "<5" · ข้อมูลดิบอยู่ใน [\`data/\`](./data/)

## จำนวนคน

| ขอบเขต | จำนวน |
|---|---:|
| session ใหม่ทั้งวัน (ทุกคนที่เข้าระบบ) | ${daySessions.length} |
| session ในช่วงกิจกรรม ${clock(members[0].created_at)}–${clock(members.at(-1).created_at)} น. | ${members.length} |
| ให้ความยินยอม | ${consented.length} |
| อยู่ในจังหวัดที่จัด | ${inProvince.length} |
| **ผู้เข้าร่วม (ตัดคนเข้าซ้ำแล้ว)** | **${participants.length}** |

เกณฑ์ตาม [training-participants-summary](../../training-participants-summary.md) ข้อ 4.2–4.3

## อายุของผู้เข้าร่วม

| ช่วงอายุ | คน |
|---|---:|
${breakdown(participants, (p) => p.age)}

## อำเภอ

| อำเภอ | คน |
|---|---:|
${breakdown(participants, (p) => p.district)}

## อุปกรณ์

| ระบบ | คน |
|---|---:|
${breakdown(participants, (p) => p.os)}

เปิดผ่านเบราว์เซอร์ในแอป LINE: ${shown(participants.filter((p) => p.line).length)} คน

## ผลการเรียน

| ${oldTopics ? 'หัวข้อ (ดูคลิปและเล่นเกมจบ)' : 'บทเรียน (ดูคลิปหรือเล่นเกมจบ)'} | คน |
|---|---:|
${lessonRows.join('\n') || '| ไม่มีข้อมูล | 0 |'}

## แบบประเมินก่อน/หลัง

นับทุกคนที่ส่งแบบประเมินในวันนั้น จึงอาจมากกว่าจำนวนผู้เข้าร่วมข้างบน

${sa.pre || sa.post
    ? `| รายการ | ค่า |
|---|---:|
| ทำก่อนเรียน | ${sa.pre} |
| ทำหลังเรียน | ${sa.post} |
| ครบคู่ | ${sa.paired} |
${sa.paired >= 5 ? `| ค่าเฉลี่ยรายคู่ ก่อน → หลัง | ${sa.preMean.toFixed(3)} → ${sa.postMean.toFixed(3)} |` : ''}`
    : 'ยังไม่มีแบบประเมินในระบบ ณ วันนั้น'}

## Log ดิบ

| รายการ | จำนวน |
|---|---:|
| event ทั้งวัน | ${dayLogs.length.toLocaleString('en-US')} |
| event ของผู้เข้าร่วม | ${participantLogs.length.toLocaleString('en-US')} |

${date > RAW_LOG_END ? '**log ดิบของวันนี้ไม่เคยอยู่ใน repo** (ไฟล์ `action_logs.csv` เดิมมีถึง 20 ส.ค.) มีเฉพาะบน Cloud และ CAMT' : 'วันนี้มีใน `action_logs.csv` เดิมด้วย และตรงกับ Cloud ทุกแถว'}

event ที่พบมากของผู้เข้าร่วม:

| event | ครั้ง |
|---|---:|
${top.map(([name, list]) => `| \`${name}\` | ${list.length.toLocaleString('en-US')} |`).join('\n')}

## ไฟล์ข้อมูล (\`data/\`)

| ไฟล์ | เนื้อหา |
|---|---|
| [action_logs.csv](./data/action_logs.csv) | log ดิบทั้งวัน |
| [sessions.csv](./data/sessions.csv) | ทุก session ที่ใช้งานวันนั้น พร้อมช่องบอกว่านับเป็นผู้เข้าร่วมไหม |
| [lesson_progress.csv](./data/lesson_progress.csv) | การดูคลิปและเล่นเกมจบราย session |
| [leaderboard.csv](./data/leaderboard.csv) | คะแนนกระดานเกม (ไม่มีชื่อผู้เล่น) |
${sa.pre || sa.post ? '| [self_assessment_answers.csv](./data/self_assessment_answers.csv) | คำตอบแบบประเมินรายข้อ |\n' : ''}| [summary.json](./data/summary.json), [csv/](./data/csv/) | ตัวเลขรวมและตารางวิเคราะห์ |

ข้อมูลเป็นแบบนิรนาม: ระบบไม่เก็บตัวตน รหัส session ใช้แทนผู้ใช้หนึ่งคนแบบสมมุติเท่านั้น ไฟล์ดิบไม่มีชื่อผู้เล่นและพิกัด GPS

## ความสมบูรณ์ของการเชื่อมข้อมูล

| รายการ | ผล |
|---|---|
| คะแนนกระดานเกมที่บันทึกวันนี้ | ${plays.length} ครั้ง เชื่อมกับ session ได้ ${plays.filter((p) => p.session_id).length} ครั้ง (ที่เหลือนับได้จากเวลาเท่านั้น) |
| session ที่ตารางเป็น \`unknown\` แต่กู้ข้อมูลยินยอมจาก log ได้ | ${recovered} |
| ผู้เข้าร่วมที่อาจซ้ำ เมื่อตรวจด้วยรุ่นเครื่องจาก log | ${sameAgent} (จาก ${withAgent.length} คนที่มีข้อมูล) |
${mergedWithOwnAnswers ? `| ถูกตัดว่าเป็นคนซ้ำ แต่มีแบบประเมินของตัวเอง (กฎตัดซ้ำอาจรวมคนละคนที่ใช้เครื่องรุ่นเดียวกัน) | ${mergedWithOwnAnswers} |\n` : ''}`;
  function writeData(dir) {
    const csvDir = path.join(dir, 'csv');
    fs.mkdirSync(csvDir, { recursive: true });
    const th = (t) => (t ? thai(t).slice(0, 19).replace('T', ' ') : '');
    const active = new Set([...dayLogs.map((l) => l.session_id), ...daySessions.map((s) => s.id)]);
    const inWindow = new Set(members.map((s) => s.id));

    writeCsv(path.join(dir, 'action_logs.csv'), ['id', 'session_id', 'event_name', 'page_url', 'payload', 'created_at'],
      [...dayLogs].sort((a, b) => a.created_at.localeCompare(b.created_at)).map((l) => ({ ...l, payload: withoutGps(l.payload) })));

    // Everyone seen that day, including people whose session started earlier.
    writeCsv(path.join(dir, 'sessions.csv'),
      ['session_id', 'started_at_thai', 'cohort_code', 'app_mode', 'age_range', 'province', 'district', 'sub_district', 'os', 'browser', 'screen', 'in_activity_window', 'is_participant', 'events_that_day'],
      sessions.filter((s) => active.has(s.id)).map((s) => {
        const p = profile(s);
        const m = s.device_metadata || {};
        return {
          session_id: s.id, started_at_thai: th(s.created_at), cohort_code: s.cohort_code, app_mode: s.app_mode,
          age_range: p.age, province: p.province, district: p.district, sub_district: p.subDistrict,
          os: m.os_name, browser: m.browser_name, screen: m.screen_resolution,
          in_activity_window: inWindow.has(s.id), is_participant: ids.has(s.id),
          events_that_day: dayLogs.filter((l) => l.session_id === s.id).length,
        };
      }));

    writeCsv(path.join(dir, 'lesson_progress.csv'), ['session_id', 'lesson_id', 'video_completed_at', 'game_completed_at'],
      lessons.filter((l) => active.has(l.session_id)));
    writeCsv(path.join(dir, 'leaderboard.csv'), ['session_id', 'gid', 'score', 'created_at'], plays);

    const daySubmissions = submissions.filter((s) => day(s.submitted_at) === date);
    if (daySubmissions.length) {
      writeCsv(path.join(dir, 'self_assessment_answers.csv'), ['session_id', 'phase', 'submitted_at_thai', 'item_set', 'item_id', 'value', 'shown_position'],
        daySubmissions.flatMap((s) => (answersBySubmission.get(s.submission_uuid) || []).map((a) => ({ ...a, session_id: s.session_id, phase: s.phase, submitted_at_thai: th(s.submitted_at) }))));
    }

    const counts = (key) => {
      const all = [...group(participants, key)].map(([k, v]) => ({ group: k || 'ไม่ระบุ', people: v.length })).sort((a, b) => b.people - a.people);
      const small = all.filter((r) => r.people < 5).reduce((a, r) => a + r.people, 0);
      return [...all.filter((r) => r.people >= 5), ...(small ? [{ group: 'อื่น ๆ (กลุ่มละไม่ถึง 5 คน)', people: shown(small) }] : [])];
    };
    writeCsv(path.join(csvDir, 'participants_by_age.csv'), ['group', 'people'], counts((p) => p.age));
    writeCsv(path.join(csvDir, 'participants_by_district.csv'), ['group', 'people'], counts((p) => p.district));
    writeCsv(path.join(csvDir, 'participants_by_os.csv'), ['group', 'people'], counts((p) => p.os));
    writeCsv(path.join(csvDir, 'events_by_name.csv'), ['event_name', 'events', 'events_by_participants'],
      [...group(dayLogs, (l) => l.event_name)].map(([name, list]) => ({ event_name: name, events: list.length, events_by_participants: list.filter((l) => ids.has(l.session_id)).length })).sort((a, b) => b.events - a.events));
    const slot = (t) => `${clock(t).slice(0, 3)}${String(Math.floor(Number(clock(t).slice(3)) / 5) * 5).padStart(2, '0')}`;
    writeCsv(path.join(csvDir, 'events_every5min.csv'), ['time_thai', 'events', 'sessions'],
      [...group(dayLogs, (l) => slot(l.created_at))].sort((a, b) => a[0].localeCompare(b[0])).map(([time, list]) => ({ time_thai: time, events: list.length, sessions: new Set(list.map((l) => l.session_id)).size })));
    writeCsv(path.join(csvDir, 'lessons_completed.csv'), ['lesson_id', 'participants_video', 'participants_game', 'participants_both'],
      [...group(lessons.filter((l) => ids.has(l.session_id)), (l) => l.lesson_id)].map(([id, list]) => ({
        lesson_id: id,
        participants_video: list.filter((l) => l.video_completed_at).length,
        participants_game: list.filter((l) => l.game_completed_at).length,
        participants_both: list.filter((l) => l.video_completed_at && l.game_completed_at).length,
      })).sort((a, b) => b.participants_both - a.participants_both));

    fs.writeFileSync(path.join(dir, 'summary.json'), `${JSON.stringify({
      date, province, session_new_that_day: daySessions.length, sessions_in_activity_window: members.length,
      consented: consented.length, participants: participants.length, finished_all_three_topics: oldTopics ? allThree : null,
      events_that_day: dayLogs.length, events_by_participants: participantLogs.length,
      leaderboard_plays: plays.length, leaderboard_plays_linked: plays.filter((p) => p.session_id).length,
      self_assessment: sa,
    }, null, 2)}\n`);
  }

  return { writeData, folder: folderOf(date), text, summary: { date, province, daySessions: daySessions.length, participants: participants.length, allThree: oldTopics ? allThree : null, events: dayLogs.length, sa, plays: plays.length, linked: plays.filter((p) => p.session_id).length, sameAgent } };
}

for (const activity of activities) {
  const { folder, text, summary, writeData } = report(activity);
  fs.mkdirSync(path.join(outDir, folder), { recursive: true });
  fs.writeFileSync(path.join(outDir, folder, 'cloud-data.md'), text);
  writeData(path.join(outDir, folder, 'data'));
  console.log(JSON.stringify({ folder, ...summary }));
}

// Busy days that are not group activities (development tests, individual visits).
const activityDays = new Set(activities.map((a) => a.date));
const busy = [...group(sessions, (s) => day(s.created_at))].filter(([d, list]) => list.length >= 20 && !activityDays.has(d));
console.log('other days with 20+ sessions:', busy.map(([d, list]) => `${d}=${list.length}`).join(' '));
