const router = require('express').Router();
const { authenticate } = require('../middleware/auth');

const prisma = require('../lib/prisma');
const { issueCertificates } = require('../lib/certificates');

// GET /api/certificates/my — Student: own certificates
router.get('/my', authenticate, async (req, res) => {
  try {
    await issueCertificates(req.user.id);
    const certificates = await prisma.certificate.findMany({
      where: { student_id: req.user.id, is_revoked: false },
      include: {
        course: { select: { title: true, thumbnail_url: true, category: true } },
        student: { select: { full_name: true } },
      },
      orderBy: { issued_at: 'desc' },
    });
    res.json(certificates);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/certificates/verify/:certificateNo — Public: opened from the QR code on a certificate
router.get('/verify/:certificateNo', async (req, res) => {
  try {
    const cert = await prisma.certificate.findUnique({
      where: { certificate_no: req.params.certificateNo.toUpperCase() },
      include: { course: { select: { title: true } }, student: { select: { full_name: true } } },
    });
    if (!cert || cert.is_revoked) return res.json({ valid: false });
    res.json({
      valid: true,
      certificate_no: cert.certificate_no,
      student_name: cert.student.full_name,
      course_title: cert.course.title,
      issued_at: cert.issued_at,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
