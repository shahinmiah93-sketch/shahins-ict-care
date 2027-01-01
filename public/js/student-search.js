// Shared student search. Reference contacts are deliberately excluded.
window.SICStudentSearch = (() => {
  const text = value => String(value ?? '').normalize('NFKC').replace(/[০-৯]/g, d => '০১২৩৪৫৬৭৮৯'.indexOf(d)).trim().toLowerCase().replace(/\s+/g, ' ');
  const digits = value => text(value).replace(/\D/g, '').replace(/^(?:0088|88)(?=01)/, '');
  const phones = student => ['phone', 'phone2', 'whatsapp', 'guardianPhone', 'fatherPhone', 'motherPhone'].map(key => digits(student?.[key])).filter(Boolean);
  const match = (student, query, extra = []) => {
    if (!student) return false;
    const q = text(query); if (!q) return true;
    if ([student.id, student.studentId, student.roll, student.appNo, student.leadNo, student.name, student.nameEn, ...extra].some(value => text(value).includes(q))) return true;
    const number = /^[+\d\s().-]+$/.test(q) ? digits(q) : '';
    return !!number && phones(student).some(phone => phone.includes(number));
  };
  const rank = (a, b, query) => {
    const q = text(query);
    const score = student => text(student?.id) === q ? 0 : [student?.name, student?.nameEn].some(name => text(name).startsWith(q)) ? 1 : 2;
    return score(a) - score(b);
  };
  // শিক্ষার্থী বাছার সব তালিকায় একই সারি: রোল + নাম, এক লাইনে। attr = যে data-… দিয়ে বাছা ধরা হয়
  const safe = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const face = student => `<i class="sp-roll">${safe(student.id)}</i><b class="sp-name">${safe(student.name)}</b>${student.status === 'inactive' ? '<em class="sp-off">নিষ্ক্রিয়</em>' : ''}`;
  const row = (student, attr) => `<button type="button" class="sp-row" ${attr}="${safe(student.id)}">${face(student)}</button>`;
  const byRoll = (a, b) => String(a.id).localeCompare(String(b.id), 'en', { numeric: true });
  return { text, digits, phones, match, rank, face, row, byRoll };
})();
