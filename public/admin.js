document.addEventListener('DOMContentLoaded', () => {
  // Initialize Supabase client
  const supabase = window.supabase.createClient(window.SUPABASE_URL, window.SUPABASE_ANON_KEY);

  // DOM Elements
  const loginWrapper = document.getElementById('loginWrapper');
  const dashboardWrapper = document.getElementById('dashboardWrapper');
  const adminLoginForm = document.getElementById('adminLoginForm');
  const loginErrorBanner = document.getElementById('loginErrorBanner');
  const logoutBtn = document.getElementById('logoutBtn');
  
  // Navigation tabs
  const sidebarTabs = document.querySelectorAll('.sidebar-tab');
  const tabContents = document.querySelectorAll('.tab-content');

  // Tab 1: Reports elements
  const filterTutor = document.getElementById('filterTutor');
  const filterMonth = document.getElementById('filterMonth');
  const searchBtn = document.getElementById('searchBtn');
  const monthlyOverviewStrip = document.getElementById('monthlyOverviewStrip');
  const duplicateNotice = document.getElementById('duplicateNotice');
  const reportOutputArea = document.getElementById('reportOutputArea');
  const reportsEmptyState = document.getElementById('reportsEmptyState');
  const adminInvoiceCard = document.getElementById('adminInvoiceCard');
  const adminInvoiceStatus = document.getElementById('adminInvoiceStatus');
  const adminInvoiceContent = document.getElementById('adminInvoiceContent');
  
  // KPI Metrics
  const kpiTotalClasses = document.getElementById('kpiTotalClasses');
  const kpiUniqueStudents = document.getElementById('kpiUniqueStudents');
  const kpiAssignmentRate = document.getElementById('kpiAssignmentRate');
  
  // Dynamic student tally breakdown
  const studentTallyContainer = document.getElementById('studentTallyContainer');
  const reportsTableBody = document.getElementById('reportsTableBody');
  
  // Print preview headers
  const printTutorName = document.getElementById('printTutorName');
  const printMonth = document.getElementById('printMonth');
  const printExportDate = document.getElementById('printExportDate');
  const printTotalClasses = document.getElementById('printTotalClasses');

  // Exports buttons
  const downloadPdfBtn = document.getElementById('downloadPdfBtn');
  const downloadExcelBtn = document.getElementById('downloadExcelBtn');
  const exportAllMonth = document.getElementById('exportAllMonth');
  const exportAllExcelBtn = document.getElementById('exportAllExcelBtn');

  // Tab 2: Attendance elements
  const attendanceDate = document.getElementById('attendanceDate');
  const attendanceMonth = document.getElementById('attendanceMonth');
  const checklistModeDateBtn = document.getElementById('checklistModeDateBtn');
  const checklistModeMonthBtn = document.getElementById('checklistModeMonthBtn');
  const checklistDateGroup = document.getElementById('checklistDateGroup');
  const checklistMonthGroup = document.getElementById('checklistMonthGroup');
  const checklistSubtitle = document.getElementById('checklistSubtitle');
  const checkAttendanceBtn = document.getElementById('checkAttendanceBtn');
  const downloadMissingBtn = document.getElementById('downloadMissingBtn');
  const attendanceResults = document.getElementById('attendanceResults');
  const countSubmitted = document.getElementById('countSubmitted');
  const countMissing = document.getElementById('countMissing');
  const listSubmitted = document.getElementById('listSubmitted');
  const listMissing = document.getElementById('listMissing');

  // Tab 3: Tutor Management elements
  const tutorListContainer = document.getElementById('tutorListContainer');
  const tutorListSpinner = document.getElementById('tutorListSpinner');
  const tutorCountNumber = document.getElementById('tutorCountNumber');
  
  // Subtabs & forms
  const subtabSingleBtn = document.getElementById('subtabSingleBtn');
  const subtabBulkBtn = document.getElementById('subtabBulkBtn');
  const singleTutorView = document.getElementById('singleTutorView');
  const bulkTutorView = document.getElementById('bulkTutorView');
  
  const addTutorForm = document.getElementById('addTutorForm');
  const newTutorName = document.getElementById('newTutorName');
  const newTutorEmail = document.getElementById('newTutorEmail');
  const studentDirectorySearch = document.getElementById('studentDirectorySearch');
  const studentDirectoryList = document.getElementById('studentDirectoryList');
  const studentDirectoryForm = document.getElementById('studentDirectoryForm');
  const studentEditId = document.getElementById('studentEditId');
  const directoryStudentName = document.getElementById('directoryStudentName');
  const directoryGuardianEmail = document.getElementById('directoryGuardianEmail');
  const directoryStudentActive = document.getElementById('directoryStudentActive');
  const saveStudentButton = document.getElementById('saveStudentButton');
  const cancelStudentEditButton = document.getElementById('cancelStudentEditButton');
  const studentDirectoryStatus = document.getElementById('studentDirectoryStatus');

  const bulkTutorInput = document.getElementById('bulkTutorInput');
  const bulkPreviewContainer = document.getElementById('bulkPreviewContainer');
  const bulkPreviewList = document.getElementById('bulkPreviewList');
  const bulkValidCount = document.getElementById('bulkValidCount');
  const bulkBadgeCount = document.getElementById('bulkBadgeCount');
  const bulkExistingWarning = document.getElementById('bulkExistingWarning');
  const bulkStatusBanner = document.getElementById('bulkStatusBanner');
  const btnProcessBulk = document.getElementById('btnProcessBulk');
  const btnClearBulk = document.getElementById('btnClearBulk');

  // Detail Modal Elements
  const detailModalOverlay = document.getElementById('detailModalOverlay');
  const closeDetailBtn = document.getElementById('closeDetailBtn');
  const detailTutor = document.getElementById('detailTutor');
  const detailStudent = document.getElementById('detailStudent');
  const detailDate = document.getElementById('detailDate');
  const detailClassType = document.getElementById('detailClassType');
  const detailLessonCategory = document.getElementById('detailLessonCategory');
  const detailParentEmailStatus = document.getElementById('detailParentEmailStatus');
  const detailTutorCopyStatus = document.getElementById('detailTutorCopyStatus');
  const detailMakeupForGroup = document.getElementById('detailMakeupForGroup');
  const detailMakeupFor = document.getElementById('detailMakeupFor');
  const detailSubject = document.getElementById('detailSubject');
  const detailTopic = document.getElementById('detailTopic');
  const detailAssignment = document.getElementById('detailAssignment');
  const detailObservation = document.getElementById('detailObservation');
  const detailFeedback = document.getElementById('detailFeedback');
  const detailAuditSection = document.getElementById('detailAuditSection');
  const detailAuditList = document.getElementById('detailAuditList');

  let currentFetchedReports = [];
  let currentTutorFilter = "";
  let currentMonthFilter = "";
  let existingTutorsList = [];
  let checklistMode = 'date';
  let supportsTutorStatus = true;
  let lastMissingList = [];
  let lastChecklistPeriodLabel = '';
  let studentDirectoryRows = [];
  let tutorDirectoryLoaded = false;
  let studentDirectoryLoaded = false;

  // -------------------------------------------------------------
  // AUTHENTICATION LOGIC (Supabase Auth Integration)
  // -------------------------------------------------------------

  async function checkAuth() {
    try {
      const { data: { user }, error } = await supabase.auth.getUser();
      if (error && error.name !== 'AuthSessionMissingError') throw error;
      if (user) {
        const { data: isAdmin, error: roleError } = await supabase.rpc('is_admin');
        if (roleError) throw roleError;
        if (!isAdmin) {
          showLogin('This account does not have administrator access.');
          return;
        }
        showDashboard();
      } else {
        showLogin();
      }
    } catch (err) {
      console.error('Auth check failed:', err);
      showLogin(err.message || 'Unable to verify administrator access.');
    }
  }

  async function showDashboard() {
    loginWrapper.style.display = 'none';
    dashboardWrapper.style.display = 'grid';
    logoutBtn.style.display = 'inline-block';
    
    // Load initial directories
    loadTutorDropdowns();
    initializeDates();
    await Promise.all([loadTutorsDirectory(), loadStudentsDirectory()]);
    await Promise.all([
      loadAssignments(),
      loadAssignmentRequests(),
      loadLessonSlotRequests(),
      loadApprovedLessonSlots()
    ]);
    loadMonthlyOverviewStrip(filterMonth.value);
  }

  function showLogin(message) {
    loginWrapper.style.display = 'block';
    dashboardWrapper.style.display = 'none';
    logoutBtn.style.display = 'none';
    if (message) {
      loginErrorBanner.textContent = message;
      loginErrorBanner.style.display = 'block';
    }
  }

  // Handle Login submission via Supabase Email Auth
  adminLoginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = document.getElementById('adminUsername').value.trim();
    const password = document.getElementById('adminPassword').value;

    loginErrorBanner.style.display = 'none';

    try {
      const { data, error } = await supabase.auth.signInWithPassword({ email, password });
      
      if (error) {
        throw error;
      }

      const { data: isAdmin, error: roleError } = await supabase.rpc('is_admin');
      if (roleError) throw roleError;
      if (!isAdmin) throw new Error('This account does not have administrator access.');

      showDashboard();
      adminLoginForm.reset();
    } catch (err) {
      loginErrorBanner.textContent = err.message || 'Authentication failed. Please check your credentials.';
      loginErrorBanner.style.display = 'block';
    }
  });

  // Handle Logout via Supabase
  logoutBtn.addEventListener('click', async () => {
    try {
      await supabase.auth.signOut();
      showLogin();
    } catch (err) {
      console.error('Logout error:', err);
    }
  });

  // -------------------------------------------------------------
  // SIDEBAR TABS NAVIGATION + MOBILE DRAWER
  // -------------------------------------------------------------
  const adminSidebar = document.getElementById('adminSidebar');
  const adminSidebarBackdrop = document.getElementById('adminSidebarBackdrop');
  const adminDrawerToggle = document.getElementById('adminDrawerToggle');
  const adminDrawerClose = document.getElementById('adminDrawerClose');
  const adminCurrentTabLabel = document.getElementById('adminCurrentTabLabel');

  function closeAdminDrawer() {
    if (adminSidebar) adminSidebar.classList.remove('open');
    if (adminSidebarBackdrop) adminSidebarBackdrop.classList.remove('show');
  }

  function openAdminDrawer() {
    if (adminSidebar) adminSidebar.classList.add('open');
    if (adminSidebarBackdrop) adminSidebarBackdrop.classList.add('show');
  }

  if (adminDrawerToggle) adminDrawerToggle.addEventListener('click', openAdminDrawer);
  if (adminDrawerClose) adminDrawerClose.addEventListener('click', closeAdminDrawer);
  if (adminSidebarBackdrop) adminSidebarBackdrop.addEventListener('click', closeAdminDrawer);

  sidebarTabs.forEach(tab => {
    tab.addEventListener('click', () => {
      sidebarTabs.forEach(t => t.classList.remove('active'));
      tab.classList.add('active');
      if (adminCurrentTabLabel) adminCurrentTabLabel.textContent = tab.textContent.trim();

      tabContents.forEach(content => {
        content.style.display = 'none';
        content.classList.remove('active');
      });

      const targetId = tab.getAttribute('data-target');
      const targetContent = document.getElementById(targetId);
      targetContent.style.display = 'block';
      targetContent.classList.add('active');
      closeAdminDrawer();
    });
  });

  // -------------------------------------------------------------
  // INITIALIZERS
  // -------------------------------------------------------------
  function initializeDates() {
    const now = new Date();
    const currentMonthString = now.toISOString().slice(0, 7);
    filterMonth.value = currentMonthString;
    exportAllMonth.value = currentMonthString;
    if (attendanceMonth) attendanceMonth.value = currentMonthString;

    const todayString = now.toISOString().split('T')[0];
    attendanceDate.value = todayString;
    attendanceDate.max = todayString;
  }

  async function loadMonthlyOverviewStrip(month) {
    if (!monthlyOverviewStrip || !month) return;
    try {
      const { data: rows, error } = await supabase
        .from('reports')
        .select('tutor_name, class_type')
        .like('class_date', `${month}%`);

      if (error) throw error;

      const list = rows || [];
      const activeTutors = new Set(list.map(r => r.tutor_name)).size;
      let regular = 0;
      let makeup = 0;
      let extra = 0;
      list.forEach(r => {
        const type = r.class_type || 'Regular Class';
        if (type === 'Make-up Class') makeup += 1;
        else if (type === 'Extra/Assessment Class') extra += 1;
        else regular += 1;
      });

      monthlyOverviewStrip.style.display = 'flex';
      monthlyOverviewStrip.innerHTML = `
        <div class="overview-group">
          <span class="overview-month-label">${formatMonthLabel(month)}</span>
          <span class="overview-pill"><strong>${list.length}</strong> Classes</span>
          <span class="overview-pill"><strong>${activeTutors}</strong> Tutors</span>
        </div>
        <div class="overview-group">
          <span class="overview-pill regular">Regular: <strong>${regular}</strong></span>
          <span class="overview-pill makeup">Make-up: <strong>${makeup}</strong></span>
          <span class="overview-pill extra">Extra: <strong>${extra}</strong></span>
        </div>
      `;
    } catch (err) {
      console.error('Monthly overview load failed:', err.message);
    }
  }

  filterMonth.addEventListener('change', () => {
    loadMonthlyOverviewStrip(filterMonth.value);
  });

  // Fetch and populate tutor dropdown selections from Supabase
  async function loadTutorDropdowns() {
    try {
      const { data: tutors, error } = await supabase
        .from('tutors')
        .select('name')
        .order('name', { ascending: true });

      if (error) throw error;

      const previousValue = filterTutor.value;

      filterTutor.innerHTML = '<option value="" disabled selected>Choose a tutor...</option>';
      tutors.forEach(tutor => {
        const option = document.createElement('option');
        option.value = tutor.name;
        option.textContent = tutor.name;
        filterTutor.appendChild(option);
      });

      if (previousValue) {
        filterTutor.value = previousValue;
      }
    } catch (err) {
      console.error('Error populating tutor dropdown:', err.message);
    }
  }

  // -------------------------------------------------------------
  // TAB 1: REPORTS SEARCH & METRICS CALCULATIONS (Supabase Query)
  // -------------------------------------------------------------
  async function loadTutorScheduleInvoice(tutorName, month) {
    adminInvoiceCard.style.display = 'block';
    adminInvoiceStatus.textContent = 'Loading tutor invoice...';
    adminInvoiceContent.innerHTML = '';

    const { data: tutor, error: tutorError } = await supabase
      .from('tutors')
      .select('id')
      .eq('name', tutorName)
      .maybeSingle();
    if (tutorError) throw tutorError;
    if (!tutor) throw new Error('The selected tutor could not be found in the tutor directory.');

    const { data: invoice, error: invoiceError } = await supabase
      .from('tutor_invoices')
      .select('id, total_amount, generated_at')
      .eq('tutor_id', tutor.id)
      .eq('invoice_month', `${month}-01`)
      .maybeSingle();
    if (invoiceError) throw invoiceError;
    if (!invoice) {
      adminInvoiceStatus.textContent = 'No invoice has been generated for this tutor and month yet. Ask the tutor to generate it from their portal.';
      return;
    }

    const { data: items, error: itemsError } = await supabase
      .from('tutor_invoice_items')
      .select('report_id, schedule_slot_id, schedule_date, class_date, student_name, subject, class_type, lesson_category, amount, item_status, note')
      .eq('invoice_id', invoice.id)
      .order('schedule_date', { ascending: true })
      .order('student_name', { ascending: true });
    if (itemsError) throw itemsError;

    const rows = items || [];
    const legacyCount = rows.filter(item => item.report_id !== null && !item.schedule_slot_id).length;
    const groups = [
      { key: 'payable', label: 'Payable', includeAmount: true },
      { key: 'extra', label: 'Unpaid fifth occurrence', includeAmount: true },
      { key: 'missed', label: 'Unreported scheduled lesson', includeAmount: false },
      { key: 'deferred', label: 'Deferred', includeAmount: false }
    ];
    const money = value => new Intl.NumberFormat('en-NG', {
      style: 'currency',
      currency: 'NGN',
      maximumFractionDigits: 0
    }).format(Number(value) || 0);

    adminInvoiceStatus.textContent = legacyCount
      ? `Warning: ${legacyCount} invoice line(s) do not reference an approved lesson schedule. Ask the tutor to regenerate this invoice after schedule validation is enabled.`
      : rows.length
        ? `Generated ${new Date(invoice.generated_at).toLocaleString('en-NG')}. Review payable, unpaid, unreported, and deferred entries below.`
        : 'Invoice exists with no line items. Confirm the tutor has approved schedules for this month; this may also be an older invoice that needs regeneration.';

    adminInvoiceContent.innerHTML = `
      <div style="font-size: 1.15rem; font-weight: 700; margin-bottom: 1rem;">
        Schedule-checked total: ${money(invoice.total_amount)}
      </div>
      ${groups.map(group => {
        const groupItems = rows.filter(item => item.item_status === group.key);
        if (!groupItems.length) return '';
        return `
          <section style="margin-top: 1rem;">
            <h4 style="margin-bottom: 0.5rem;">${group.label} (${groupItems.length})</h4>
            <div class="tutor-list-wrapper">
              ${groupItems.map(item => {
                const scheduledDate = item.schedule_date ? formatDateLabel(item.schedule_date) : '-';
                const actualDate = item.class_date && item.class_date !== item.schedule_date
                  ? ` · Held ${formatDateLabel(item.class_date)}`
                  : '';
                const amount = group.includeAmount ? money(item.amount) : '—';
                return `
                  <div class="tutor-list-item">
                    <div style="min-width: 0;">
                      <strong>${escapeHTML(item.student_name)}</strong> · ${escapeHTML(item.subject || 'Subject unavailable')}
                      <div style="font-size: 0.8rem; color: var(--text-muted);">
                        Scheduled ${scheduledDate}${actualDate} · ${escapeHTML(item.lesson_category || '')} · ${escapeHTML(item.class_type || '')}
                        ${item.note ? `<br>${escapeHTML(item.note)}` : ''}
                      </div>
                    </div>
                    <strong>${amount}</strong>
                  </div>
                `;
              }).join('')}
            </div>
          </section>
        `;
      }).join('')}
    `;
  }

  searchBtn.addEventListener('click', async () => {
    const tutorName = filterTutor.value;
    const month = filterMonth.value;

    if (!tutorName || !month) {
      alert('Please select both a Tutor Name and Report Month.');
      return;
    }

    currentTutorFilter = tutorName;
    currentMonthFilter = month;

    try {
      searchBtn.disabled = true;
      searchBtn.textContent = 'Searching...';

      const { data: reports, error } = await supabase
        .from('reports')
        .select('*')
        .eq('tutor_name', tutorName)
        .like('class_date', `${month}%`)
        .order('class_date', { ascending: false });

      if (error) throw error;
      currentFetchedReports = reports || [];
      try {
        await loadTutorScheduleInvoice(tutorName, month);
      } catch (invoiceError) {
        adminInvoiceCard.style.display = 'block';
        adminInvoiceStatus.textContent = `Unable to load the schedule-checked invoice: ${invoiceError.message}`;
        adminInvoiceContent.innerHTML = '';
      }

      if (currentFetchedReports.length === 0) {
        reportOutputArea.style.display = 'none';
        reportsEmptyState.style.display = 'block';
        reportsEmptyState.innerHTML = `
          <h3>No Reports Found</h3>
          <p style="margin-top: 0.5rem;">There are no submitted class reports for <strong>${escapeHTML(tutorName)}</strong> in <strong>${formatMonthLabel(month)}</strong>.</p>
        `;
        return;
      }

      // Hide empty state, show results
      reportsEmptyState.style.display = 'none';
      reportOutputArea.style.display = 'block';

      // Perform calculations & render
      renderDashboardReports(currentFetchedReports, tutorName, month);

    } catch (err) {
      alert(err.message);
    } finally {
      searchBtn.disabled = false;
      searchBtn.textContent = 'Search';
    }
  });

  function renderClassTypeBadge(classType, makeupDate, makeupMonth) {
    const type = classType || 'Regular Class';
    if (type === 'Make-up Class') {
      let targetLabel = '';
      if (makeupDate) {
        targetLabel = formatDateLabel(makeupDate);
      } else if (makeupMonth) {
        targetLabel = formatMonthLabel(makeupMonth);
      } else {
        targetLabel = 'Make-up';
      }
      return `<span class="tag tag-makeup" title="Make-up for ${targetLabel}">Make-up (${targetLabel})</span>`;
    } else if (type === 'Extra/Assessment Class') {
      return `<span class="tag tag-extra">Extra / Assessment</span>`;
    } else {
      return `<span class="tag tag-regular">Regular Class</span>`;
    }
  }

  function getMakeupForLabel(report) {
    if (report.class_type !== 'Make-up Class') return '';
    if (report.makeup_date) {
      const formattedDate = formatDateLabel(report.makeup_date);
      const monthPart = formatMonthLabel(report.makeup_date.slice(0, 7));
      return `${formattedDate} (${monthPart})`;
    }
    if (report.makeup_month) {
      return formatMonthLabel(report.makeup_month);
    }
    return 'Make-up';
  }

  function renderDashboardReports(reports, tutorName, month) {
    // 1. KPI Summaries
    const totalClassesCount = reports.length;
    kpiTotalClasses.textContent = totalClassesCount;

    const uniqueStudents = [...new Set(reports.map(r => r.student_name))];
    kpiUniqueStudents.textContent = uniqueStudents.length;

    const assignmentCount = reports.filter(r => r.assignment_given === 'Yes').length;
    const assignmentRate = totalClassesCount > 0 ? Math.round((assignmentCount / totalClassesCount) * 100) : 0;
    kpiAssignmentRate.textContent = `${assignmentRate}%`;

    // 2. Student Lesson Breakdown Tally (distinguishing regular vs make-up)
    const studentTally = {};
    reports.forEach(r => {
      const student = r.student_name;
      if (!studentTally[student]) {
        studentTally[student] = {
          total: 0,
          regular: 0,
          makeup: 0,
          makeupLabels: [],
          extra: 0
        };
      }
      studentTally[student].total += 1;
      const type = r.class_type || 'Regular Class';
      if (type === 'Regular Class') {
        studentTally[student].regular += 1;
      } else if (type === 'Make-up Class') {
        studentTally[student].makeup += 1;
        const label = getMakeupForLabel(r);
        if (label) studentTally[student].makeupLabels.push(label);
      } else if (type === 'Extra/Assessment Class') {
        studentTally[student].extra += 1;
      }
    });

    // Populate screen summary cards
    studentTallyContainer.innerHTML = '';
    const sortedStudents = Object.keys(studentTally).sort();
    
    sortedStudents.forEach(student => {
      const data = studentTally[student];
      const tallyItem = document.createElement('div');
      tallyItem.className = 'student-summary-item';
      tallyItem.style.cssText = 'display: flex; flex-direction: column; align-items: flex-start; gap: 0.45rem; padding: 0.85rem 1rem;';
      
      let subBadges = [];
      if (data.regular > 0) {
        subBadges.push(`<span class="tag tag-regular">${data.regular} Regular</span>`);
      }
      if (data.makeup > 0) {
        const distinctMissed = [...new Set(data.makeupLabels)].join(', ') || 'Make-up';
        subBadges.push(`<span class="tag tag-makeup">${data.makeup} Make-up (for ${distinctMissed})</span>`);
      }
      if (data.extra > 0) {
        subBadges.push(`<span class="tag tag-extra">${data.extra} Extra/Assessment</span>`);
      }

      tallyItem.innerHTML = `
        <div style="display: flex; justify-content: space-between; align-items: center; width: 100%;">
          <span class="student-summary-name" style="font-weight: 600; color: var(--text-main); font-size: 0.95rem;">${escapeHTML(student)}</span>
          <span class="student-summary-count">${data.total} Class${data.total > 1 ? 'es' : ''}</span>
        </div>
        <div style="display: flex; flex-wrap: wrap; gap: 0.35rem; width: 100%;">
          ${subBadges.join('')}
        </div>
      `;
      studentTallyContainer.appendChild(tallyItem);
    });

    // 3. Populate Main Detailed Table (duplicate detection per scheduled occurrence)
    const occurrenceCounts = {};
    const getOccurrenceKey = report => {
      const scheduledDate = report.class_type === 'Make-up Class' && report.makeup_date
        ? report.makeup_date
        : report.class_date;
      return report.lesson_slot_id
        ? `slot:${report.lesson_slot_id}|${scheduledDate}`
        : `legacy:${(report.student_name || '').trim().toLowerCase()}|${(report.subject || '').trim().toLowerCase()}|${report.class_date}`;
    };
    reports.forEach(r => {
      const key = getOccurrenceKey(r);
      occurrenceCounts[key] = (occurrenceCounts[key] || 0) + 1;
    });

    let duplicateRowCount = 0;
    reportsTableBody.innerHTML = '';
    reports.forEach(report => {
      const row = document.createElement('tr');
      const key = getOccurrenceKey(report);
      const isDuplicate = occurrenceCounts[key] > 1;
      if (isDuplicate) {
        row.classList.add('duplicate-row');
        duplicateRowCount += 1;
      }

      const tagClass = report.assignment_given === 'Yes' ? 'tag tag-yes' : 'tag tag-no';
      const dupBadge = isDuplicate ? '<div style="margin-top: 0.25rem;"><span class="tag tag-duplicate" style="margin-left: 0;" title="Multiple reports reference the same scheduled lesson occurrence">Duplicate Lesson</span></div>' : '';
      
      row.innerHTML = `
        <td data-label="Date" style="font-weight: 500;">${formatDateLabel(report.class_date)}</td>
        <td data-label="Student" style="font-weight: 600; color: var(--primary);">${escapeHTML(report.student_name)}${dupBadge}</td>
        <td data-label="Class Type">${renderClassTypeBadge(report.class_type, report.makeup_date, report.makeup_month)}</td>
        <td data-label="Lesson Category">${escapeHTML(report.lesson_category || 'Individual')}</td>
        <td data-label="Subject">${escapeHTML(report.subject)}</td>
        <td data-label="Topic">${escapeHTML(report.topic)}</td>
        <td data-label="Assignment" style="text-align: center;">
          <span class="${tagClass}">${report.assignment_given}</span>
        </td>
        <td data-label="Parent Email">
          <span class="tag ${report.parent_email_status === 'sent' ? 'tag-yes' : 'tag-no'}">${escapeHTML(report.parent_email_status || 'pending')}</span>
          ${report.parent_email_status === 'failed' ? '<button type="button" class="btn-retry-parent-email btn btn-outline" style="width:auto;padding:0.25rem 0.45rem;font-size:0.72rem;margin-top:0.3rem;">Retry</button>' : ''}
        </td>
        <td data-label="Details" class="no-print" style="text-align: center;">
          <button class="btn btn-outline btn-view-report" style="width: auto; padding: 0.35rem 0.75rem; font-size: 0.85rem;" data-id="${report.id}">
            View
          </button>
        </td>
      `;
      
      row.querySelector('.btn-view-report').addEventListener('click', () => {
        openDetailModal(report);
      });
      const retryButton = row.querySelector('.btn-retry-parent-email');
      if (retryButton) {
        retryButton.addEventListener('click', async () => {
          retryButton.disabled = true;
          retryButton.textContent = 'Sending...';
          const { error } = await supabase.functions.invoke('send-parent-report', {
            body: { report_id: report.id, tutor_copy: false }
          });
          if (error) {
            retryButton.disabled = false;
            retryButton.textContent = 'Retry';
            alert(`Parent email retry failed: ${error.message}`);
            return;
          }
          report.parent_email_status = 'sent';
          retryButton.parentElement.querySelector('.tag').textContent = 'sent';
          retryButton.parentElement.querySelector('.tag').className = 'tag tag-yes';
          retryButton.remove();
        });
      }

      reportsTableBody.appendChild(row);
    });

    if (duplicateNotice) {
      if (duplicateRowCount > 0) {
        duplicateNotice.textContent = `${duplicateRowCount} potential duplicate scheduled lessons`;
        duplicateNotice.style.display = 'inline-block';
      } else {
        duplicateNotice.style.display = 'none';
      }
    }

    // 4. Update Print Header placeholders
    printTutorName.textContent = tutorName;
    printMonth.textContent = formatMonthLabel(month);
    printExportDate.textContent = new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
    printTotalClasses.textContent = totalClassesCount;
  }

  // -------------------------------------------------------------
  // DETAIL MODAL OVERLAY TRIGGER
  // -------------------------------------------------------------
  function openDetailModal(report) {
    detailTutor.textContent = report.tutor_name;
    detailStudent.textContent = report.student_name;
    detailDate.textContent = formatDateLabel(report.class_date);
    
    const classType = report.class_type || 'Regular Class';
    detailClassType.textContent = classType;
    detailLessonCategory.textContent = report.lesson_category || 'Individual';
    detailParentEmailStatus.textContent = report.parent_email_status || 'pending';
    if (detailTutorCopyStatus) {
      const copyStatus = report.tutor_copy_status || (report.tutor_copy_requested ? 'pending' : 'not_requested');
      detailTutorCopyStatus.textContent = copyStatus === 'not_requested' ? 'Not requested' : copyStatus;
    }
    
    if (classType === 'Make-up Class' && (report.makeup_date || report.makeup_month)) {
      detailMakeupForGroup.style.display = 'block';
      detailMakeupFor.textContent = getMakeupForLabel(report);
    } else {
      detailMakeupForGroup.style.display = 'none';
    }

    detailSubject.textContent = report.subject;
    detailTopic.textContent = report.topic;
    
    if (report.assignment_given === 'Yes') {
      detailAssignment.textContent = report.assignment_details || 'N/A';
    } else {
      detailAssignment.textContent = 'No assignment was given for this lesson.';
    }

    detailObservation.textContent = report.learner_observation;
    detailFeedback.textContent = report.other_feedback || 'No extra feedback provided.';

    if (detailAuditSection && detailAuditList) {
      detailAuditSection.style.display = 'none';
      detailAuditList.innerHTML = '';
      supabase
        .from('report_audit_log')
        .select('edited_by_role, edited_by_name, reason, previous_values, new_values, created_at')
        .eq('report_id', report.id)
        .order('created_at', { ascending: false })
        .then(({ data, error }) => {
          if (error || !data || data.length === 0) return;
          detailAuditSection.style.display = 'block';
          detailAuditList.innerHTML = data.map(entry => {
            const when = new Date(entry.created_at).toLocaleString('en-GB');
            const prev = entry.previous_values || {};
            const next = entry.new_values || {};
            const changedFields = Object.keys(next).filter(k => String(prev[k] ?? '') !== String(next[k] ?? ''));
            const diffs = changedFields.map(k =>
              `<div style="font-size:0.8rem;"><strong>${escapeHTML(k)}:</strong> <span style="text-decoration:line-through;color:var(--danger);">${escapeHTML(String(prev[k] ?? '-'))}</span> → <span style="color:var(--success);font-weight:600;">${escapeHTML(String(next[k] ?? '-'))}</span></div>`
            ).join('');
            return `
              <div style="background:#f8fafc;border:1px solid var(--border);border-radius:6px;padding:0.65rem 0.8rem;">
                <div style="font-size:0.82rem;font-weight:600;color:var(--text-main);">
                  ${escapeHTML(entry.edited_by_name)} (${escapeHTML(entry.edited_by_role)}) · <span style="color:var(--text-muted);font-weight:400;">${escapeHTML(when)}</span>
                </div>
                <div style="font-size:0.82rem;color:var(--text-muted);margin:0.2rem 0 0.35rem;">Reason: ${escapeHTML(entry.reason)}</div>
                ${diffs || '<div style="font-size:0.8rem;color:var(--text-muted);">No field values changed.</div>'}
              </div>
            `;
          }).join('');
        });
    }

    detailModalOverlay.classList.add('show');
  }

  closeDetailBtn.addEventListener('click', () => {
    detailModalOverlay.classList.remove('show');
  });

  detailModalOverlay.addEventListener('click', (e) => {
    if (e.target === detailModalOverlay) {
      detailModalOverlay.classList.remove('show');
    }
  });

  // -------------------------------------------------------------
  // DOWNLOAD PDF (BROWSER PRINT INTEGRATION)
  // -------------------------------------------------------------
  downloadPdfBtn.addEventListener('click', () => {
    window.print();
  });

  // -------------------------------------------------------------
  // DOWNLOAD EXCEL - SINGLE TUTOR REPORT
  // -------------------------------------------------------------
  downloadExcelBtn.addEventListener('click', () => {
    if (currentFetchedReports.length === 0) return;

    const tutor = currentTutorFilter;
    const month = currentMonthFilter;

    // Create workbook
    const wb = XLSX.utils.book_new();

    // 1. Sheet 1: INVOICE SUMMARY
    const summaryData = [];
    summaryData.push(['GIANT STRIDES ONLINE SCHOOL']);
    summaryData.push(['TUTOR LESSON INVOICE SUMMARY']);
    summaryData.push([]);
    summaryData.push(['Tutor Name:', tutor]);
    summaryData.push(['Report Month:', formatMonthLabel(month)]);
    summaryData.push(['Total Classes Held:', currentFetchedReports.length]);
    summaryData.push([]);
    summaryData.push(['Student Name', 'Regular Classes', 'Make-up Classes', 'Extra/Assessment Classes', 'Total Classes', 'Make-up Class Details']);

    // Tally classes per student
    const studentTally = {};
    currentFetchedReports.forEach(r => {
      const student = r.student_name;
      if (!studentTally[student]) {
        studentTally[student] = { total: 0, regular: 0, makeup: 0, makeupLabels: [], extra: 0 };
      }
      studentTally[student].total += 1;
      const type = r.class_type || 'Regular Class';
      if (type === 'Regular Class') studentTally[student].regular += 1;
      else if (type === 'Make-up Class') {
        studentTally[student].makeup += 1;
        const label = getMakeupForLabel(r);
        if (label) studentTally[student].makeupLabels.push(label);
      } else if (type === 'Extra/Assessment Class') studentTally[student].extra += 1;
    });

    Object.keys(studentTally).sort().forEach(student => {
      const d = studentTally[student];
      const makeupNotes = [...new Set(d.makeupLabels)].join(', ') || '';
      summaryData.push([student, d.regular, d.makeup, d.extra, d.total, makeupNotes]);
    });

    const wsSummary = XLSX.utils.aoa_to_sheet(summaryData);
    XLSX.utils.book_append_sheet(wb, wsSummary, 'Invoice Summary');

    // 2. Sheet 2: DETAILED RECORDS
    const detailedData = [
      ['Date of Class', 'Student Name', 'Class Type', 'Make-up For', 'Subject / Skill', 'Topic Covered', 'Assignment Given', 'Assignment Details', 'Learner Observation', 'Other Feedback']
    ];

    const cronoReports = [...currentFetchedReports].sort((a,b) => a.class_date.localeCompare(b.class_date));

    cronoReports.forEach(r => {
      detailedData.push([
        r.class_date,
        r.student_name,
        r.class_type || 'Regular Class',
        getMakeupForLabel(r),
        r.subject,
        r.topic,
        r.assignment_given,
        r.assignment_details || '',
        r.learner_observation,
        r.other_feedback || ''
      ]);
    });

    const wsDetails = XLSX.utils.aoa_to_sheet(detailedData);
    XLSX.utils.book_append_sheet(wb, wsDetails, 'Lesson Records');

    // Save File
    const sanitizedTutor = tutor.replace(/[^a-z0-9]/gi, '_').toLowerCase();
    XLSX.writeFile(wb, `gs_invoice_${sanitizedTutor}_${month}.xlsx`);
  });

  // -------------------------------------------------------------
  // EXPORT ALL TUTORS FOR MONTH AT ONCE (Supabase Master Pull)
  // -------------------------------------------------------------
  exportAllExcelBtn.addEventListener('click', async () => {
    const month = exportAllMonth.value;
    if (!month) {
      alert('Please select a month to export.');
      return;
    }

    try {
      exportAllExcelBtn.disabled = true;
      exportAllExcelBtn.textContent = 'Exporting...';

      const { data: reports, error } = await supabase
        .from('reports')
        .select('*')
        .like('class_date', `${month}%`)
        .order('tutor_name', { ascending: true })
        .order('class_date', { ascending: false });

      if (error) throw error;

      if (!reports || reports.length === 0) {
        alert(`No lesson reports found in the system for ${formatMonthLabel(month)}.`);
        return;
      }

      const wb = XLSX.utils.book_new();

      // 1. Sheet 1: INVOICE SUMMARIES INDEX
      // Group lessons by Tutor -> Student -> Breakdown
      const tutorStudentTally = {};
      reports.forEach(r => {
        const t = r.tutor_name;
        const s = r.student_name;
        if (!tutorStudentTally[t]) tutorStudentTally[t] = {};
        if (!tutorStudentTally[t][s]) {
          tutorStudentTally[t][s] = { total: 0, regular: 0, makeup: 0, makeupLabels: [], extra: 0 };
        }
        tutorStudentTally[t][s].total += 1;
        const type = r.class_type || 'Regular Class';
        if (type === 'Regular Class') tutorStudentTally[t][s].regular += 1;
        else if (type === 'Make-up Class') {
          tutorStudentTally[t][s].makeup += 1;
          const label = getMakeupForLabel(r);
          if (label) tutorStudentTally[t][s].makeupLabels.push(label);
        } else if (type === 'Extra/Assessment Class') tutorStudentTally[t][s].extra += 1;
      });

      const summaryData = [
        ['GIANT STRIDES ONLINE SCHOOL'],
        [`MASTER TUTOR INVOICES INDEX - ${formatMonthLabel(month)}`],
        [],
        ['Tutor Name', 'Student Name', 'Regular Classes', 'Make-up Classes', 'Extra/Assessment Classes', 'Total Classes', 'Make-up Details']
      ];

      Object.keys(tutorStudentTally).sort().forEach(tutor => {
        const students = tutorStudentTally[tutor];
        Object.keys(students).sort().forEach(student => {
          const d = students[student];
          const makeupNotes = [...new Set(d.makeupLabels)].join(', ') || '';
          summaryData.push([tutor, student, d.regular, d.makeup, d.extra, d.total, makeupNotes]);
        });
      });

      const wsSummary = XLSX.utils.aoa_to_sheet(summaryData);
      XLSX.utils.book_append_sheet(wb, wsSummary, 'All Invoices Index');

      // 2. Sheet 2: FULL DATA SHEET
      const detailedData = [
        ['Tutor Name', 'Date of Class', 'Student Name', 'Class Type', 'Make-up For', 'Subject / Skill', 'Topic Covered', 'Assignment Given', 'Assignment Details', 'Learner Observation', 'Other Feedback']
      ];

      reports.forEach(r => {
        detailedData.push([
          r.tutor_name,
          r.class_date,
          r.student_name,
          r.class_type || 'Regular Class',
          getMakeupForLabel(r),
          r.subject,
          r.topic,
          r.assignment_given,
          r.assignment_details || '',
          r.learner_observation,
          r.other_feedback || ''
        ]);
      });

      const wsDetails = XLSX.utils.aoa_to_sheet(detailedData);
      XLSX.utils.book_append_sheet(wb, wsDetails, 'All Lesson Records');

      XLSX.writeFile(wb, `gs_master_report_${month}.xlsx`);

    } catch (err) {
      alert(err.message);
    } finally {
      exportAllExcelBtn.disabled = false;
      exportAllExcelBtn.textContent = 'Export Master Excel';
    }
  });

  // -------------------------------------------------------------
  // TAB 2: DAILY / MONTHLY CHECKLIST SUBMISSIONS
  // -------------------------------------------------------------
  if (checklistModeDateBtn && checklistModeMonthBtn) {
    checklistModeDateBtn.addEventListener('click', () => {
      checklistMode = 'date';
      checklistModeDateBtn.classList.add('active');
      checklistModeMonthBtn.classList.remove('active');
      checklistDateGroup.style.display = 'block';
      checklistMonthGroup.style.display = 'none';
      checkAttendanceBtn.textContent = 'Check Date';
      checklistSubtitle.textContent = 'Verify which active tutors submitted class reports and who missed submissions for a specific date.';
    });

    checklistModeMonthBtn.addEventListener('click', () => {
      checklistMode = 'month';
      checklistModeMonthBtn.classList.add('active');
      checklistModeDateBtn.classList.remove('active');
      checklistDateGroup.style.display = 'none';
      checklistMonthGroup.style.display = 'block';
      checkAttendanceBtn.textContent = 'Check Month';
      checklistSubtitle.textContent = 'Verify which active tutors have submitted at least once this month vs. those who have not submitted yet.';
    });
  }

  checkAttendanceBtn.addEventListener('click', loadChecklist);

  async function loadChecklist() {
    const isMonthMode = checklistMode === 'month';
    const targetVal = isMonthMode ? attendanceMonth.value : attendanceDate.value;
    if (!targetVal) {
      alert(isMonthMode ? 'Please select a month.' : 'Please select a date.');
      return;
    }

    try {
      checkAttendanceBtn.disabled = true;
      checkAttendanceBtn.textContent = 'Checking...';

      let reportsQuery = supabase.from('reports').select('tutor_name');
      reportsQuery = isMonthMode
        ? reportsQuery.like('class_date', `${targetVal}%`)
        : reportsQuery.eq('class_date', targetVal);

      const { data: reports, error: reportsError } = await reportsQuery;
      if (reportsError) throw reportsError;
      const submittedTutors = reports.map(r => r.tutor_name);

      let tutorsQuery = await supabase
        .from('tutors')
        .select(supportsTutorStatus ? 'name, status' : 'name')
        .order('name', { ascending: true });

      if (tutorsQuery.error && tutorsQuery.error.message && tutorsQuery.error.message.includes('status')) {
        supportsTutorStatus = false;
        tutorsQuery = await supabase.from('tutors').select('name').order('name', { ascending: true });
      }
      if (tutorsQuery.error) throw tutorsQuery.error;

      const activeTutors = (tutorsQuery.data || []).filter(t => t.status !== 'inactive');
      const submittedSet = new Set(submittedTutors.map(name => name.toLowerCase()));
      const submittedList = activeTutors.filter(t => submittedSet.has(t.name.toLowerCase())).map(t => t.name);
      const notSubmittedList = activeTutors.filter(t => !submittedSet.has(t.name.toLowerCase())).map(t => t.name);

      attendanceResults.style.display = 'grid';

      listSubmitted.innerHTML = '';
      countSubmitted.textContent = submittedList.length;
      if (submittedList.length === 0) {
        listSubmitted.innerHTML = `<li class="attendance-item text-muted">${isMonthMode ? 'No reports submitted for this month.' : 'No reports submitted on this date.'}</li>`;
      } else {
        submittedList.forEach(tutor => {
          const li = document.createElement('li');
          li.className = 'attendance-item submitted';
          li.textContent = tutor;
          listSubmitted.appendChild(li);
        });
      }

      listMissing.innerHTML = '';
      countMissing.textContent = notSubmittedList.length;
      lastMissingList = notSubmittedList;
      lastChecklistPeriodLabel = isMonthMode ? formatMonthLabel(targetVal) : formatDateLabel(targetVal);

      if (downloadMissingBtn) {
        downloadMissingBtn.style.display = notSubmittedList.length > 0 ? 'inline-block' : 'none';
      }

      if (notSubmittedList.length === 0) {
        listMissing.innerHTML = '<li class="attendance-item text-muted">All active tutors have submitted reports.</li>';
      } else {
        notSubmittedList.forEach(tutor => {
          const li = document.createElement('li');
          li.className = 'attendance-item missing';
          li.textContent = tutor;
          listMissing.appendChild(li);
        });
      }

    } catch (err) {
      alert(err.message);
    } finally {
      checkAttendanceBtn.disabled = false;
      checkAttendanceBtn.textContent = checklistMode === 'month' ? 'Check Month' : 'Check Date';
    }
  }

  if (downloadMissingBtn) {
    downloadMissingBtn.addEventListener('click', () => {
      if (!lastMissingList || lastMissingList.length === 0) return;
      const rows = lastMissingList.map((name, idx) => ({
        'S/N': idx + 1,
        'Tutor Name': name,
        'Period': lastChecklistPeriodLabel,
        'Status': 'No Submission Yet'
      }));
      const ws = XLSX.utils.json_to_sheet(rows);
      ws['!cols'] = [{ wch: 6 }, { wch: 30 }, { wch: 20 }, { wch: 20 }];
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'Missing Submissions');
      const safeLabel = (lastChecklistPeriodLabel || 'checklist').replace(/[^a-z0-9]+/gi, '_');
      XLSX.writeFile(wb, `Missing_Submissions_${safeLabel}.xlsx`);
    });
  }

  // -------------------------------------------------------------
  // TAB 3: TUTORS DIRECTORY DATABASE CONTROL (Supabase CRUD & Bulk)
  // -------------------------------------------------------------
  
  // Subtab switching
  subtabSingleBtn.addEventListener('click', () => {
    subtabSingleBtn.classList.add('active');
    subtabBulkBtn.classList.remove('active');
    singleTutorView.style.display = 'block';
    bulkTutorView.style.display = 'none';
  });

  subtabBulkBtn.addEventListener('click', () => {
    subtabBulkBtn.classList.add('active');
    subtabSingleBtn.classList.remove('active');
    singleTutorView.style.display = 'none';
    bulkTutorView.style.display = 'block';
    bulkTutorInput.focus();
  });

  // Bulk input parser supporting text, Excel tabs, CSV, and Markdown tables
  function parseBulkInput(text) {
    if (!text || !text.trim()) return [];
    
    const lines = text.split(/\r?\n/);
    const existingNames = new Set(existingTutorsList.map(t => t.name.toLowerCase().trim()));
    const seenInBatch = new Set();
    const parsed = [];

    const emailRegex = /([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/;

    lines.forEach(line => {
      let trimmedLine = line.trim();
      if (!trimmedLine) return;

      // Ignore markdown table divider lines (e.g. |---|---|) or pure punctuation lines
      if (/^\|?[\s\-:|]+\|?$/.test(trimmedLine)) return;
      if (/^\|?\s*#?\s*\|\s*name\s*\|\s*email\s*\|?$/i.test(trimmedLine)) return;

      let name = '';
      let email = '';

      const emailMatch = trimmedLine.match(emailRegex);
      if (emailMatch) {
        email = emailMatch[1].trim();
        // Remove email, then clean up delimiters including pipes |, quotes, brackets
        name = trimmedLine.replace(emailMatch[0], '')
          .replace(/[|<>()[\]{},:;\-–\t]/g, ' ')
          .replace(/\s+/g, ' ')
          .trim();
      } else {
        if (trimmedLine.includes('|')) {
          const parts = trimmedLine.split('|').map(p => p.trim()).filter(Boolean);
          if (parts.length >= 2 && /^\d+$/.test(parts[0])) {
            name = parts[1];
            if (parts.length >= 3 && parts[2].includes('@')) email = parts[2];
          } else {
            name = parts[0] || '';
            if (parts.length > 1 && parts[1].includes('@')) email = parts[1];
          }
        } else if (trimmedLine.includes('\t')) {
          const parts = trimmedLine.split('\t').map(p => p.trim()).filter(Boolean);
          name = parts[0] || '';
          if (parts.length > 1 && parts[1].includes('@')) email = parts[1];
        } else if (trimmedLine.includes(',')) {
          const parts = trimmedLine.split(',').map(p => p.trim()).filter(Boolean);
          name = parts[0] || '';
          if (parts.length > 1 && parts[1].includes('@')) email = parts[1];
        } else if (trimmedLine.includes(' - ')) {
          const parts = trimmedLine.split(' - ').map(p => p.trim()).filter(Boolean);
          name = parts[0] || '';
          if (parts.length > 1 && parts[1].includes('@')) email = parts[1];
        } else {
          name = trimmedLine;
        }
      }

      // Strip leading numbers e.g. "1.", "1 -", "1 ", or "#"
      name = name.replace(/^#?\s*\d+[\.\)\-\:\s]+\s*/, '')
        .replace(/[|]/g, '')
        .trim();

      // Skip header keywords if pasted
      if (/^(name|tutor|tutor name|email|#)$/i.test(name)) return;

      if (name.length > 0) {
        const lowerName = name.toLowerCase();
        const isDuplicateInBatch = seenInBatch.has(lowerName);
        const isAlreadyRegistered = existingNames.has(lowerName);
        
        seenInBatch.add(lowerName);

        parsed.push({
          name,
          email: email || null,
          isAlreadyRegistered,
          isDuplicateInBatch
        });
      }
    });

    return parsed;
  }

  function updateBulkPreview() {
    const text = bulkTutorInput.value;
    const parsed = parseBulkInput(text);

    if (parsed.length === 0) {
      bulkPreviewContainer.style.display = 'none';
      bulkBadgeCount.style.display = 'none';
      return;
    }

    bulkPreviewContainer.style.display = 'block';
    bulkBadgeCount.style.display = 'inline-block';
    bulkBadgeCount.textContent = `${parsed.length} Detected`;

    const newTutors = parsed.filter(p => !p.isAlreadyRegistered && !p.isDuplicateInBatch);
    const hasDuplicates = parsed.some(p => p.isAlreadyRegistered || p.isDuplicateInBatch);

    bulkValidCount.textContent = newTutors.length;
    bulkExistingWarning.style.display = hasDuplicates ? 'inline' : 'none';

    bulkPreviewList.innerHTML = '';
    parsed.slice(0, 50).forEach(item => {
      const tr = document.createElement('tr');
      tr.style.borderBottom = '1px solid var(--border)';
      
      let statusBadge = '';
      if (item.isAlreadyRegistered) {
        statusBadge = '<span class="tag tag-no" style="font-size: 0.72rem;">Already Registered</span>';
      } else if (item.isDuplicateInBatch) {
        statusBadge = '<span class="tag tag-no" style="font-size: 0.72rem;">Duplicate in List</span>';
      } else {
        statusBadge = '<span class="tag tag-yes" style="font-size: 0.72rem;">Ready to Add</span>';
      }

      tr.innerHTML = `
        <td style="padding: 0.35rem 0.5rem; font-weight: 500;">${escapeHTML(item.name)}</td>
        <td style="padding: 0.35rem 0.5rem; color: var(--text-muted);">${item.email ? escapeHTML(item.email) : '<span style="font-style:italic;color:#a0aec0;">No email</span>'}</td>
        <td style="padding: 0.35rem 0.5rem; text-align: right;">${statusBadge}</td>
      `;
      bulkPreviewList.appendChild(tr);
    });

    if (parsed.length > 50) {
      const tr = document.createElement('tr');
      tr.innerHTML = `<td colspan="3" style="padding: 0.4rem; text-align: center; color: var(--text-muted); font-style: italic;">...and ${parsed.length - 50} more</td>`;
      bulkPreviewList.appendChild(tr);
    }
  }

  bulkTutorInput.addEventListener('input', updateBulkPreview);

  btnClearBulk.addEventListener('click', () => {
    bulkTutorInput.value = '';
    bulkPreviewContainer.style.display = 'none';
    bulkBadgeCount.style.display = 'none';
    bulkStatusBanner.style.display = 'none';
  });

  btnProcessBulk.addEventListener('click', async () => {
    const text = bulkTutorInput.value;
    const parsed = parseBulkInput(text);

    if (parsed.length === 0) {
      alert('Please paste at least one tutor name into the box.');
      return;
    }

    const toInsert = parsed
      .filter(p => !p.isAlreadyRegistered && !p.isDuplicateInBatch)
      .map(p => ({
        name: p.name,
        ...(p.email ? { email: p.email } : {})
      }));

    if (toInsert.length === 0) {
      bulkStatusBanner.style.display = 'block';
      bulkStatusBanner.style.backgroundColor = '#fff5f5';
      bulkStatusBanner.style.color = '#9b2c2c';
      bulkStatusBanner.style.border = '1px solid #fed7d7';
      bulkStatusBanner.textContent = 'All tutors in your list are already registered in the directory.';
      return;
    }

    try {
      btnProcessBulk.disabled = true;
      btnProcessBulk.textContent = 'Importing...';

      const { data, error } = await supabase
        .from('tutors')
        .insert(toInsert);

      if (error) throw error;

      bulkStatusBanner.style.display = 'block';
      bulkStatusBanner.style.backgroundColor = '#ebfaf0';
      bulkStatusBanner.style.color = '#276749';
      bulkStatusBanner.style.border = '1px solid #c6f6d5';
      bulkStatusBanner.innerHTML = `<strong>Success!</strong> Successfully added ${toInsert.length} new tutor${toInsert.length > 1 ? 's' : ''} to the directory.`;

      bulkTutorInput.value = '';
      bulkPreviewContainer.style.display = 'none';
      bulkBadgeCount.style.display = 'none';

      await loadTutorsDirectory();
      await loadTutorDropdowns();

    } catch (err) {
      bulkStatusBanner.style.display = 'block';
      bulkStatusBanner.style.backgroundColor = '#fff5f5';
      bulkStatusBanner.style.color = '#9b2c2c';
      bulkStatusBanner.style.border = '1px solid #fed7d7';
      bulkStatusBanner.textContent = `Import failed: ${err.message}`;
    } finally {
      btnProcessBulk.disabled = false;
      btnProcessBulk.textContent = 'Import All Tutors';
    }
  });

  const tutorDirectorySearch = document.getElementById('tutorDirectorySearch');

  function renderTutorDirectoryList(tutors) {
    tutorListContainer.innerHTML = '';

    if (!tutors || tutors.length === 0) {
      tutorListContainer.innerHTML = '<p style="padding: 1.5rem; text-align: center; color: var(--text-muted);">No matching tutors found.</p>';
      return;
    }

    tutors.forEach(tutor => {
      const isInactive = tutor.status === 'inactive';
      const item = document.createElement('div');
      item.className = 'tutor-list-item';
      item.innerHTML = `
        <div style="display: flex; flex-direction: column; gap: 0.15rem;">
          <span style="font-weight: 500; color: ${isInactive ? 'var(--text-muted)' : 'var(--text-main)'};">${escapeHTML(tutor.name)}</span>
          ${tutor.email ? `<span style="font-size: 0.8rem; color: var(--text-muted);">${escapeHTML(tutor.email)}</span>` : '<span style="font-size: 0.75rem; color: #cbd5e0; font-style: italic;">No email</span>'}
        </div>
        <div style="display: flex; align-items: center; gap: 0.5rem;">
          <button type="button" class="btn-edit-tutor-email btn btn-outline" data-id="${tutor.id}" data-email="${escapeHTML(tutor.email || '')}" style="width: auto; padding: 0.25rem 0.55rem; font-size: 0.75rem;">Email</button>
          <button type="button" class="status-toggle-btn ${isInactive ? 'inactive' : 'active'}" title="Click to toggle Active/Inactive" data-id="${tutor.id}" data-status="${isInactive ? 'inactive' : 'active'}">
            ${isInactive ? 'Inactive' : 'Active'}
          </button>
          <button class="btn-delete" title="Delete Tutor" data-id="${tutor.id}" data-name="${escapeHTML(tutor.name)}">
            <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" fill="currentColor" viewBox="0 0 16 16">
              <path d="M5.5 5.5A.5.5 0 0 1 6 6v6a.5.5 0 0 1-1 0V6a.5.5 0 0 1 .5-.5zm2.5 0a.5.5 0 0 1 .5.5v6a.5.5 0 0 1-1 0V6a.5.5 0 0 1 .5-.5zm3 .5a.5.5 0 0 0-1 0v6a.5.5 0 0 0 1 0V6z"/>
              <path fill-rule="evenodd" d="M14.5 3a1 1 0 0 1-1 1H13v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V4h-.5a1 1 0 0 1-1-1V2a1 1 0 0 1 1-1H6a1 1 0 0 1 1-1h2a1 1 0 0 1 1 1h3.5a1 1 0 0 1 1 1v1zM4.118 4 4 4.059V13a1 1 0 0 0 1 1h6a1 1 0 0 0 1-1V4.059L11.882 4H4.118zM2.5 3V2h11v1h-11z"/>
            </svg>
          </button>
        </div>
      `;

      item.querySelector('.btn-edit-tutor-email').addEventListener('click', async event => {
        const button = event.currentTarget;
        const email = prompt(`Email address for ${tutor.name}:`, button.dataset.email || '');
        if (email === null) return;
        const cleanEmail = email.trim();
        if (cleanEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
          alert('Enter a valid email address or leave it blank.');
          return;
        }
        try {
          button.disabled = true;
          const changes = { email: cleanEmail || null };
          if (cleanEmail.toLowerCase() !== (tutor.email || '').trim().toLowerCase()) {
            changes.auth_user_id = null;
          }
          const { error } = await supabase.from('tutors').update(changes).eq('id', tutor.id);
          if (error) throw error;
          await loadTutorsDirectory();
        } catch (error) {
          alert(error.message || 'Unable to update tutor email.');
        } finally {
          button.disabled = false;
        }
      });

      item.querySelector('.status-toggle-btn').addEventListener('click', async (e) => {
        const btn = e.currentTarget;
        const tutorId = btn.getAttribute('data-id');
        const currentStatus = btn.getAttribute('data-status');
        const nextStatus = currentStatus === 'inactive' ? 'active' : 'inactive';

        if (!supportsTutorStatus) {
          alert('Please run this SQL in your Supabase SQL Editor first:\n\nALTER TABLE tutors ADD COLUMN IF NOT EXISTS status VARCHAR(20) DEFAULT \'active\';');
          return;
        }

        try {
          btn.disabled = true;
          const { error: updateError } = await supabase
            .from('tutors')
            .update({ status: nextStatus })
            .eq('id', tutorId);

          if (updateError) throw updateError;
          await loadTutorsDirectory();
        } catch (err) {
          alert(err.message);
        } finally {
          btn.disabled = false;
        }
      });

      item.querySelector('.btn-delete').addEventListener('click', async (e) => {
        const tutorId = e.currentTarget.getAttribute('data-id');
        const name = e.currentTarget.getAttribute('data-name');
        
        if (confirm(`Are you sure you want to remove "${name}" from the active directory?\n\nNote: This will not delete their past submitted reports, but their name will no longer appear in selection checklists.`)) {
          try {
            const { error: deleteError } = await supabase
              .from('tutors')
              .delete()
              .eq('id', tutorId);

            if (deleteError) throw deleteError;
            
            await loadTutorsDirectory();
            await loadTutorDropdowns();
          } catch (err) {
            alert(err.message);
          }
        }
      });

      tutorListContainer.appendChild(item);
    });
  }

  if (tutorDirectorySearch) {
    tutorDirectorySearch.addEventListener('input', () => {
      const q = tutorDirectorySearch.value.toLowerCase().trim();
      if (!q) {
        renderTutorDirectoryList(existingTutorsList);
      } else {
        const filtered = existingTutorsList.filter(t => 
          t.name.toLowerCase().includes(q) || (t.email && t.email.toLowerCase().includes(q))
        );
        renderTutorDirectoryList(filtered);
      }
    });
  }

  async function loadTutorsDirectory() {
    tutorListSpinner.style.display = 'block';
    tutorListContainer.innerHTML = '';

    try {
      let query = await supabase
        .from('tutors')
        .select('id, name, email, status, auth_user_id')
        .order('name', { ascending: true });

      if (query.error && query.error.message && query.error.message.includes('status')) {
        supportsTutorStatus = false;
        query = await supabase
          .from('tutors')
          .select('id, name, email')
          .order('name', { ascending: true });
      } else if (!query.error) {
        supportsTutorStatus = true;
      }

      if (query.error) throw query.error;

      existingTutorsList = query.data || [];
      tutorDirectoryLoaded = true;

      if (tutorCountNumber) {
        tutorCountNumber.textContent = existingTutorsList.length;
      }

      const q = tutorDirectorySearch ? tutorDirectorySearch.value.toLowerCase().trim() : '';
      if (q) {
        const filtered = existingTutorsList.filter(t => 
          t.name.toLowerCase().includes(q) || (t.email && t.email.toLowerCase().includes(q))
        );
        renderTutorDirectoryList(filtered);
      } else {
        renderTutorDirectoryList(existingTutorsList);
      }
      populateAssignmentDropdowns();

    } catch (err) {
      tutorDirectoryLoaded = false;
      if (tutorCountNumber) tutorCountNumber.textContent = '0';
      tutorListContainer.innerHTML = `<p style="padding: 1.5rem; text-align: center; color: var(--danger);">${err.message}</p>`;
    } finally {
      tutorListSpinner.style.display = 'none';
    }
  }

  async function loadStudentsDirectory() {
    if (!studentDirectoryList) return;
    studentDirectoryList.innerHTML = '<p style="padding: 1rem; color: var(--text-muted);">Loading students...</p>';
    try {
      const [{ data: students, error: studentsError }, { data: guardians, error: guardiansError }] = await Promise.all([
        supabase.from('students').select('id, name, active').order('name', { ascending: true }),
        supabase.from('student_guardians').select('student_id, guardian_email')
      ]);
      if (studentsError) throw studentsError;
      if (guardiansError) throw guardiansError;

      const guardianEmails = new Map((guardians || []).map(item => [item.student_id, item.guardian_email]));
      studentDirectoryRows = (students || []).map(student => ({
        ...student,
        guardian_email: guardianEmails.get(student.id) || ''
      }));
      studentDirectoryLoaded = true;
      renderStudentDirectory();
      populateAssignmentDropdowns();
    } catch (error) {
      studentDirectoryLoaded = false;
      studentDirectoryList.innerHTML = `<p style="padding: 1rem; color: var(--danger);">${escapeHTML(error.message)}</p>`;
    }
  }

  function renderStudentDirectory() {
    const query = studentDirectorySearch.value.trim().toLowerCase();
    const filtered = studentDirectoryRows.filter(student =>
      student.name.toLowerCase().includes(query) ||
      student.guardian_email.toLowerCase().includes(query)
    );

    if (filtered.length === 0) {
      studentDirectoryList.innerHTML = '<p style="padding: 1rem; color: var(--text-muted);">No matching students.</p>';
      return;
    }

    studentDirectoryList.innerHTML = filtered.map(student => `
      <div class="tutor-list-item">
        <div style="display: flex; flex-direction: column; gap: 0.15rem; min-width: 0;">
          <strong>${escapeHTML(student.name)}${student.active ? '' : ' (Inactive)'}</strong>
          <span style="font-size: 0.82rem; color: var(--text-muted);">${escapeHTML(student.guardian_email || 'Guardian email missing')}</span>
        </div>
        <button type="button" class="btn btn-outline btn-edit-student" data-id="${escapeHTML(student.id)}" style="width: auto; padding: 0.3rem 0.65rem;">Edit</button>
      </div>
    `).join('');

    studentDirectoryList.querySelectorAll('.btn-edit-student').forEach(button => {
      button.addEventListener('click', () => {
        const student = studentDirectoryRows.find(item => item.id === button.dataset.id);
        if (!student) return;
        studentEditId.value = student.id;
        directoryStudentName.value = student.name;
        directoryGuardianEmail.value = student.guardian_email;
        directoryStudentActive.checked = student.active;
        saveStudentButton.textContent = 'Save student';
        cancelStudentEditButton.style.display = 'inline-block';
        studentDirectoryStatus.textContent = '';
        directoryStudentName.focus();
      });
    });
  }

  function clearStudentForm() {
    studentDirectoryForm.reset();
    studentEditId.value = '';
    directoryStudentActive.checked = true;
    saveStudentButton.textContent = 'Add student';
    cancelStudentEditButton.style.display = 'none';
    studentDirectoryStatus.textContent = '';
  }

  studentDirectorySearch.addEventListener('input', renderStudentDirectory);
  cancelStudentEditButton.addEventListener('click', clearStudentForm);
  studentDirectoryForm.addEventListener('submit', async event => {
    event.preventDefault();
    saveStudentButton.disabled = true;
    studentDirectoryStatus.textContent = 'Saving student record...';

    try {
      const name = directoryStudentName.value.trim();
      const guardianEmail = directoryGuardianEmail.value.trim();
      const active = directoryStudentActive.checked;
      const editingId = studentEditId.value;
      let studentId = editingId;

      if (editingId) {
        const { error } = await supabase
          .from('students')
          .update({ name, active })
          .eq('id', editingId);
        if (error) throw error;
      } else {
        const { data, error } = await supabase
          .from('students')
          .insert([{ name, active }])
          .select('id')
          .single();
        if (error) throw error;
        studentId = data.id;
      }

      const { error: guardianError } = await supabase
        .from('student_guardians')
        .upsert(
          { student_id: studentId, guardian_email: guardianEmail, updated_at: new Date().toISOString() },
          { onConflict: 'student_id' }
        );
      if (guardianError) throw guardianError;

      clearStudentForm();
      studentDirectoryStatus.textContent = 'Student and guardian contact saved.';
      await loadStudentsDirectory();
      await Promise.all([loadAssignments(), loadApprovedLessonSlots()]);
    } catch (error) {
      studentDirectoryStatus.textContent = error.message || 'Unable to save the student record.';
    } finally {
      saveStudentButton.disabled = false;
    }
  });

  // Add single tutor form handler
  addTutorForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const name = newTutorName.value.trim();
    const email = newTutorEmail ? newTutorEmail.value.trim() : '';

    const payload = { name };
    if (email) payload.email = email;

    try {
      const { data, error } = await supabase
        .from('tutors')
        .insert([payload]);

      if (error) {
        if (error.code === '23505' || error.message.includes('unique')) {
          throw new Error('Tutor already exists.');
        }
        throw error;
      }

      newTutorName.value = '';
      if (newTutorEmail) newTutorEmail.value = '';
      await loadTutorsDirectory();
      await loadTutorDropdowns();
      await loadAssignments();

    } catch (err) {
      alert(err.message);
    }
  });

  // -------------------------------------------------------------
  // TUTOR-STUDENT ASSIGNMENTS & COVER HISTORY
  // -------------------------------------------------------------
  const assignmentListContainer = document.getElementById('assignmentListContainer');
  const assignmentSearchInput = document.getElementById('assignmentSearchInput');
  const showAssignmentHistoryToggle = document.getElementById('showAssignmentHistoryToggle');
  const assignTutorForm = document.getElementById('assignTutorForm');
  const assignStudentSelect = document.getElementById('assignStudentSelect');
  const assignTutorSelect = document.getElementById('assignTutorSelect');
  const assignTypeSelect = document.getElementById('assignTypeSelect');
  const assignNotesInput = document.getElementById('assignNotesInput');
  const assignTutorBtn = document.getElementById('assignTutorBtn');
  const assignmentFormStatus = document.getElementById('assignmentFormStatus');
  let assignmentsRows = [];

  function populateAssignmentDropdowns() {
    if (assignStudentSelect) {
      const prevStudent = assignStudentSelect.value;
      assignStudentSelect.innerHTML = '<option value="" disabled selected>Select student...</option>';
      (studentDirectoryRows || [])
        .filter(s => s.active)
        .forEach(s => {
          const opt = document.createElement('option');
          opt.value = s.id;
          opt.textContent = s.name;
          assignStudentSelect.appendChild(opt);
        });
      if (prevStudent) assignStudentSelect.value = prevStudent;
    }

    if (assignTutorSelect) {
      const prevTutor = assignTutorSelect.value;
      assignTutorSelect.innerHTML = '<option value="" disabled selected>Select active tutor...</option>';
      (existingTutorsList || [])
        .filter(t => t.status !== 'inactive')
        .forEach(t => {
          const opt = document.createElement('option');
          opt.value = t.id;
          opt.textContent = t.name;
          assignTutorSelect.appendChild(opt);
        });
      if (prevTutor) assignTutorSelect.value = prevTutor;
    }
  }

  async function loadAssignments() {
    populateAssignmentDropdowns();
    if (!assignmentListContainer) return;

    assignmentListContainer.innerHTML = '<p style="padding: 1rem; color: var(--text-muted);">Loading assignments...</p>';
    try {
      const { data, error } = await supabase
        .from('tutor_student_assignments')
        .select('id, student_id, tutor_id, assignment_type, active, assigned_at, ended_at, notes')
        .order('assigned_at', { ascending: false });

      if (error) {
        if (error.message && error.message.includes('tutor_student_assignments')) {
          assignmentListContainer.innerHTML = '<p style="padding: 1rem; color: var(--text-muted);">Run <code>supabase_assignments_migration.sql</code> in Supabase SQL Editor to enable tutor-student assignments.</p>';
          return;
        }
        throw error;
      }

      const studentMap = new Map((studentDirectoryRows || []).map(s => [s.id, s.name]));
      const tutorMap = new Map((existingTutorsList || []).map(t => [Number(t.id), t.name]));

      assignmentsRows = (data || []).map(row => ({
        ...row,
        student_name: studentMap.get(row.student_id) || 'Unknown student',
        tutor_name: tutorMap.get(Number(row.tutor_id)) || 'Unknown tutor'
      }));

      renderAssignments();
    } catch (error) {
      assignmentListContainer.innerHTML = `<p style="padding: 1rem; color: var(--danger);">${escapeHTML(error.message)}</p>`;
    }
  }

  function renderAssignments() {
    if (!assignmentListContainer) return;
    const query = (assignmentSearchInput?.value || '').trim().toLowerCase();
    const showHistory = showAssignmentHistoryToggle?.checked === true;

    const filtered = assignmentsRows.filter(item => {
      if (!showHistory && !item.active) return false;
      if (!query) return true;
      return item.student_name.toLowerCase().includes(query) || item.tutor_name.toLowerCase().includes(query);
    });

    if (filtered.length === 0) {
      assignmentListContainer.innerHTML = `<p style="padding: 1rem; color: var(--text-muted);">${showHistory ? 'No assignment records found.' : 'No active assignments yet. Assign a tutor on the right.'}</p>`;
      return;
    }

    assignmentListContainer.innerHTML = filtered.map(item => {
      const typeLabel = item.assignment_type === 'cover' ? 'Temporary Cover' : 'Regular Tutor';
      const typeClass = item.assignment_type === 'cover' ? 'tag tag-makeup' : 'tag tag-regular';
      const assignedDate = item.assigned_at ? formatDateLabel(item.assigned_at.slice(0, 10)) : '-';
      const endedDate = item.ended_at ? formatDateLabel(item.ended_at.slice(0, 10)) : null;
      const meta = item.active
        ? `Assigned ${assignedDate}${item.notes ? ` · ${escapeHTML(item.notes)}` : ''}`
        : `Ended ${endedDate || '-'} (from ${assignedDate})${item.notes ? ` · ${escapeHTML(item.notes)}` : ''}`;

      return `
        <div class="tutor-list-item">
          <div style="display: flex; flex-direction: column; gap: 0.2rem; min-width: 0;">
            <div style="display: flex; align-items: center; gap: 0.45rem; flex-wrap: wrap;">
              <strong style="color: ${item.active ? 'var(--text-main)' : 'var(--text-muted)'};">${escapeHTML(item.student_name)}</strong>
              <span style="color: var(--text-muted);">→</span>
              <span style="font-weight: 500;">${escapeHTML(item.tutor_name)}</span>
              <span class="${typeClass}">${typeLabel}</span>
              ${item.active ? '' : '<span class="tag" style="background: #f1f5f9; color: #64748b;">Ended</span>'}
            </div>
            <span style="font-size: 0.8rem; color: var(--text-muted);">${meta}</span>
          </div>
          ${item.active ? `<button type="button" class="btn btn-outline btn-end-assignment" data-id="${escapeHTML(item.id)}" style="width: auto; padding: 0.3rem 0.65rem; font-size: 0.8rem;">End / Pause</button>` : ''}
        </div>
      `;
    }).join('');

    assignmentListContainer.querySelectorAll('.btn-end-assignment').forEach(btn => {
      btn.addEventListener('click', async () => {
        if (!confirm('End/pause this assignment? The student and all past reports will remain intact in history.')) return;
        try {
          btn.disabled = true;
          const { error } = await supabase
            .from('tutor_student_assignments')
            .update({ active: false, ended_at: new Date().toISOString() })
            .eq('id', btn.dataset.id);
          if (error) throw error;
          await Promise.all([loadAssignments(), loadApprovedLessonSlots()]);
        } catch (err) {
          alert(err.message);
        } finally {
          btn.disabled = false;
        }
      });
    });
  }

  if (assignmentSearchInput) assignmentSearchInput.addEventListener('input', renderAssignments);
  if (showAssignmentHistoryToggle) showAssignmentHistoryToggle.addEventListener('change', renderAssignments);

  if (assignTutorForm) {
    assignTutorForm.addEventListener('submit', async event => {
      event.preventDefault();
      const studentId = assignStudentSelect.value;
      const tutorId = Number(assignTutorSelect.value);
      const assignmentType = assignTypeSelect.value;
      const notes = assignNotesInput.value.trim();

      if (!studentId || !tutorId) return;

      assignTutorBtn.disabled = true;
      assignmentFormStatus.textContent = 'Saving assignment...';

      try {
        const { error: insertError } = await supabase
          .from('tutor_student_assignments')
          .insert([{
            student_id: studentId,
            tutor_id: tutorId,
            assignment_type: assignmentType,
            active: true,
            notes: notes || null
          }]);

        if (insertError) {
          if (insertError.code === '23505') {
            throw new Error('This tutor is already actively assigned to this student.');
          }
          throw insertError;
        }

        assignNotesInput.value = '';
        assignmentFormStatus.textContent = 'Assignment saved.';
        await Promise.all([loadAssignments(), loadApprovedLessonSlots()]);
      } catch (err) {
        assignmentFormStatus.textContent = err.message || 'Unable to save assignment.';
      } finally {
        assignTutorBtn.disabled = false;
      }
    });
  }

  // -------------------------------------------------------------
  // PENDING TUTOR ASSIGNMENT REQUESTS (APPROVE / DISMISS)
  // -------------------------------------------------------------
  const pendingRequestsBanner = document.getElementById('pendingRequestsBanner');
  const pendingRequestsCount = document.getElementById('pendingRequestsCount');
  const pendingRequestsList = document.getElementById('pendingRequestsList');

  async function loadAssignmentRequests() {
    if (!pendingRequestsBanner || !pendingRequestsList) return;
    const { data, error } = await supabase
      .from('student_assignment_requests')
      .select('id, tutor_id, tutor_name, student_name, request_type, notes, created_at')
      .eq('status', 'pending')
      .order('created_at', { ascending: false });

    if (error) {
      pendingRequestsBanner.style.display = 'block';
      pendingRequestsCount.textContent = '!';
      pendingRequestsList.innerHTML = `<p style="color: var(--danger); margin: 0;">Unable to load tutor requests: ${escapeHTML(error.message)}</p>`;
      return;
    }

    if (!data || data.length === 0) {
      pendingRequestsBanner.style.display = 'none';
      pendingRequestsList.innerHTML = '';
      return;
    }

    pendingRequestsBanner.style.display = 'block';
    pendingRequestsCount.textContent = data.length;

    pendingRequestsList.innerHTML = data.map(req => {
      const typeLabel = req.request_type === 'cover' ? 'Temporary Cover' : 'Regular Student';
      return `
        <div style="display: flex; justify-content: space-between; align-items: center; gap: 0.75rem; flex-wrap: wrap; background: #fff; padding: 0.65rem 0.85rem; border-radius: 6px; border: 1px solid #fde68a;">
          <div style="font-size: 0.88rem;">
            <strong>${escapeHTML(req.tutor_name)}</strong> requested <strong>${escapeHTML(req.student_name)}</strong>
            <span class="tag ${req.request_type === 'cover' ? 'tag-makeup' : 'tag-regular'}" style="margin-left: 0.35rem;">${typeLabel}</span>
            <div style="font-size: 0.78rem; color: var(--text-muted); margin-top: 0.2rem;">Requested ${formatDateLabel(req.created_at.slice(0, 10))}</div>
            ${req.notes ? `<div style="font-size: 0.8rem; color: var(--text-muted); margin-top: 0.2rem;">Note: ${escapeHTML(req.notes)}</div>` : ''}
          </div>
          <div style="display: flex; gap: 0.4rem;">
            <button type="button" class="btn btn-secondary btn-approve-request" data-id="${escapeHTML(req.id)}" data-student="${escapeHTML(req.student_name)}" style="width: auto; padding: 0.3rem 0.7rem; font-size: 0.8rem;">Approve</button>
            <button type="button" class="btn btn-outline btn-dismiss-request" data-id="${escapeHTML(req.id)}" style="width: auto; padding: 0.3rem 0.7rem; font-size: 0.8rem;">Dismiss</button>
          </div>
        </div>
      `;
    }).join('');

    pendingRequestsList.querySelectorAll('.btn-approve-request').forEach(btn => {
      btn.addEventListener('click', async () => {
        const reqId = btn.dataset.id;
        const studentName = btn.dataset.student;

        const existingStudent = (studentDirectoryRows || []).find(
          s => s.name.trim().toLowerCase() === studentName.trim().toLowerCase()
        );
        if (!existingStudent) {
          if (directoryStudentName) directoryStudentName.value = studentName;
          if (directoryGuardianEmail) directoryGuardianEmail.focus();
          alert(`"${studentName}" is not in the Student & Guardian Directory yet.\n\nPlease add "${studentName}" with their guardian email in the form above first, then click Approve.`);
          return;
        }

        try {
          btn.disabled = true;
          const { error: reviewError } = await supabase.rpc('review_student_assignment_request', {
            p_request_id: reqId,
            p_decision: 'approved'
          });
          if (reviewError) throw reviewError;

          await Promise.all([loadAssignments(), loadAssignmentRequests(), loadApprovedLessonSlots()]);
        } catch (err) {
          alert(err.message);
        } finally {
          btn.disabled = false;
        }
      });
    });

    pendingRequestsList.querySelectorAll('.btn-dismiss-request').forEach(btn => {
      btn.addEventListener('click', async () => {
        try {
          btn.disabled = true;
          const { error: reviewError } = await supabase.rpc('review_student_assignment_request', {
            p_request_id: btn.dataset.id,
            p_decision: 'dismissed'
          });
          if (reviewError) throw reviewError;
          await loadAssignmentRequests();
        } catch (err) {
          alert(err.message);
        } finally {
          btn.disabled = false;
        }
      });
    });
  }

  // -------------------------------------------------------------
  // TUTOR-PROPOSED RECURRING LESSON SCHEDULES
  // -------------------------------------------------------------
  const pendingLessonSlotsBanner = document.getElementById('pendingLessonSlotsBanner');
  const pendingLessonSlotsCount = document.getElementById('pendingLessonSlotsCount');
  const pendingLessonSlotsList = document.getElementById('pendingLessonSlotsList');
  const approvedLessonSlotsList = document.getElementById('approvedLessonSlotsList');
  const weekdayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

  function getScheduleDirectoryNames(slot) {
    const tutor = (existingTutorsList || []).find(item => Number(item.id) === Number(slot.tutor_id));
    const student = (studentDirectoryRows || []).find(item => item.id === slot.student_id);
    return {
      tutorName: tutor?.name || 'Unknown tutor',
      studentName: student?.name || 'Unknown student'
    };
  }

  async function loadLessonSlotRequests() {
    if (!pendingLessonSlotsBanner || !pendingLessonSlotsList) return;
    const { data, error } = await supabase
      .from('tutor_lesson_slots')
      .select('id, tutor_id, student_id, subject, lesson_category, weekday, effective_from, notes, created_at')
      .eq('status', 'pending')
      .order('created_at', { ascending: true });

    if (error) {
      pendingLessonSlotsBanner.style.display = 'block';
      pendingLessonSlotsCount.textContent = '!';
      pendingLessonSlotsList.innerHTML = `<p style="color: var(--danger); margin: 0;">Unable to load schedule requests: ${escapeHTML(error.message)}</p>`;
      return;
    }

    if (!data || data.length === 0) {
      pendingLessonSlotsBanner.style.display = 'none';
      pendingLessonSlotsList.innerHTML = '';
      return;
    }

    pendingLessonSlotsBanner.style.display = 'block';
    pendingLessonSlotsCount.textContent = data.length;
    pendingLessonSlotsList.innerHTML = data.map(slot => {
      const { tutorName, studentName } = getScheduleDirectoryNames(slot);
      return `
        <div style="display: flex; justify-content: space-between; align-items: center; gap: 0.75rem; flex-wrap: wrap; background: #fff; padding: 0.65rem 0.85rem; border-radius: 6px; border: 1px solid #bfdbfe;">
          <div style="font-size: 0.88rem;">
            <strong>${escapeHTML(tutorName)}</strong> · <strong>${escapeHTML(studentName)}</strong>
            <div>${escapeHTML(slot.subject)} · ${escapeHTML(slot.lesson_category)} · Every ${weekdayNames[slot.weekday]} from ${formatDateLabel(slot.effective_from)}</div>
            ${slot.notes ? `<div style="font-size: 0.8rem; color: var(--text-muted); margin-top: 0.2rem;">Note: ${escapeHTML(slot.notes)}</div>` : ''}
          </div>
          <div style="display: flex; gap: 0.4rem;">
            <button type="button" class="btn btn-secondary btn-approve-lesson-slot" data-id="${escapeHTML(slot.id)}" style="width: auto; padding: 0.3rem 0.7rem; font-size: 0.8rem;">Approve</button>
            <button type="button" class="btn btn-outline btn-dismiss-lesson-slot" data-id="${escapeHTML(slot.id)}" style="width: auto; padding: 0.3rem 0.7rem; font-size: 0.8rem;">Dismiss</button>
          </div>
        </div>
      `;
    }).join('');

    pendingLessonSlotsList.querySelectorAll('.btn-approve-lesson-slot').forEach(button => {
      button.addEventListener('click', async () => {
        await reviewLessonSlot(button, 'approved');
      });
    });
    pendingLessonSlotsList.querySelectorAll('.btn-dismiss-lesson-slot').forEach(button => {
      button.addEventListener('click', async () => {
        await reviewLessonSlot(button, 'dismissed');
      });
    });
  }

  async function reviewLessonSlot(button, decision) {
    try {
      button.disabled = true;
      const { error } = await supabase.rpc('review_tutor_lesson_slot', {
        p_slot_id: button.dataset.id,
        p_decision: decision
      });
      if (error) throw error;
      await Promise.all([loadLessonSlotRequests(), loadApprovedLessonSlots()]);
    } catch (error) {
      alert(error.message || `Unable to ${decision} the schedule request.`);
    } finally {
      button.disabled = false;
    }
  }

  async function loadApprovedLessonSlots() {
    if (!approvedLessonSlotsList) return;
    const { data, error } = await supabase
      .from('tutor_lesson_slots')
      .select('id, tutor_id, student_id, subject, lesson_category, weekday, effective_from, effective_to')
      .eq('status', 'approved')
      .order('effective_from', { ascending: false });

    if (error) {
      approvedLessonSlotsList.innerHTML = `<p style="padding: 0.75rem; color: var(--danger);">Unable to load approved schedules: ${escapeHTML(error.message)}</p>`;
      return;
    }

    const today = new Date().toISOString().slice(0, 10);
    const activeSlots = (data || []).filter(slot => !slot.effective_to || slot.effective_to >= today);
    if (activeSlots.length === 0) {
      approvedLessonSlotsList.innerHTML = '<p style="padding: 0.75rem; color: var(--text-muted);">No approved recurring lesson slots yet.</p>';
      return;
    }

    approvedLessonSlotsList.innerHTML = activeSlots.map(slot => {
      const { tutorName, studentName } = getScheduleDirectoryNames(slot);
      return `
        <div class="tutor-list-item">
          <div style="display: flex; flex-direction: column; gap: 0.15rem;">
            <strong>${escapeHTML(studentName)} · ${escapeHTML(slot.subject)}</strong>
            <span style="font-size: 0.8rem; color: var(--text-muted);">${escapeHTML(tutorName)} · ${escapeHTML(slot.lesson_category)} · Every ${weekdayNames[slot.weekday]} · From ${formatDateLabel(slot.effective_from)}${slot.effective_to ? ` to ${formatDateLabel(slot.effective_to)}` : ''}</span>
          </div>
          <button type="button" class="btn btn-outline btn-end-lesson-slot" data-id="${escapeHTML(slot.id)}" data-from="${escapeHTML(slot.effective_from)}" style="width: auto; padding: 0.3rem 0.65rem; font-size: 0.8rem;">End slot</button>
        </div>
      `;
    }).join('');

    approvedLessonSlotsList.querySelectorAll('.btn-end-lesson-slot').forEach(button => {
      button.addEventListener('click', async () => {
        const todayDate = new Date().toISOString().slice(0, 10);
        const startsInFuture = button.dataset.from > todayDate;
        const confirmation = startsInFuture
          ? 'Cancel this future lesson schedule? It will remain in history but will not become reportable.'
          : 'End this recurring lesson after today? Existing reports will remain in history.';
        if (!confirm(confirmation)) return;

        try {
          button.disabled = true;
          const update = startsInFuture
            ? { status: 'dismissed', reviewed_at: new Date().toISOString() }
            : { effective_to: todayDate };
          const { error: updateError } = await supabase
            .from('tutor_lesson_slots')
            .update(update)
            .eq('id', button.dataset.id);
          if (updateError) throw updateError;
          await loadApprovedLessonSlots();
        } catch (error) {
          alert(error.message || 'Unable to end this recurring lesson.');
        } finally {
          button.disabled = false;
        }
      });
    });
  }

  // -------------------------------------------------------------
  // BULK STUDENT & GUARDIAN IMPORT (VALIDATION + DUPLICATE SAFETY)
  // -------------------------------------------------------------
  const bulkStudentFileInput = document.getElementById('bulkStudentFileInput');
  const bulkStudentInput = document.getElementById('bulkStudentInput');
  const bulkStudentPreviewContainer = document.getElementById('bulkStudentPreviewContainer');
  const bulkStudentSummary = document.getElementById('bulkStudentSummary');
  const bulkStudentPreviewList = document.getElementById('bulkStudentPreviewList');
  const btnImportBulkStudents = document.getElementById('btnImportBulkStudents');
  const btnClearBulkStudents = document.getElementById('btnClearBulkStudents');
  const bulkStudentStatus = document.getElementById('bulkStudentStatus');
  let parsedBulkStudents = [];

  function normalizeTokens(name) {
    return String(name || '')
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter(Boolean)
      .sort()
      .join(' ');
  }

  function findSimilarStudentName(candidateName, existingNames) {
    const candNorm = candidateName.toLowerCase().trim();
    const candTokens = normalizeTokens(candidateName);
    for (const existing of existingNames) {
      const exNorm = existing.toLowerCase().trim();
      if (exNorm === candNorm) return { type: 'exact', match: existing };
      if (candTokens && candTokens === normalizeTokens(existing)) {
        return { type: 'similar', match: existing };
      }
      if (candNorm.length >= 6 && exNorm.length >= 6 && (exNorm.includes(candNorm) || candNorm.includes(exNorm))) {
        return { type: 'similar', match: existing };
      }
    }
    return null;
  }

  function parseBulkStudentRows(rawText) {
    const lines = String(rawText || '').split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    const existingNames = (studentDirectoryRows || []).map(s => s.name);
    const seenInBatch = new Set();
    const results = [];

    lines.forEach(line => {
      if (/^[\|\-\s:]+$/.test(line)) return; // skip markdown separator
      let parts = [];
      if (line.includes('\t')) parts = line.split('\t');
      else if (line.includes('|')) parts = line.split('|').filter(Boolean);
      else parts = line.split(',');

      const name = (parts[0] || '').trim().replace(/^["']|["']$/g, '');
      const email = (parts[1] || '').trim().replace(/^["']|["']$/g, '');

      if (!name && !email) return;
      if (/^(student(\s*name)?|name)$/i.test(name) && /^(guardian(\s*email)?|email|parent(\s*email)?)$/i.test(email)) {
        return; // skip header row
      }

      const lowerName = name.toLowerCase();
      if (!name) {
        results.push({ name: '(Blank)', email, status: 'invalid', reason: 'Missing student name' });
        return;
      }
      if (!email || !emailRegex.test(email)) {
        results.push({ name, email, status: 'invalid', reason: 'Valid guardian email required' });
        return;
      }
      if (seenInBatch.has(lowerName)) {
        results.push({ name, email, status: 'duplicate', reason: 'Duplicate in paste/file' });
        return;
      }
      seenInBatch.add(lowerName);

      const match = findSimilarStudentName(name, existingNames);
      if (match?.type === 'exact') {
        results.push({ name, email, status: 'duplicate', reason: 'Already exists (skipped)' });
        return;
      }
      if (match?.type === 'similar') {
        results.push({ name, email, status: 'similar', reason: `Similar to "${match.match}" (skipped for safety)` });
        return;
      }

      results.push({ name, email, status: 'ready', reason: 'Ready to import' });
    });

    return results;
  }

  function renderBulkStudentPreview() {
    if (!bulkStudentInput || !bulkStudentPreviewContainer) return;
    const raw = bulkStudentInput.value;
    if (!raw.trim()) {
      parsedBulkStudents = [];
      bulkStudentPreviewContainer.style.display = 'none';
      return;
    }

    parsedBulkStudents = parseBulkStudentRows(raw);
    const readyCount = parsedBulkStudents.filter(r => r.status === 'ready').length;
    const skippedCount = parsedBulkStudents.length - readyCount;

    bulkStudentPreviewContainer.style.display = 'block';
    bulkStudentSummary.textContent = `${readyCount} ready to import · ${skippedCount} skipped/invalid`;
    btnImportBulkStudents.disabled = readyCount === 0;

    bulkStudentPreviewList.innerHTML = parsedBulkStudents.map(row => {
      let badgeClass = 'tag tag-yes';
      if (row.status === 'invalid') badgeClass = 'tag tag-no';
      else if (row.status === 'duplicate' || row.status === 'similar') badgeClass = 'tag tag-duplicate';
      return `
        <div class="tutor-list-item">
          <div style="display: flex; flex-direction: column; gap: 0.1rem; min-width: 0;">
            <strong>${escapeHTML(row.name)}</strong>
            <span style="font-size: 0.8rem; color: var(--text-muted);">${escapeHTML(row.email || 'No email')}</span>
          </div>
          <span class="${badgeClass}" style="margin-left: 0.5rem;">${escapeHTML(row.reason)}</span>
        </div>
      `;
    }).join('');
  }

  if (bulkStudentInput) {
    bulkStudentInput.addEventListener('input', renderBulkStudentPreview);
  }

  if (bulkStudentFileInput) {
    bulkStudentFileInput.addEventListener('change', async event => {
      const file = event.target.files?.[0];
      if (!file) return;
      bulkStudentStatus.textContent = '';
      try {
        if (/\.csv$|\.tsv$|\.txt$/i.test(file.name)) {
          bulkStudentInput.value = await file.text();
        } else {
          const buffer = await file.arrayBuffer();
          const wb = XLSX.read(buffer, { type: 'array' });
          const firstSheet = wb.Sheets[wb.SheetNames[0]];
          const rows = XLSX.utils.sheet_to_json(firstSheet, { header: 1 });
          bulkStudentInput.value = rows
            .filter(r => Array.isArray(r) && (r[0] || r[1]))
            .map(r => `${String(r[0] ?? '').trim()}\t${String(r[1] ?? '').trim()}`)
            .join('\n');
        }
        renderBulkStudentPreview();
      } catch (err) {
        bulkStudentStatus.textContent = `Unable to read file: ${err.message}`;
      }
    });
  }

  if (btnClearBulkStudents) {
    btnClearBulkStudents.addEventListener('click', () => {
      bulkStudentInput.value = '';
      if (bulkStudentFileInput) bulkStudentFileInput.value = '';
      bulkStudentStatus.textContent = '';
      renderBulkStudentPreview();
    });
  }

  if (btnImportBulkStudents) {
    btnImportBulkStudents.addEventListener('click', async () => {
      const toInsert = parsedBulkStudents.filter(r => r.status === 'ready');
      if (toInsert.length === 0) return;

      btnImportBulkStudents.disabled = true;
      bulkStudentStatus.textContent = `Importing ${toInsert.length} student(s)...`;

      try {
        const { data: insertedStudents, error: insertError } = await supabase
          .from('students')
          .insert(toInsert.map(r => ({ name: r.name, active: true })))
          .select('id, name');

        if (insertError) throw insertError;

        const emailByName = new Map(toInsert.map(r => [r.name.toLowerCase(), r.email]));
        const guardianRows = (insertedStudents || []).map(s => ({
          student_id: s.id,
          guardian_email: emailByName.get(s.name.toLowerCase()),
          updated_at: new Date().toISOString()
        })).filter(g => g.guardian_email);

        if (guardianRows.length > 0) {
          const { error: guardianError } = await supabase
            .from('student_guardians')
            .upsert(guardianRows, { onConflict: 'student_id' });
          if (guardianError) throw guardianError;
        }

        bulkStudentInput.value = '';
        if (bulkStudentFileInput) bulkStudentFileInput.value = '';
        renderBulkStudentPreview();
        bulkStudentStatus.textContent = `Successfully imported ${insertedStudents?.length || toInsert.length} student(s) and guardian contact(s).`;
        await loadStudentsDirectory();
        await loadAssignments();
      } catch (err) {
        bulkStudentStatus.textContent = err.message || 'Bulk student import failed.';
      } finally {
        btnImportBulkStudents.disabled = false;
      }
    });
  }

  // -------------------------------------------------------------
  // BULK CURRENT TUTOR/STUDENT ROSTER IMPORT
  // -------------------------------------------------------------
  const bulkRosterFileInput = document.getElementById('bulkRosterFileInput');
  const bulkRosterAddTutors = document.getElementById('bulkRosterAddTutors');
  const bulkRosterPreviewContainer = document.getElementById('bulkRosterPreviewContainer');
  const bulkRosterSummary = document.getElementById('bulkRosterSummary');
  const bulkRosterPreviewList = document.getElementById('bulkRosterPreviewList');
  const btnImportBulkRoster = document.getElementById('btnImportBulkRoster');
  const btnClearBulkRoster = document.getElementById('btnClearBulkRoster');
  const bulkRosterStatus = document.getElementById('bulkRosterStatus');
  let parsedRosterRows = [];

  function normalizeRosterName(value) {
    return String(value || '')
      .toLowerCase()
      .trim();
  }

  function parseRosterSubjects(value) {
    return [...new Set(String(value || '')
      .split(/[;,]/)
      .map(subject => subject.trim())
      .filter(Boolean)
      .map(subject => subject.replace(/\s+/g, ' ')))];
  }

  function parseTutorStudentRoster(rows) {
    if (!Array.isArray(rows) || rows.length < 2) {
      throw new Error('The workbook needs a header row and at least one roster row.');
    }

    const normalizeHeader = value => String(value || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    const headerIndexes = new Map(rows[0].map((value, index) => [normalizeHeader(value), index]));
    const findColumn = (...aliases) => aliases
      .map(alias => headerIndexes.get(normalizeHeader(alias)))
      .find(index => index !== undefined);
    const columns = {
      tutor: findColumn('Tutor', 'Tutor name'),
      tutorEmail: findColumn('Tutor email', 'Tutor e-mail'),
      student: findColumn('Student', 'Student name'),
      guardianEmail: findColumn('Parent email', 'Guardian email'),
      subjects: findColumn('Subject(s) this tutor teaches', 'Subjects', 'Subject')
    };
    const missingColumns = Object.entries(columns)
      .filter(([, index]) => index === undefined)
      .map(([name]) => name);
    if (missingColumns.length) {
      throw new Error(`Missing required workbook columns: ${missingColumns.join(', ')}.`);
    }

    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    const groups = new Map();
    const tutorEmailsByName = new Map();
    const tutorNamesByEmail = new Map();
    const guardianEmailsByStudent = new Map();
    const addToSetMap = (map, key, value) => {
      if (!key || !value) return;
      if (!map.has(key)) map.set(key, new Set());
      map.get(key).add(value);
    };
    const sourceRows = rows.slice(1).filter(row => Array.isArray(row) && row.some(value => String(value || '').trim()));

    sourceRows.forEach((row, index) => {
      const lineNumber = index + 2;
      const read = column => String(row[column] ?? '').trim();
      const tutorName = read(columns.tutor);
      const tutorEmail = read(columns.tutorEmail).toLowerCase();
      const studentName = read(columns.student);
      const guardianEmail = read(columns.guardianEmail).toLowerCase();
      const subjects = parseRosterSubjects(read(columns.subjects));
      const errors = [];

      if (!tutorName) errors.push('Missing tutor name');
      if (!emailPattern.test(tutorEmail)) errors.push('Invalid tutor email');
      if (!studentName) errors.push('Missing student name');
      if (guardianEmail && !emailPattern.test(guardianEmail)) errors.push('Invalid guardian email');

      const tutorNameKey = normalizeRosterName(tutorName);
      const studentKey = normalizeRosterName(studentName);
      const emailKey = tutorEmail.trim();
      if (tutorNameKey && emailKey) {
        addToSetMap(tutorEmailsByName, tutorNameKey, emailKey);
        addToSetMap(tutorNamesByEmail, emailKey, tutorNameKey);
      }

      if (studentKey && guardianEmail) {
        addToSetMap(guardianEmailsByStudent, studentKey, guardianEmail);
      }

      const pairKey = `${emailKey}|${studentKey}`;
      let group = groups.get(pairKey);
      if (!group) {
        group = {
          tutor_name: tutorName,
          tutor_email: tutorEmail,
          student_name: studentName,
          guardian_email: guardianEmail,
          subjects: [],
          sourceRows: [],
          errors: []
        };
        groups.set(pairKey, group);
      } else if (normalizeRosterName(group.tutor_name) !== tutorNameKey
        || normalizeRosterName(group.student_name) !== studentKey) {
        group.errors.push('Duplicate tutor/student identity is inconsistent in the workbook');
      }

      if (guardianEmail && group.guardian_email && group.guardian_email !== guardianEmail) {
        group.errors.push('Student has conflicting guardian emails in the workbook');
      } else if (guardianEmail) {
        group.guardian_email = guardianEmail;
      }
      subjects.forEach(subject => {
        if (!group.subjects.some(existing => existing.toLowerCase() === subject.toLowerCase())) {
          group.subjects.push(subject);
        }
      });
      group.sourceRows.push(lineNumber);
      group.errors.push(...errors);
    });

    if (!tutorDirectoryLoaded || !studentDirectoryLoaded) {
      throw new Error('Wait for the tutor and student directories to finish loading before previewing the roster.');
    }

    const existingTutorNames = existingTutorsList || [];
    const existingStudentNames = studentDirectoryRows || [];
    return [...groups.values()].map(group => {
      const errors = [...new Set(group.errors)];
      const tutorNameKey = normalizeRosterName(group.tutor_name);
      const studentKey = normalizeRosterName(group.student_name);
      const workbookTutorEmails = tutorEmailsByName.get(tutorNameKey) || new Set();
      const workbookTutorNames = tutorNamesByEmail.get(group.tutor_email) || new Set();
      const workbookGuardianEmails = guardianEmailsByStudent.get(studentKey) || new Set();
      if (workbookTutorEmails.size > 1) errors.push('Tutor name has conflicting emails in the workbook');
      if (workbookTutorNames.size > 1) errors.push('Tutor email is used by different names in the workbook');
      if (workbookGuardianEmails.size > 1) errors.push('Student has conflicting guardian emails in the workbook');
      if (!group.guardian_email && workbookGuardianEmails.size === 1) {
        group.guardian_email = [...workbookGuardianEmails][0];
      }

      const tutorEmailMatches = existingTutorNames.filter(tutor =>
        String(tutor.email || '').trim().toLowerCase() === group.tutor_email);
      const tutorNameMatches = existingTutorNames.filter(tutor =>
        normalizeRosterName(tutor.name) === normalizeRosterName(group.tutor_name));
      let tutorMatch = null;
      let tutorAction = '';

      if (tutorEmailMatches.length > 1) {
        errors.push('Tutor email matches multiple directory records');
      } else if (tutorEmailMatches.length === 1) {
        tutorMatch = tutorEmailMatches[0];
        tutorAction = `Matched tutor by email: ${tutorMatch.name}`;
      } else if (tutorNameMatches.length > 1) {
        errors.push('Tutor name matches multiple directory records');
      } else if (tutorNameMatches.length === 1) {
        tutorMatch = tutorNameMatches[0];
        if (tutorMatch.email && tutorMatch.email.trim().toLowerCase() !== group.tutor_email) {
          errors.push('Tutor name matches, but the directory email is different');
        } else if (tutorMatch.auth_user_id) {
          errors.push('Tutor login is already linked; reconcile the email in the directory first');
        } else {
          tutorAction = `Matched tutor by name; email will be added`;
        }
      } else if (bulkRosterAddTutors?.checked) {
        tutorAction = 'New tutor will be added';
      } else {
        errors.push('Tutor is not in the directory (enable adding missing tutors)');
      }

      if (tutorMatch && tutorMatch.status === 'inactive') {
        errors.push('Tutor is inactive');
      }

      const exactStudentMatches = existingStudentNames.filter(student =>
        normalizeRosterName(student.name) === studentKey);
      let studentMatch = null;
      let studentAction = '';
      if (exactStudentMatches.length > 1) {
        errors.push('Student name matches multiple directory records');
      } else if (exactStudentMatches.length === 1) {
        studentMatch = exactStudentMatches[0];
        if (!studentMatch.active) {
          errors.push('Student is inactive');
        } else if (studentMatch.guardian_email && group.guardian_email
          && studentMatch.guardian_email.trim().toLowerCase() !== group.guardian_email) {
          errors.push('Guardian email differs from the directory; reconcile it before importing');
        } else if (!studentMatch.guardian_email && !group.guardian_email) {
          errors.push('No guardian email is available in the workbook or directory');
        } else {
          studentAction = 'Existing student';
        }
      } else {
        const similar = findSimilarStudentName(
          group.student_name,
          existingStudentNames.map(student => student.name)
        );
        if (similar) {
          errors.push(`Student name is similar to "${similar.match}"; verify before importing`);
        } else if (!group.guardian_email) {
          errors.push('New student needs a guardian email');
        } else {
          studentAction = 'New student and guardian contact';
        }
      }

      group.status = errors.length ? 'blocked' : 'ready';
      group.reason = errors.length ? [...new Set(errors)].join('; ') : `${tutorAction} · ${studentAction}`;
      group.tutor_id = tutorMatch?.id || null;
      group.student_id = studentMatch?.id || null;
      return group;
    });
  }

  function renderBulkRosterPreview() {
    if (!bulkRosterPreviewContainer) return;
    const ready = parsedRosterRows.filter(row => row.status === 'ready');
    const blocked = parsedRosterRows.length - ready.length;
    const newTutorCount = new Set(ready
      .filter(row => row.reason.includes('New tutor will be added'))
      .map(row => row.tutor_email)).size;
    const newStudentCount = new Set(ready
      .filter(row => row.reason.includes('New student and guardian contact'))
      .map(row => normalizeRosterName(row.student_name))).size;

    bulkRosterPreviewContainer.style.display = parsedRosterRows.length ? 'block' : 'none';
    bulkRosterSummary.textContent =
      `${ready.length} relationships ready · ${blocked} blocked · ${newTutorCount} new tutors · ${newStudentCount} new students`;
    btnImportBulkRoster.disabled = ready.length === 0;
    bulkRosterPreviewList.innerHTML = parsedRosterRows.map(row => `
      <div class="tutor-list-item">
        <div style="display: flex; flex-direction: column; gap: 0.1rem; min-width: 0;">
          <strong>${escapeHTML(row.tutor_name)} → ${escapeHTML(row.student_name)}</strong>
          <span style="font-size: 0.8rem; color: var(--text-muted);">
            ${row.subjects.length ? `Subject suggestions: ${escapeHTML(row.subjects.join(', '))}` : 'No subject suggestions'}
          </span>
        </div>
        <span class="${row.status === 'ready' ? 'tag tag-yes' : 'tag tag-duplicate'}" style="margin-left: 0.5rem;">
          ${escapeHTML(row.reason)}
        </span>
      </div>
    `).join('');
  }

  if (bulkRosterFileInput) {
    bulkRosterFileInput.addEventListener('change', async event => {
      const file = event.target.files?.[0];
      if (!file) return;
      bulkRosterStatus.textContent = '';
      try {
        const workbook = XLSX.read(await file.arrayBuffer(), { type: 'array' });
        const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
        const rows = XLSX.utils.sheet_to_json(firstSheet, {
          header: 1,
          raw: false,
          defval: ''
        });
        parsedRosterRows = parseTutorStudentRoster(rows);
        renderBulkRosterPreview();
        const blocked = parsedRosterRows.filter(row => row.status === 'blocked').length;
        bulkRosterStatus.textContent = blocked
          ? 'Blocked rows need directory or workbook corrections. Ready rows can be imported without overwriting existing guardian contacts.'
          : 'Review the matches and import when they look correct.';
      } catch (error) {
        parsedRosterRows = [];
        renderBulkRosterPreview();
        bulkRosterStatus.textContent = error.message || 'Unable to read the roster workbook.';
      }
    });
  }

  if (bulkRosterAddTutors) {
    bulkRosterAddTutors.addEventListener('change', () => {
      if (!bulkRosterFileInput?.files?.length) return;
      bulkRosterFileInput.dispatchEvent(new Event('change'));
    });
  }

  if (btnClearBulkRoster) {
    btnClearBulkRoster.addEventListener('click', () => {
      if (bulkRosterFileInput) bulkRosterFileInput.value = '';
      parsedRosterRows = [];
      bulkRosterStatus.textContent = '';
      renderBulkRosterPreview();
    });
  }

  if (btnImportBulkRoster) {
    btnImportBulkRoster.addEventListener('click', async () => {
      const readyRows = parsedRosterRows.filter(row => row.status === 'ready');
      if (!readyRows.length) return;
      if (!confirm(`Import ${readyRows.length} active tutor/student relationship(s)? Existing guardian contacts will not be overwritten.`)) {
        return;
      }

      const blockedCount = parsedRosterRows.length - readyRows.length;
      btnImportBulkRoster.disabled = true;
      bulkRosterStatus.textContent = `Importing ${readyRows.length} relationships atomically...`;
      try {
        const { data, error } = await supabase.rpc('import_tutor_student_roster', {
          p_rows: readyRows.map(row => ({
            tutor_name: row.tutor_name,
            tutor_email: row.tutor_email,
            student_name: row.student_name,
            guardian_email: row.guardian_email,
            subjects: row.subjects
          })),
          p_add_missing_tutors: bulkRosterAddTutors.checked
        });
        if (error) throw error;

        const importedSummary = [
          `${data.assignments_created} assignments added`,
          `${data.assignments_updated} existing assignments updated`,
          `${data.tutors_created} tutors added`,
          `${data.students_created} students added`,
          `${data.guardians_created} guardian contacts added`
        ].join(' · ');
        if (bulkRosterFileInput) bulkRosterFileInput.value = '';
        parsedRosterRows = [];
        renderBulkRosterPreview();
        bulkRosterStatus.textContent = `Roster import complete: ${importedSummary}.${blockedCount ? ` ${blockedCount} blocked row(s) were not imported; correct them and import again.` : ''}`;
        await Promise.all([
          loadTutorsDirectory(),
          loadStudentsDirectory(),
          loadAssignments(),
          loadTutorDropdowns()
        ]);
      } catch (error) {
        bulkRosterStatus.textContent = error.message || 'Roster import failed. No roster rows were imported.';
      } finally {
        btnImportBulkRoster.disabled = parsedRosterRows.filter(row => row.status === 'ready').length === 0;
      }
    });
  }

  // -------------------------------------------------------------
  // HELPER UTILITIES
  // -------------------------------------------------------------
  function escapeHTML(str) {
    if (!str) return '';
    return str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  function formatMonthLabel(monthString) {
    if (!monthString) return '-';
    const [year, month] = monthString.split('-');
    const date = new Date(year, month - 1);
    return date.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  }

  function formatDateLabel(dateString) {
    if (!dateString) return '-';
    const date = new Date(dateString);
    if (isNaN(date.getTime())) return dateString;
    return date.toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' });
  }

  // Initial Auth check
  checkAuth();
});
