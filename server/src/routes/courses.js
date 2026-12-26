const router = require('express').Router();
const jwt = require('jsonwebtoken');
const { authenticate, requireInstructor, requirePermission, requireContentPermission } = require('../middleware/auth');

const prisma = require('../lib/prisma');
const { computeCoursePricing, creditPurchaseBv, splitInclusiveGst } = require('../lib/purchasePricing');
const { getEmployeePermissionMap } = require('../lib/employeePermissions');
const { creditInstructorCommission } = require('../lib/instructorCommission');
const { creditCourseReferralIncome } = require('../lib/courseReferralIncome');
const { issueCertificates } = require('../lib/certificates');
const { courseOwnedByInstructorWhere, isCourseInstructor } = require('../lib/courseInstructors');

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Populates req.user when a valid Bearer token is present; does nothing if absent; rejects invalid tokens.
function optionalAuth(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) return next();
  try {
    req.user = jwt.verify(authHeader.slice(7), process.env.JWT_SECRET);
  } catch {
    return res.status(401).json({ error: 'Invalid or expired token' });
  }
  next();
}

// GET /api/courses/instructor — Instructor: only their own courses
router.get('/instructor', authenticate, async (req, res) => {
  try {
    const { search, category, status } = req.query;
    const where = { ...courseOwnedByInstructorWhere(req.user.id), deleted_at: null };
    if (category && category !== 'All' && category !== 'all') where.category = category;
    if (status && status !== 'All' && status !== 'all') where.status = status;
    if (search && search.trim()) {
      where.OR = [
        { title: { contains: search.trim(), mode: 'insensitive' } },
        { description: { contains: search.trim(), mode: 'insensitive' } },
        { short_desc: { contains: search.trim(), mode: 'insensitive' } },
      ];
    }
    const courses = await prisma.course.findMany({
      where,
      orderBy: { created_at: 'desc' },
      include: {
        modules: {
          select: { id: true, _count: { select: { lessons: true } } },
        },
        _count: { select: { enrollments: true, quizzes: true } },
      },
    });
    res.json(courses);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/courses/analytics — Instructor: real-time engagement stats
router.get('/analytics', authenticate, requireInstructor, async (req, res) => {
  try {
    const instructorId = req.user.id;

    // Avg course progress across all enrolled students
    const courses = await prisma.course.findMany({
      where: { ...courseOwnedByInstructorWhere(instructorId), deleted_at: null },
      include: {
        modules: { include: { lessons: { select: { id: true } } } },
        enrollments: {
          include: { lesson_progress: { select: { completed: true } } },
        },
        _count: { select: { enrollments: true } },
      },
    });

    let totalProgressPct = 0;
    let progressStudentCount = 0;
    for (const course of courses) {
      const totalLessons = course.modules.reduce((s, m) => s + m.lessons.length, 0);
      if (totalLessons === 0) continue;
      for (const enrollment of course.enrollments) {
        const completed = enrollment.lesson_progress.filter(lp => lp.completed).length;
        totalProgressPct += (completed / totalLessons) * 100;
        progressStudentCount++;
      }
    }

    // Quiz pass rate for instructor's quizzes
    const [totalQuizResults, passedQuizResults] = await Promise.all([
      prisma.quizResult.count({ where: { quiz: { instructor_id: instructorId } } }),
      prisma.quizResult.count({ where: { quiz: { instructor_id: instructorId }, passed: true } }),
    ]);

    // Live attendance rate for ended classes
    const endedClasses = await prisma.liveClass.findMany({
      where: { instructor_id: instructorId, status: 'ended' },
      include: {
        course: { select: { _count: { select: { enrollments: true } } } },
        _count: { select: { zoom_attendances: true } },
      },
    });
    const totalRegistered = endedClasses.reduce((s, lc) => s + (lc.course?._count?.enrollments || 0), 0);
    const totalAttended = endedClasses.reduce((s, lc) => {
      const zoomed = lc._count.zoom_attendances;
      return s + (zoomed > 0 ? zoomed : (lc.attendance_count || 0));
    }, 0);

    res.json({
      avg_progress:          progressStudentCount > 0 ? Math.round(totalProgressPct / progressStudentCount) : 0,
      quiz_pass_rate:        totalQuizResults > 0 ? Math.round((passedQuizResults / totalQuizResults) * 100) : 0,
      live_attendance_rate:  totalRegistered > 0 ? Math.round((totalAttended / totalRegistered) * 100) : 0,
      total_students:        courses.reduce((s, c) => s + c._count.enrollments, 0),
      total_courses:         courses.length,
      total_quiz_attempts:   totalQuizResults,
      total_ended_classes:   endedClasses.length,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/courses/instructor/enrolled-students — Instructor: list enrolled students across their courses with progress & filters
router.get('/instructor/enrolled-students', authenticate, requireInstructor, async (req, res) => {
  try {
    const { course_id, from, to, progress, search, page = 1, limit = 20 } = req.query;
    const instructorCourses = await prisma.course.findMany({
      where: { ...courseOwnedByInstructorWhere(req.user.id), deleted_at: null },
      select: { id: true },
    });
    const courseIds = instructorCourses.map(c => c.id);

    const where = {
      course_id: course_id && courseIds.includes(course_id) ? course_id : { in: courseIds },
      payment_status: 'approved',
    };

    if (from || to) {
      where.enrolled_at = {};
      if (from) where.enrolled_at.gte = new Date(from);
      if (to) where.enrolled_at.lte = new Date(to + 'T23:59:59Z');
    }

    if (search) {
      where.student = {
        OR: [
          { full_name: { contains: search, mode: 'insensitive' } },
          { email: { contains: search, mode: 'insensitive' } },
          { phone: { contains: search, mode: 'insensitive' } },
        ],
      };
    }

    const skip = (parseInt(page) - 1) * parseInt(limit);
    const [enrollments, total] = await Promise.all([
      prisma.enrollment.findMany({
        where,
        skip,
        take: parseInt(limit),
        orderBy: { enrolled_at: 'desc' },
        include: {
          student: { select: { id: true, full_name: true, email: true, phone: true, profile_photo_url: true } },
          course: {
            select: {
              id: true, title: true, slug: true,
              modules: { select: { id: true, lessons: { select: { id: true } } } },
            },
          },
          lesson_progress: { select: { lesson_id: true, completed: true } },
        },
      }),
      prisma.enrollment.count({ where }),
    ]);

    const enriched = enrollments.map(e => {
      const totalLessons = e.course.modules.reduce((s, m) => s + m.lessons.length, 0);
      const completed = e.lesson_progress.filter(lp => lp.completed).length;
      const progressPct = totalLessons > 0 ? Math.round((completed / totalLessons) * 100) : 0;
      return {
        id: e.id,
        student: e.student,
        course: { id: e.course.id, title: e.course.title, slug: e.course.slug },
        enrolled_at: e.enrolled_at,
        progress_percentage: progressPct,
        completed_lessons: completed,
        total_lessons: totalLessons,
        certificate_issued: e.status === 'completed' || progressPct === 100,
      };
    }).filter(e => {
      if (!progress || progress === 'all') return true;
      if (progress === '0-25') return e.progress_percentage <= 25;
      if (progress === '26-75') return e.progress_percentage > 25 && e.progress_percentage <= 75;
      if (progress === 'completed') return e.progress_percentage === 100;
      return true;
    });

    res.json({ students: enriched, total });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/courses — public list (published only) or admin sees all
router.get('/', optionalAuth, async (req, res) => {
  try {
    const { category, status, instructor_id, search, page = 1, limit = 20 } = req.query;
    const where = { deleted_at: null };
    let canSeeAll = req.user?.role === 'admin';
    if (!canSeeAll && req.user?.role === 'employee') {
      const perms = await getEmployeePermissionMap(req.user.id, req);
      canSeeAll = !!perms['admin-courses']?.view;
    }
    if (!canSeeAll || req.query.all !== '1') {
      where.status = 'published';
    } else if (status) {
      where.status = status;
    }
    if (category) where.category = category;
    if (instructor_id) where.instructor_id = instructor_id;
    if (search) {
      where.OR = [
        { title: { contains: search, mode: 'insensitive' } },
        { description: { contains: search, mode: 'insensitive' } },
        { short_desc: { contains: search, mode: 'insensitive' } },
      ];
    }

    const skip = (parseInt(page) - 1) * parseInt(limit);
    const [courses, total] = await Promise.all([
      prisma.course.findMany({
        where, skip, take: parseInt(limit),
        orderBy: { created_at: 'desc' },
        include: {
          instructor: {
            select: {
              id: true,
              full_name: true,
              email: true,
              profile_photo_url: true,
              headline: true,
              bio: true,
              expertise_tags: true,
            },
          },
          // Module titles/content are never sent for browsing — only a count, so a
          // non-enrolled visitor can't see the chapter/lesson breakdown before buying.
          _count: { select: { enrollments: true, modules: true } },
        },
      }),
      prisma.course.count({ where }),
    ]);
    res.json({ courses, total });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/courses/enrolled — Student: own enrolled courses with progress
router.get('/enrolled', authenticate, async (req, res) => {
  try {
    // Catches up students who finished before completion was recorded.
    await issueCertificates(req.user.id);
    const enrollments = await prisma.enrollment.findMany({
      where: { student_id: req.user.id },
      include: {
        course: {
          include: {
            instructor: {
              select: {
                id: true,
                full_name: true,
                email: true,
                profile_photo_url: true,
                headline: true,
                bio: true,
                expertise_tags: true,
              },
            },
            modules: {
              include: {
                lessons: {
                  select: { id: true, title: true, type: true, content_url: true, duration_mins: true, is_free_preview: true },
                  orderBy: { order_index: 'asc' },
                },
              },
              orderBy: { order_index: 'asc' },
            },
            quizzes: { select: { id: true, title: true, passing_score: true, time_limit_mins: true, deadline: true } },
            assignments: { select: { id: true, title: true, due_date: true, description: true, max_score: true } },
            _count: { select: { modules: true } },
          },
        },
        lesson_progress: { select: { id: true, lesson_id: true, completed: true } },
      },
      orderBy: { enrolled_at: 'desc' },
    });

    // Compute completion_percentage for each enrollment, and strip lesson/quiz/assignment
    // content for anything not yet approved — a pending or rejected payment must never
    // expose lesson content_url, quiz questions, or live-class-adjacent data to the client.
    const enriched = enrollments.map(e => {
      const allLessons = e.course.modules.flatMap(m => m.lessons);
      const totalLessons = allLessons.length;
      const completedLessons = e.lesson_progress.filter(lp => lp.completed).length;
      const completion_percentage = totalLessons > 0 ? Math.round((completedLessons / totalLessons) * 100) : 0;

      if (e.payment_status !== 'approved') {
        return {
          ...e,
          completion_percentage: 0,
          course: { ...e.course, modules: [], quizzes: [], assignments: [] },
        };
      }
      return { ...e, completion_percentage };
    });

    res.json(enriched);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/courses/:id — full content (modules/lessons/quizzes/assignments) is only
// included for admins, the owning instructor, or students with an APPROVED enrollment.
// Everyone else (anonymous visitors, not-yet-enrolled or pending/rejected students) gets
// the course's marketing fields only, so they can read the description and decide whether
// to enroll — chapters/lessons stay hidden until payment is approved.
router.get('/:id', optionalAuth, async (req, res) => {
  try {
    // Accepts the course UUID or its slug (dedicated public course pages are slug-addressed).
    const course = await prisma.course.findFirst({
      where: UUID_RE.test(req.params.id) ? { id: req.params.id } : { slug: req.params.id },
      include: {
        instructor: {
          select: {
            id: true,
            full_name: true,
            email: true,
            profile_photo_url: true,
            headline: true,
            bio: true,
            expertise_tags: true,
          },
        },
        _count: { select: { modules: true, enrollments: true } },
      },
    });
    if (!course) return res.status(404).json({ error: 'Course not found' });

    let hasFullAccess = false;
    if (req.user) {
      if (req.user.role === 'admin') {
        hasFullAccess = true;
      } else if (req.user.role === 'instructor') {
        hasFullAccess = course.instructor_id === req.user.id
          || await isCourseInstructor(prisma, course.id, req.user.id);
      } else if (req.user.role === 'employee') {
        const perms = await getEmployeePermissionMap(req.user.id, req);
        hasFullAccess = !!perms['admin-courses']?.view;
      } else {
        const enrollment = await prisma.enrollment.findUnique({
          where: { student_id_course_id: { student_id: req.user.id, course_id: course.id } },
          select: { payment_status: true },
        });
        hasFullAccess = enrollment?.payment_status === 'approved';
      }
    }

    if (!hasFullAccess) {
      // Public course pages ask for ?outline=1 to show the curriculum (titles, types, durations)
      // like the student view does. Lesson content (video/PDF/text) stays private; only lessons
      // flagged as free previews expose theirs. Without the flag the response is unchanged.
      if (req.query.outline === '1' && course.status === 'published' && !course.deleted_at) {
        const [modules, quizzes, assignments] = await Promise.all([
          prisma.courseModule.findMany({
            where: { course_id: course.id },
            include: { lessons: { orderBy: { order_index: 'asc' } } },
            orderBy: { order_index: 'asc' },
          }),
          prisma.quiz.findMany({ where: { course_id: course.id }, select: { id: true, title: true, passing_score: true, time_limit_mins: true } }),
          prisma.assignment.findMany({ where: { course_id: course.id }, select: { id: true, title: true, max_score: true } }),
        ]);
        const safeModules = modules.map(m => ({
          ...m,
          lessons: m.lessons.map(l => (l.is_free_preview ? l : { ...l, content_url: null })),
        }));
        return res.json({ ...course, modules: safeModules, quizzes, assignments, is_enrolled: false, outline_only: true });
      }
      return res.json({ ...course, modules: [], quizzes: [], assignments: [], is_enrolled: false });
    }

    const [modules, quizzes, assignments] = await Promise.all([
      prisma.courseModule.findMany({
        where: { course_id: course.id },
        include: { lessons: { orderBy: { order_index: 'asc' } } },
        orderBy: { order_index: 'asc' },
      }),
      prisma.quiz.findMany({ where: { course_id: course.id }, select: { id: true, title: true } }),
      prisma.assignment.findMany({ where: { course_id: course.id }, select: { id: true, title: true, due_date: true } }),
    ]);
    res.json({ ...course, modules, quizzes, assignments, is_enrolled: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/courses — Instructor/Admin: create (instructors need admin-approved upload permission)
router.post('/', authenticate, requireContentPermission('admin-courses', 'create', { requireApproval: true }), async (req, res) => {
  try {
    const { title, description, short_desc, category, thumbnail_url, video_url, duration_hrs, status, tags, is_featured, published_at, instructor_id, price, bv_credit, distributor_price, referral_discount_percent, package_id, gst_category_id } = req.body;
    if (!title) return res.status(400).json({ error: 'Title required' });
    const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, '-') + '-' + Date.now();
    // Employees have no User row of their own to fall back to (Course.instructor_id is a
    // real FK to User) — they must always specify which real instructor owns this course.
    // Courses have no required "primary instructor" otherwise — instructor association is
    // driven by batch assignment (see lib/courseInstructors.js). Admin creation leaves this
    // null unless explicitly supplied (never defaults to the admin's own account); an
    // instructor creating their own course still self-assigns.
    let assignedInstructor;
    if (req.user.role === 'employee') {
      if (!instructor_id) return res.status(400).json({ error: 'instructor_id is required' });
      assignedInstructor = instructor_id;
    } else if (req.user.role === 'admin') {
      assignedInstructor = instructor_id || null;
    } else {
      assignedInstructor = req.user.id;
    }
    const course = await prisma.course.create({
      data: {
        title, slug, description, short_desc, category, thumbnail_url, video_url,
        duration_hrs: duration_hrs ? parseFloat(duration_hrs) : null,
        price: price ? parseFloat(price) : null,
        bv_credit: bv_credit ? parseFloat(bv_credit) : null,
        distributor_price: distributor_price ? parseFloat(distributor_price) : null,
        referral_discount_percent: referral_discount_percent ? parseFloat(referral_discount_percent) : null,
        package_id: package_id || null,
        gst_category_id: gst_category_id || null,
        status: status || 'draft',
        tags: tags || [],
        is_featured: is_featured || false,
        published_at: published_at ? new Date(published_at) : null,
        instructor_id: assignedInstructor,
      },
    });
    res.status(201).json(course);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// PATCH /api/courses/:id — Instructor/Admin: update
router.patch('/:id', authenticate, requireContentPermission('admin-courses', 'edit'), async (req, res) => {
  try {
    const { title, description, short_desc, category, thumbnail_url, video_url, duration_hrs, status, tags, is_featured, published_at, instructor_id, price, bv_credit, distributor_price, referral_discount_percent, package_id, gst_category_id } = req.body;
    // Publishing a course that has never had a publish date stamps it now, so it doesn't sit
    // as "published" with an empty date.
    let stampPublishedAt = false;
    if (status === 'published' && !published_at) {
      const current = await prisma.course.findUnique({ where: { id: req.params.id }, select: { published_at: true } });
      stampPublishedAt = !!current && !current.published_at;
    }
    const course = await prisma.course.update({
      where: { id: req.params.id },
      data: {
        title, description, short_desc, category, thumbnail_url, video_url,
        duration_hrs: duration_hrs !== undefined ? (duration_hrs ? parseFloat(duration_hrs) : null) : undefined,
        price: price !== undefined ? (price ? parseFloat(price) : null) : undefined,
        bv_credit: bv_credit !== undefined ? (bv_credit ? parseFloat(bv_credit) : null) : undefined,
        distributor_price: distributor_price !== undefined ? (distributor_price ? parseFloat(distributor_price) : null) : undefined,
        referral_discount_percent: referral_discount_percent !== undefined ? (referral_discount_percent ? parseFloat(referral_discount_percent) : null) : undefined,
        package_id: package_id !== undefined ? (package_id || null) : undefined,
        gst_category_id: gst_category_id !== undefined ? (gst_category_id || null) : undefined,
        status,
        ...(tags !== undefined ? { tags } : {}),
        ...(is_featured !== undefined ? { is_featured } : {}),
        ...(published_at !== undefined ? { published_at: published_at ? new Date(published_at) : null } : {}),
        ...(stampPublishedAt ? { published_at: new Date() } : {}),
        ...(instructor_id !== undefined ? { instructor_id } : {}),
        updated_at: new Date(),
      },
    });
    res.json(course);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// DELETE /api/courses/:id — Admin only: soft delete
router.delete('/:id', authenticate, requirePermission('admin-courses', 'delete'), async (req, res) => {
  try {
    await prisma.course.update({ where: { id: req.params.id }, data: { deleted_at: new Date() } });
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/courses/:id/pricing — Student: preview effective price before submitting payment
// (distributor tiering + optional referral discount), so the checkout UI can show the real
// amount due without duplicating the pricing rules client-side.
router.get('/:id/pricing', authenticate, async (req, res) => {
  try {
    const course = await prisma.course.findUnique({ where: { id: req.params.id } });
    if (!course) return res.status(404).json({ error: 'Course not found' });
    const buyer = await prisma.user.findUnique({ where: { id: req.user.id } });
    const pricing = await computeCoursePricing(prisma, { course, buyer, referralCode: req.query.referral_code });
    res.json(pricing);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/courses/:id/batches — Student: active/upcoming batches offered for this course, so
// checkout can show a batch picker when relevant. Returns [] for the vast majority of courses
// that have no batches — no instructor/commission info is exposed here.
router.get('/:id/batches', authenticate, async (req, res) => {
  try {
    const rows = await prisma.batchCourse.findMany({
      where: {
        course_id: req.params.id,
        batch: { is_active: true, status: { in: ['upcoming', 'active'] } },
      },
      include: { batch: { select: { id: true, title: true, start_date: true, end_date: true, timezone: true, status: true } } },
      orderBy: { batch: { start_date: 'asc' } },
    });
    res.json(rows.map(r => r.batch));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/courses/:id/enroll — Student: submit payment proof, creates pending enrollment
router.post('/:id/enroll', authenticate, async (req, res) => {
  try {
    const { transaction_id, screenshot_url, referral_code, batch_id } = req.body;

    const course = await prisma.course.findUnique({ where: { id: req.params.id }, include: { gst_category: true } });
    if (!course) return res.status(404).json({ error: 'Course not found' });
    const buyer = await prisma.user.findUnique({ where: { id: req.user.id } });
    const pricing = await computeCoursePricing(prisma, { course, buyer, referralCode: referral_code });

    // Check for existing non-rejected enrollment
    const existing = await prisma.enrollment.findUnique({
      where: { student_id_course_id: { student_id: req.user.id, course_id: req.params.id } },
    });
    if (existing && existing.payment_status !== 'rejected') {
      return res.status(409).json({ error: 'Enrollment request already submitted.' });
    }

    // Validate the chosen batch is actually offered for this course before linking it.
    let verifiedBatchId;
    if (batch_id) {
      if (!UUID_RE.test(batch_id)) return res.status(400).json({ error: 'That batch is not offered for this course.' });
      const link = await prisma.batchCourse.findUnique({
        where: { batch_id_course_id: { batch_id, course_id: req.params.id } },
      });
      if (!link) return res.status(400).json({ error: 'That batch is not offered for this course.' });
      verifiedBatchId = batch_id;
    }

    const pricingData = {
      price_charged: pricing.final_price,
      referral_code_used: pricing.referral_valid ? referral_code.trim().toUpperCase() : null,
      discount_amount: pricing.discount_amount,
    };

    let enrollment;
    if (existing) {
      // Re-enroll after rejection — update the record. Only overwrite batch_id if a new one was
      // explicitly supplied this time, so we don't clobber a value an admin may have assigned.
      enrollment = await prisma.enrollment.update({
        where: { id: existing.id },
        data: {
          payment_status: 'pending',
          payment_transaction_id: transaction_id || null,
          payment_screenshot_url: screenshot_url || null,
          payment_note: null,
          payment_reviewed_at: null,
          enrolled_at: new Date(),
          bv_credited: false,
          ...(verifiedBatchId ? { batch_id: verifiedBatchId } : {}),
          ...pricingData,
        },
      });
    } else {
      enrollment = await prisma.enrollment.create({
        data: {
          student_id: req.user.id,
          course_id: req.params.id,
          batch_id: verifiedBatchId ?? null,
          payment_status: 'pending',
          payment_transaction_id: transaction_id || null,
          payment_screenshot_url: screenshot_url || null,
          ...pricingData,
        },
      });
    }

    // Auto-create purchase invoice (non-blocking — enrollment succeeds even if invoice fails).
    // Uses a time-based suffix (not just the enrollment id) so a resubmission after rejection
    // gets its own invoice number — the same enrollment id would otherwise collide with the
    // earlier attempt's invoice.
    //
    // Purchase prices are GST-inclusive — the price the student pays never changes based on
    // GST category. So here total_amount is always the charged price, and subtotal/gst_amount
    // are back-calculated out of it via splitInclusiveGst.
    if (pricing.final_price > 0) {
      try {
        const yr      = new Date().getFullYear().toString().slice(-2);
        const suffix  = `${enrollment.id.replace(/-/g, '').slice(-6)}${Date.now().toString(36)}`.toUpperCase();
        const total     = pricing.final_price;
        const gstCat    = course.gst_category;
        const gstRate   = gstCat ? Number(gstCat.gst_rate) : 0;
        const { taxable: subtotal, gstAmount } = splitInclusiveGst(total, gstRate);
        await prisma.invoice.create({
          data: {
            invoice_number:  `INV-C-${yr}-${suffix}`,
            user_id:         req.user.id,
            type:            'purchase',
            status:          'pending',
            subtotal,
            gst_rate:        gstRate   > 0 ? gstRate   : null,
            gst_amount:      gstAmount > 0 ? gstAmount : null,
            total_amount:    total,
            reference_id:    enrollment.id,
            reference_type:  'enrollment',
            description:     `Course: ${course.title}`,
            category:        course.category ?? null,
            gst_category:    gstCat ? gstCat.name : null,
            workflow_stage:  'created',
          },
        });
      } catch (invoiceErr) {
        console.error('[courses] Invoice creation failed for enrollment', enrollment.id, invoiceErr.message);
      }
    }

    res.json(enrollment);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/courses/admin/enrollments — Admin: all enrollment requests
router.get('/admin/enrollments', authenticate, requirePermission('admin-enrollments', 'view'), async (req, res) => {
  try {
    const { status, page = 1, limit = 20 } = req.query;
    const where = {};
    if (status && status !== 'all') where.payment_status = status;
    const skip = (parseInt(page) - 1) * parseInt(limit);
    const [enrollments, total] = await Promise.all([
      prisma.enrollment.findMany({
        where,
        include: {
          student: { select: { id: true, full_name: true, email: true, referral_code: true, phone: true } },
          course: { select: { id: true, title: true, price: true, thumbnail_url: true } },
          batch: { select: { id: true, title: true } },
        },
        orderBy: { enrolled_at: 'desc' },
        skip,
        take: parseInt(limit),
      }),
      prisma.enrollment.count({ where }),
    ]);
    res.json({ enrollments, total });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// PATCH /api/courses/admin/enrollments/:id/approve — Admin: approve enrollment
router.patch('/admin/enrollments/:id/approve', authenticate, requirePermission('admin-enrollments', 'approve'), async (req, res) => {
  try {
    const existing = await prisma.enrollment.findUnique({
      where: { id: req.params.id },
      include: { course: { select: { title: true } } },
    });
    if (!existing) return res.status(404).json({ error: 'Enrollment not found' });

    const enrollment = await prisma.$transaction(async (tx) => {
      // Atomic claim: only one approval call ever sees bv_credited flip false→true, so BV
      // can't double-credit on a retried/duplicate request.
      const claimed = await tx.enrollment.updateMany({
        where: { id: req.params.id, bv_credited: false },
        data: { bv_credited: true },
      });
      const updated = await tx.enrollment.update({
        where: { id: req.params.id },
        data: { payment_status: 'approved', payment_reviewed_at: new Date(), payment_note: null },
      });

      if (claimed.count > 0) {
        const course = await tx.course.findUnique({ where: { id: existing.course_id }, select: { bv_credit: true, title: true } });

        // BV always flows up the buyer's own binary tree on every purchase — this is NOT
        // conditional on a referral code having been re-typed at this specific checkout
        // (creditBvUpBinaryTree already no-ops harmlessly for a buyer with no binary_parent_id,
        // same as package purchases, which never required a checkout-time code either).
        const bvAmount = course?.bv_credit != null ? parseFloat(course.bv_credit.toString()) : 0;
        if (bvAmount > 0) {
          await creditPurchaseBv(tx, { buyerId: existing.student_id, bvAmount, label: `Course: ${course.title}` });
          // Buyer's own personal purchase volume — same field package purchases already
          // increment, so "BV in Circulation" (sum of total_bv) and royalty distribution
          // correctly include course purchases too, not just packages.
          await tx.user.update({ where: { id: existing.student_id }, data: { total_bv: { increment: bvAmount } } });
        }

        // Resolve who earns the direct course-referral income: an explicit code re-entered at
        // THIS checkout takes precedence, but a buyer's permanent signup sponsor
        // (referred_by_id — set once at registration and never requiring re-entry) is the
        // fallback, so a downline member's sponsor keeps earning on every future purchase
        // without the buyer having to retype a referral code each time.
        let sponsorId = null;
        if (existing.referral_code_used) {
          const explicitSponsor = await tx.user.findUnique({ where: { referral_code: existing.referral_code_used }, select: { id: true } });
          sponsorId = explicitSponsor?.id ?? null;
        }
        if (!sponsorId) {
          const buyerRow = await tx.user.findUnique({ where: { id: existing.student_id }, select: { referred_by_id: true } });
          sponsorId = buyerRow?.referred_by_id ?? null;
        }
        if (sponsorId) {
          const priceCharged = existing.price_charged != null ? parseFloat(existing.price_charged.toString()) : 0;
          await creditCourseReferralIncome(tx, {
            buyerId: existing.student_id,
            sponsorId,
            priceCharged,
            courseTitle: course.title,
          });
        }

        // Distributor status is no longer granted by course purchases — it comes from approving a
        // course bundle flagged `makes_distributor` (routes/courseBundles.js).
      }

      // Batch-instructor commission + BV — independent of the referral-chain crediting above,
      // and independent of the bv_credited claim (it has its own separate guard), so it's safe
      // to call unconditionally here even on a retried/duplicate approval request.
      await creditInstructorCommission(tx, req.params.id);

      // Mark the enrollment's purchase invoice paid — scoped to `status: 'pending'` so only the
      // currently-active invoice flips (an earlier rejected attempt's invoice, if any, is already
      // 'cancelled' and untouched).
      await tx.invoice.updateMany({
        where: { reference_type: 'enrollment', reference_id: req.params.id, status: 'pending' },
        data: { status: 'paid', workflow_stage: 'completed' },
      });

      return updated;
    });
    res.json(enrollment);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// PATCH /api/courses/admin/enrollments/:id/batch — Admin: assign or reassign which batch an
// enrollment is linked to (e.g. a student paid before batches were sorted, or needs correcting).
// If the enrollment is already approved, this also credits the newly-linked batch's
// instructor(s) — creditInstructorCommission no-ops harmlessly otherwise.
router.patch('/admin/enrollments/:id/batch', authenticate, requirePermission('admin-enrollments', 'approve'), async (req, res) => {
  try {
    const { batch_id } = req.body;
    const existing = await prisma.enrollment.findUnique({ where: { id: req.params.id } });
    if (!existing) return res.status(404).json({ error: 'Enrollment not found' });

    if (batch_id) {
      if (!UUID_RE.test(batch_id)) return res.status(400).json({ error: 'That batch is not offered for this course.' });
      const link = await prisma.batchCourse.findUnique({
        where: { batch_id_course_id: { batch_id, course_id: existing.course_id } },
      });
      if (!link) return res.status(400).json({ error: 'That batch is not offered for this course.' });
    }

    const enrollment = await prisma.$transaction(async (tx) => {
      const updated = await tx.enrollment.update({ where: { id: req.params.id }, data: { batch_id: batch_id || null } });
      await creditInstructorCommission(tx, req.params.id);
      return updated;
    });
    res.json(enrollment);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// PATCH /api/courses/admin/enrollments/:id/reject — Admin: reject enrollment
router.patch('/admin/enrollments/:id/reject', authenticate, requirePermission('admin-enrollments', 'approve'), async (req, res) => {
  try {
    const { note } = req.body;
    const enrollment = await prisma.enrollment.update({
      where: { id: req.params.id },
      data: { payment_status: 'rejected', payment_note: note || null, payment_reviewed_at: new Date() },
    });
    await prisma.invoice.updateMany({
      where: { reference_type: 'enrollment', reference_id: req.params.id, status: 'pending' },
      data: { status: 'cancelled', workflow_stage: 'on_hold' },
    });
    res.json(enrollment);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── Modules (Chapters) ───────────────────────────────────────────────────────
// GET /api/courses/:id/modules
// Lesson content_urls are the paid material, so this is gated the same way as GET /:id's full
// view: admins always; employees with the Courses permission; the owning/batch instructor; and
// students only once their enrollment is approved. Everyone else gets a 403, never the content.
async function requireCourseContentAccess(req, res, next) {
  try {
    const { role, id: userId } = req.user;
    const courseId = req.params.id;
    if (!UUID_RE.test(courseId)) return res.status(404).json({ error: 'Course not found' });
    if (role === 'admin') return next();
    if (role === 'employee') {
      const perms = await getEmployeePermissionMap(userId, req);
      if (perms['admin-courses']?.view) return next();
    } else if (role === 'instructor') {
      const course = await prisma.course.findUnique({ where: { id: courseId }, select: { instructor_id: true } });
      if (!course) return res.status(404).json({ error: 'Course not found' });
      if (course.instructor_id === userId || await isCourseInstructor(prisma, courseId, userId)) return next();
    } else {
      const enrollment = await prisma.enrollment.findUnique({
        where: { student_id_course_id: { student_id: userId, course_id: courseId } },
        select: { payment_status: true },
      });
      if (enrollment?.payment_status === 'approved') return next();
    }
    return res.status(403).json({ error: 'You do not have access to this course content.' });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}

router.get('/:id/modules', authenticate, requireCourseContentAccess, async (req, res) => {
  try {
    const modules = await prisma.courseModule.findMany({
      where: { course_id: req.params.id },
      orderBy: { order_index: 'asc' },
      include: {
        lessons: { orderBy: { order_index: 'asc' } },
        quizzes: {
          select: { id: true, title: true, passing_score: true, total_marks: true, time_limit_mins: true, is_final_assessment: true, is_active: true, _count: { select: { questions: true } } },
          orderBy: { created_at: 'asc' },
        },
      },
    });
    res.json(modules);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/courses/:id/modules
router.post('/:id/modules', authenticate, requireContentPermission('admin-courses', 'create'), async (req, res) => {
  try {
    const { title, description } = req.body;
    if (!title) return res.status(400).json({ error: 'Module title required' });
    const count = await prisma.courseModule.count({ where: { course_id: req.params.id } });
    const module = await prisma.courseModule.create({
      data: { course_id: req.params.id, title, description, order_index: count + 1 },
      include: { lessons: true },
    });
    res.status(201).json(module);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// PATCH /api/courses/:id/modules/:moduleId
router.patch('/:id/modules/:moduleId', authenticate, requireContentPermission('admin-courses', 'edit'), async (req, res) => {
  try {
    const { title, description } = req.body;
    const module = await prisma.courseModule.update({
      where: { id: req.params.moduleId },
      data: { title, description },
    });
    res.json(module);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// DELETE /api/courses/:id/modules/:moduleId
router.delete('/:id/modules/:moduleId', authenticate, requireContentPermission('admin-courses', 'delete'), async (req, res) => {
  try {
    await prisma.courseModule.delete({ where: { id: req.params.moduleId } });
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── Lessons ─────────────────────────────────────────────────────────────────
// POST /api/courses/:id/modules/:moduleId/lessons
router.post('/:id/modules/:moduleId/lessons', authenticate, requireContentPermission('admin-courses', 'create'), async (req, res) => {
  try {
    const { title, type, content_url, duration_mins, is_free_preview, instructor_notes } = req.body;
    if (!title) return res.status(400).json({ error: 'Lesson title required' });
    const count = await prisma.lesson.count({ where: { module_id: req.params.moduleId } });
    const lesson = await prisma.lesson.create({
      data: {
        module_id: req.params.moduleId,
        title,
        type: type || 'video',
        content_url,
        duration_mins: duration_mins ? parseInt(duration_mins) : null,
        is_free_preview: is_free_preview || false,
        instructor_notes,
        order_index: count + 1,
      },
    });
    res.status(201).json(lesson);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// PATCH /api/courses/:id/modules/:moduleId/lessons/:lessonId
router.patch('/:id/modules/:moduleId/lessons/:lessonId', authenticate, requireContentPermission('admin-courses', 'edit'), async (req, res) => {
  try {
    const { title, type, content_url, duration_mins, is_free_preview, instructor_notes } = req.body;
    const lesson = await prisma.lesson.update({
      where: { id: req.params.lessonId },
      data: { title, type, content_url, duration_mins: duration_mins ? parseInt(duration_mins) : undefined, is_free_preview, instructor_notes },
    });
    res.json(lesson);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// DELETE /api/courses/:id/modules/:moduleId/lessons/:lessonId
router.delete('/:id/modules/:moduleId/lessons/:lessonId', authenticate, requireContentPermission('admin-courses', 'delete'), async (req, res) => {
  try {
    await prisma.lesson.delete({ where: { id: req.params.lessonId } });
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/courses/:id/lessons/:lessonId/complete — Student: mark lesson as completed
router.post('/:id/lessons/:lessonId/complete', authenticate, async (req, res) => {
  try {
    const enrollment = await prisma.enrollment.findFirst({
      where: { student_id: req.user.id, course_id: req.params.id, payment_status: 'approved' },
    });
    if (!enrollment) return res.status(403).json({ error: 'Not enrolled or enrollment not approved' });

    const lessons = await prisma.lesson.findMany({ where: { module: { course_id: req.params.id } }, select: { id: true } });
    const lessonIds = lessons.map(l => l.id);
    if (!lessonIds.includes(req.params.lessonId)) return res.status(404).json({ error: 'Lesson not found in this course' });

    const progress = await prisma.lessonProgress.upsert({
      where: { student_id_lesson_id: { student_id: req.user.id, lesson_id: req.params.lessonId } },
      create: { student_id: req.user.id, lesson_id: req.params.lessonId, enrollment_id: enrollment.id, completed: true, completed_at: new Date() },
      update: { completed: true, completed_at: new Date() },
    });

    // Recompute completion %
    const completedCount = await prisma.lessonProgress.count({
      where: { student_id: req.user.id, completed: true, lesson_id: { in: lessonIds } },
    });
    const completion_percentage = Math.round((completedCount / lessonIds.length) * 100);
    if (completedCount === lessonIds.length) await issueCertificates(req.user.id);

    res.json({ success: true, progress, completion_percentage });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
