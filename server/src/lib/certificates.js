const prisma = require('./prisma');

function isCourseFinished(enrollment, completedLessonIds) {
  if (enrollment.completion_status === 'completed') return true;
  const lessons = enrollment.course.modules.flatMap(m => m.lessons);
  return lessons.length > 0 && lessons.every(l => completedLessonIds.has(l.id));
}

// Marks fully watched, approved enrollments completed and issues one certificate for each.
// Safe to call repeatedly: certificate_no comes from the enrollment id and is unique, so a
// repeat or concurrent call never issues twice, and never re-issues a revoked certificate.
async function issueCertificates(studentId) {
  const [enrollments, progress, existing] = await Promise.all([
    prisma.enrollment.findMany({
      where: { student_id: studentId, payment_status: 'approved' },
      select: {
        id: true, course_id: true, completion_status: true, completed_at: true,
        course: { select: { modules: { select: { lessons: { select: { id: true } } } } } },
      },
    }),
    prisma.lessonProgress.findMany({ where: { student_id: studentId, completed: true }, select: { lesson_id: true } }),
    prisma.certificate.findMany({ where: { student_id: studentId }, select: { course_id: true } }),
  ]);

  const completedLessonIds = new Set(progress.map(p => p.lesson_id));
  const finished = enrollments.filter(e => isCourseFinished(e, completedLessonIds));
  const now = new Date();

  const newlyCompleted = finished.filter(e => e.completion_status !== 'completed').map(e => e.id);
  if (newlyCompleted.length > 0) {
    await prisma.enrollment.updateMany({
      where: { id: { in: newlyCompleted } },
      data: { completion_status: 'completed', completed_at: now },
    });
  }

  const certifiedCourseIds = new Set(existing.map(c => c.course_id));
  const missing = finished.filter(e => !certifiedCourseIds.has(e.course_id));
  if (missing.length === 0) return;

  // The schema requires a template and a pdf_url, but the PDF is built in the browser
  // (src/utils/certificatePdf.ts), so both are placeholders.
  const template = await prisma.certTemplate.findFirst({ where: { is_active: true }, orderBy: { created_at: 'asc' } })
    ?? await prisma.certTemplate.create({ data: { name: 'Default', html_template: '' } });

  await prisma.certificate.createMany({
    data: missing.map(e => {
      const issuedAt = e.completed_at ?? now;
      return {
        student_id: studentId,
        course_id: e.course_id,
        template_id: template.id,
        // Not a running number: IDs open a public page, so they must not be guessable.
        certificate_no: `T2U-${issuedAt.getFullYear()}-${e.id.replace(/-/g, '').slice(0, 10).toUpperCase()}`,
        issued_at: issuedAt,
        pdf_url: '',
      };
    }),
    skipDuplicates: true,
  });
}

module.exports = { issueCertificates, isCourseFinished };
