document.addEventListener('DOMContentLoaded', () => {
  const supabase = window.supabase.createClient(window.SUPABASE_URL, window.SUPABASE_ANON_KEY, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
  });

  const signInCard = document.getElementById('invoiceSignInCard');
  const signInForm = document.getElementById('invoiceSignInForm');
  const signInEmail = document.getElementById('invoiceSignInEmail');
  const signInButton = document.getElementById('invoiceSignInButton');
  const signInMessage = document.getElementById('invoiceSignInMessage');
  const workspace = document.getElementById('invoiceWorkspace');
  const tutorName = document.getElementById('invoiceTutorName');
  const monthInput = document.getElementById('invoiceMonth');
  const classesMonthInput = document.getElementById('classesMonthInput');
  const loadClassesButton = document.getElementById('loadClassesButton');
  const generateButton = document.getElementById('generateInvoiceButton');
  const printButton = document.getElementById('printInvoiceButton');
  const signOutButton = document.getElementById('invoiceSignOutButton');
  const status = document.getElementById('invoiceStatus');
  const documentContainer = document.getElementById('invoiceDocument');
  const payableItems = document.getElementById('invoicePayableItems');
  const extraItems = document.getElementById('invoiceExtraItems');
  const missedItems = document.getElementById('invoiceMissedItems');
  const deferredItems = document.getElementById('invoiceDeferredItems');
  const tutorMonthlyCountBadge = document.getElementById('tutorMonthlyCountBadge');
  const tutorStudentTally = document.getElementById('tutorStudentTally');
  const tutorRecentClassesBody = document.getElementById('tutorRecentClassesBody');
  const sidebarTabs = document.querySelectorAll('.sidebar-tab');
  const tabContents = document.querySelectorAll('.tab-content');
  const tutorAssignedStudentsList = document.getElementById('tutorAssignedStudentsList');
  const tutorScheduleRequestForm = document.getElementById('tutorScheduleRequestForm');
  const scheduleAssignmentSelect = document.getElementById('scheduleAssignmentSelect');
  const scheduleSubjectInput = document.getElementById('scheduleSubjectInput');
  const scheduleCategorySelect = document.getElementById('scheduleCategorySelect');
  const scheduleEffectiveFrom = document.getElementById('scheduleEffectiveFrom');
  const scheduleRequestNote = document.getElementById('scheduleRequestNote');
  const submitScheduleRequestBtn = document.getElementById('submitScheduleRequestBtn');
  const scheduleRequestStatus = document.getElementById('scheduleRequestStatus');
  const tutorLessonSlotsList = document.getElementById('tutorLessonSlotsList');
  const portalRequestStudentForm = document.getElementById('portalRequestStudentForm');
  const reqStudentNameInput = document.getElementById('reqStudentNameInput');
  const reqAssignmentType = document.getElementById('reqAssignmentType');
  const reqAssignmentNote = document.getElementById('reqAssignmentNote');
  const submitRequestStudentBtn = document.getElementById('submitRequestStudentBtn');
  const requestStudentStatus = document.getElementById('requestStudentStatus');
  const tutorMyRequestsList = document.getElementById('tutorMyRequestsList');
  const tutorSidebar = document.getElementById('tutorSidebar');
  const tutorSidebarBackdrop = document.getElementById('tutorSidebarBackdrop');
  const tutorDrawerToggle = document.getElementById('tutorDrawerToggle');
  const tutorDrawerClose = document.getElementById('tutorDrawerClose');
  const tutorCurrentTabLabel = document.getElementById('tutorCurrentTabLabel');
  let signedInTutorNameValue = '';
  let signedInTutorId = null;
  let tutorAssignmentRows = [];
  const weekdayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

  function closeTutorDrawer() {
    if (tutorSidebar) tutorSidebar.classList.remove('open');
    if (tutorSidebarBackdrop) tutorSidebarBackdrop.classList.remove('show');
  }

  function openTutorDrawer() {
    if (tutorSidebar) tutorSidebar.classList.add('open');
    if (tutorSidebarBackdrop) tutorSidebarBackdrop.classList.add('show');
  }

  if (tutorDrawerToggle) tutorDrawerToggle.addEventListener('click', openTutorDrawer);
  if (tutorDrawerClose) tutorDrawerClose.addEventListener('click', closeTutorDrawer);
  if (tutorSidebarBackdrop) tutorSidebarBackdrop.addEventListener('click', closeTutorDrawer);

  function activatePortalTab(targetId) {
    sidebarTabs.forEach(t => {
      const isActive = t.getAttribute('data-target') === targetId;
      t.classList.toggle('active', isActive);
      if (isActive && tutorCurrentTabLabel) {
        tutorCurrentTabLabel.textContent = t.textContent.trim();
      }
    });
    tabContents.forEach(content => {
      const isMatch = content.id === targetId;
      content.style.display = isMatch ? 'block' : 'none';
      content.classList.toggle('active', isMatch);
    });
    closeTutorDrawer();
  }

  sidebarTabs.forEach(tab => {
    tab.addEventListener('click', () => {
      activatePortalTab(tab.getAttribute('data-target'));
    });
  });

  if (window.location.hash === '#requests') {
    activatePortalTab('tutorTabRequests');
  }

  const today = new Date();
  const defaultMonth = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}`;
  monthInput.value = defaultMonth;
  if (classesMonthInput) classesMonthInput.value = defaultMonth;

  function escapeHtml(value) {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  function formatMoney(value) {
    return new Intl.NumberFormat('en-NG', {
      style: 'currency',
      currency: 'NGN',
      maximumFractionDigits: 0
    }).format(Number(value || 0));
  }

  function formatDate(value) {
    const date = new Date(`${value}T00:00:00`);
    return Number.isNaN(date.getTime())
      ? escapeHtml(value)
      : date.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
  }

  let sessionRestoreInFlight = false;

  function getUrlAuthError() {
    const searchParams = new URLSearchParams(window.location.search);
    const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''));
    return (
      hashParams.get('error_description') ||
      searchParams.get('error_description') ||
      hashParams.get('error') ||
      searchParams.get('error') ||
      ''
    );
  }

  async function restoreSession() {
    if (sessionRestoreInFlight) return;
    sessionRestoreInFlight = true;
    try {
      const urlError = getUrlAuthError();
      if (urlError) {
        signInCard.style.display = 'block';
        workspace.style.display = 'none';
        signInMessage.textContent = `Sign-in link error: ${urlError}`;
        return;
      }

      const { data: { session }, error: authError } = await supabase.auth.getSession();
      if (authError) throw authError;
      const user = session?.user;
      if (!user) {
        signInCard.style.display = 'block';
        workspace.style.display = 'none';
        return;
      }

      const { error: linkError } = await supabase.rpc('link_tutor_account');
      if (linkError) {
        signInCard.style.display = 'block';
        workspace.style.display = 'none';
        signInMessage.textContent = linkError.message;
        return;
      }

      const { data: tutor, error: tutorError } = await supabase
        .from('tutors')
        .select('id, name')
        .eq('auth_user_id', user.id)
        .single();
      if (tutorError) throw tutorError;

      tutorName.textContent = tutor.name;
      signedInTutorNameValue = tutor.name;
      signedInTutorId = tutor.id;
      signInCard.style.display = 'none';
      workspace.style.display = 'grid';
      signOutButton.style.display = 'inline-block';
      await Promise.all([
        loadTutorMonthlyActivity(monthInput.value),
        loadTutorAssignedStudents(),
        loadTutorAssignmentRequests()
      ]);
      await loadTutorLessonSlots();
    } finally {
      sessionRestoreInFlight = false;
    }
  }

  function renderItems(rows, container, includeAmount, includeNote, includeDetails) {
    if (rows.length === 0) {
      const cellCount = includeNote ? 7 : (includeAmount ? (includeDetails ? 8 : 7) : 5);
      container.innerHTML = `<tr><td colspan="${cellCount}" style="text-align: center; color: var(--text-muted);">No classes in this section.</td></tr>`;
      return;
    }

    container.innerHTML = rows.map(item => `
      <tr>
        <td data-label="Date">${formatDate(item.class_date)}</td>
        <td data-label="Student">${escapeHtml(item.student_name)}</td>
        <td data-label="Subject">${escapeHtml(item.subject)}</td>
        <td data-label="Class type">${escapeHtml(item.class_type)}</td>
        ${includeNote
          ? `<td data-label="Category">${escapeHtml(item.lesson_category)}</td><td data-label="Rate">${formatMoney(item.rate)}</td><td data-label="Reason">${escapeHtml(item.note || 'Not payable.')}</td>`
          : includeAmount
          ? `<td data-label="Category">${escapeHtml(item.lesson_category)}</td><td data-label="Rate">${formatMoney(item.rate)}</td><td data-label="Amount">${formatMoney(item.amount)}</td>${includeDetails ? `<td data-label="Details">${escapeHtml(item.note || 'Scheduled lesson')}</td>` : ''}`
          : `<td data-label="Rate">${formatMoney(item.rate)}</td>`}
      </tr>
    `).join('');
  }

  async function loadTutorMonthlyActivity(month) {
    if (!tutorRecentClassesBody || !signedInTutorNameValue || !month) return;
    const { data, error } = await supabase
      .from('reports')
      .select('class_date, student_name, class_type, subject, topic')
      .eq('tutor_name', signedInTutorNameValue)
      .like('class_date', `${month}%`)
      .order('class_date', { ascending: false });

    if (error) return;
    const rows = data || [];
    tutorMonthlyCountBadge.textContent = `${rows.length} class${rows.length === 1 ? '' : 'es'}`;

    const counts = {};
    rows.forEach(r => {
      counts[r.student_name] = (counts[r.student_name] || 0) + 1;
    });
    const students = Object.keys(counts).sort();
    tutorStudentTally.innerHTML = students.length
      ? students.map(s => `<span class="overview-pill">${escapeHtml(s)}: <strong>${counts[s]}</strong></span>`).join('')
      : '<span style="font-size: 0.85rem; color: var(--text-muted);">No reports submitted for this month yet.</span>';

    tutorRecentClassesBody.innerHTML = rows.length
      ? rows.map(r => `
          <tr>
            <td data-label="Date" style="white-space: nowrap;">${formatDate(r.class_date)}</td>
            <td data-label="Student"><strong>${escapeHtml(r.student_name)}</strong></td>
            <td data-label="Class Type"><span class="tag ${r.class_type === 'Make-up Class' ? 'tag-makeup' : 'tag-regular'}">${escapeHtml(r.class_type || 'Regular Class')}</span></td>
            <td data-label="Subject">${escapeHtml(r.subject)}</td>
            <td data-label="Topic">${escapeHtml(r.topic)}</td>
          </tr>
        `).join('')
      : '<tr><td colspan="5" style="text-align: center; color: var(--text-muted);">No classes logged for this month.</td></tr>';
  }

  if (loadClassesButton && classesMonthInput) {
    loadClassesButton.addEventListener('click', () => loadTutorMonthlyActivity(classesMonthInput.value));
    classesMonthInput.addEventListener('change', () => loadTutorMonthlyActivity(classesMonthInput.value));
  }

  async function generateInvoice() {
    const month = monthInput.value;
    if (!month) {
      status.textContent = 'Select an invoice month.';
      return;
    }

    generateButton.disabled = true;
    status.textContent = 'Checking your reports against approved lesson schedules...';
    documentContainer.style.display = 'none';

    try {
      const { data: invoiceId, error: generateError } = await supabase.rpc('generate_my_invoice', {
        p_month: month
      });
      if (generateError) throw generateError;

      const { data: invoice, error: invoiceError } = await supabase
        .from('tutor_invoices')
        .select('*')
        .eq('id', invoiceId)
        .single();
      if (invoiceError) throw invoiceError;

      const { data: items, error: itemsError } = await supabase
        .from('tutor_invoice_items')
        .select('*')
        .eq('invoice_id', invoiceId)
        .order('class_date', { ascending: true })
        .order('student_name', { ascending: true });
      if (itemsError) throw itemsError;

      const rows = items || [];
      const payable = rows.filter(item => item.item_status === 'payable');
      const extra = rows.filter(item => item.item_status === 'extra');
      const missed = rows.filter(item => item.item_status === 'missed');
      const deferred = rows.filter(item => item.item_status === 'deferred');

      renderItems(payable, payableItems, true, false, true);
      renderItems(extra, extraItems, true, true);
      renderItems(missed, missedItems, false, true);
      renderItems(deferred, deferredItems, false, false);

      const [year, monthNumber] = month.split('-').map(Number);
      document.getElementById('invoiceMonthLabel').textContent =
        new Date(year, monthNumber - 1, 1).toLocaleDateString('en-NG', { month: 'long', year: 'numeric' });
      document.getElementById('invoiceGeneratedDate').textContent =
        new Date(invoice.generated_at).toLocaleDateString('en-NG', { day: '2-digit', month: 'short', year: 'numeric' });
      document.getElementById('invoiceTotal').textContent = formatMoney(invoice.total_amount);
      document.getElementById('invoiceExtraSection').style.display = extra.length ? 'block' : 'none';
      document.getElementById('invoiceMissedSection').style.display = missed.length ? 'block' : 'none';
      document.getElementById('invoiceDeferredSection').style.display = deferred.length ? 'block' : 'none';
      documentContainer.style.display = 'block';
      status.textContent = rows.length
        ? `Schedule-checked invoice generated: ${payable.length} payable, ${extra.length} unpaid extra, ${missed.length} unreported, ${deferred.length} deferred.`
        : 'No approved scheduled lessons or reports were found for this month; the invoice total is zero.';
    } catch (error) {
      status.textContent = error.message || 'Unable to generate your invoice.';
    } finally {
      generateButton.disabled = false;
    }
  }

  signInForm.addEventListener('submit', async event => {
    event.preventDefault();
    signInButton.disabled = true;
    signInMessage.textContent = '';
    try {
      const { error } = await supabase.auth.signInWithOtp({
        email: signInEmail.value.trim(),
        options: { emailRedirectTo: window.location.href, shouldCreateUser: true }
      });
      if (error) throw error;
      signInMessage.textContent = 'Check your email for a secure sign-in link. Your session will be remembered on this device.';
    } catch (error) {
      signInMessage.textContent = error.message || 'Unable to send a sign-in link.';
    } finally {
      signInButton.disabled = false;
    }
  });

  generateButton.addEventListener('click', generateInvoice);
  printButton.addEventListener('click', () => window.print());
  signOutButton.addEventListener('click', async () => {
    const { error } = await supabase.auth.signOut();
    if (error) {
      status.textContent = error.message;
      return;
    }
    workspace.style.display = 'none';
    signInCard.style.display = 'block';
    signOutButton.style.display = 'none';
    documentContainer.style.display = 'none';
  });

  async function loadTutorAssignedStudents() {
    if (!tutorAssignedStudentsList) return;
    const { data: assignments, error } = await supabase
      .from('tutor_student_assignments')
      .select('id, student_id, assignment_type')
      .eq('tutor_id', signedInTutorId)
      .eq('active', true);

    if (error) {
      tutorAssignedStudentsList.innerHTML = `<p style="padding: 1rem; color: var(--danger);">${escapeHtml(error.message)}</p>`;
      return;
    }

    const activeAssignments = assignments || [];
    if (activeAssignments.length === 0) {
      tutorAssignmentRows = [];
      scheduleAssignmentSelect?.replaceChildren(new Option('No active student assignments', ''));
      tutorAssignedStudentsList.innerHTML = '<p style="padding: 1rem; color: var(--text-muted); font-size: 0.88rem;">No students currently assigned to your roster.</p>';
      return;
    }

    const studentIds = [...new Set(activeAssignments.map(assignment => assignment.student_id))];
    const { data: students, error: studentsError } = await supabase
      .from('students')
      .select('id, name')
      .in('id', studentIds)
      .eq('active', true)
      .order('name', { ascending: true });
    if (studentsError) {
      tutorAssignedStudentsList.innerHTML = `<p style="padding: 1rem; color: var(--danger);">${escapeHtml(studentsError.message)}</p>`;
      return;
    }

    const studentById = new Map((students || []).map(student => [student.id, student]));
    tutorAssignmentRows = activeAssignments
      .filter(assignment => studentById.has(assignment.student_id))
      .map(assignment => ({
        ...assignment,
        student_name: studentById.get(assignment.student_id).name
      }))
      .sort((left, right) => left.student_name.localeCompare(right.student_name));

    const assignmentPlaceholder = new Option('Select an assigned student...', '');
    assignmentPlaceholder.disabled = true;
    assignmentPlaceholder.selected = true;
    scheduleAssignmentSelect?.replaceChildren(
      assignmentPlaceholder,
      ...tutorAssignmentRows.map(assignment => new Option(
        `${assignment.student_name} (${assignment.assignment_type === 'cover' ? 'Cover' : 'Regular'})`,
        assignment.id
      ))
    );

    const uniqueStudents = [...new Map(tutorAssignmentRows.map(row => [row.student_id, row])).values()];
    tutorAssignedStudentsList.innerHTML = uniqueStudents.map(s => `
      <div class="tutor-list-item">
        <strong>${escapeHtml(s.student_name)}</strong>
        <span class="tag tag-yes">Assigned</span>
      </div>
    `).join('');
  }

  async function loadTutorLessonSlots() {
    if (!tutorLessonSlotsList || !signedInTutorId) return;
    const { data, error } = await supabase
      .from('tutor_lesson_slots')
      .select('id, student_id, subject, lesson_category, weekday, effective_from, effective_to, status, notes')
      .eq('tutor_id', signedInTutorId)
      .order('created_at', { ascending: false });

    if (error) {
      tutorLessonSlotsList.innerHTML = `<p style="padding: 1rem; color: var(--danger); font-size: 0.85rem;">Unable to load lesson schedules: ${escapeHtml(error.message)}</p>`;
      return;
    }

    const studentNames = new Map(tutorAssignmentRows.map(assignment => [assignment.student_id, assignment.student_name]));
    const rows = data || [];
    tutorLessonSlotsList.innerHTML = rows.length
      ? rows.map(slot => `
          <div class="tutor-list-item">
            <div style="display: flex; flex-direction: column; gap: 0.15rem;">
              <strong>${escapeHtml(studentNames.get(slot.student_id) || 'Student assignment ended')} — ${escapeHtml(slot.subject)}</strong>
              <span style="font-size: 0.8rem; color: var(--text-muted);">${weekdayNames[slot.weekday]} · ${escapeHtml(slot.lesson_category)} · From ${formatDate(slot.effective_from)}${slot.effective_to ? ` to ${formatDate(slot.effective_to)}` : ''}</span>
              ${slot.notes ? `<span style="font-size: 0.8rem; color: var(--text-muted);">${escapeHtml(slot.notes)}</span>` : ''}
            </div>
            <span class="tag ${slot.status === 'approved' ? 'tag-yes' : slot.status === 'dismissed' ? 'tag tag-no' : 'tag tag-makeup'}">${escapeHtml(slot.status === 'approved' ? 'Saved' : slot.status)}</span>
          </div>
        `).join('')
      : '<p style="padding: 1rem; color: var(--text-muted); font-size: 0.88rem;">No lesson schedules saved yet.</p>';
  }

  if (tutorScheduleRequestForm) {
    const todayDate = new Date().toISOString().split('T')[0];
    scheduleEffectiveFrom.value = todayDate;
    scheduleEffectiveFrom.min = todayDate;

    tutorScheduleRequestForm.addEventListener('submit', async event => {
      event.preventDefault();
      const assignment = tutorAssignmentRows.find(row => row.id === scheduleAssignmentSelect.value);
      const weekdays = [...tutorScheduleRequestForm.querySelectorAll('input[name="scheduleWeekday"]:checked')]
        .map(input => Number(input.value));

      if (!assignment) {
        scheduleRequestStatus.style.color = 'var(--danger)';
        scheduleRequestStatus.textContent = 'Choose a student currently assigned to you.';
        return;
      }
      if (weekdays.length === 0) {
        scheduleRequestStatus.style.color = 'var(--danger)';
        scheduleRequestStatus.textContent = 'Select at least one regular weekday.';
        return;
      }

      submitScheduleRequestBtn.disabled = true;
      scheduleRequestStatus.style.color = 'var(--text-muted)';
      scheduleRequestStatus.textContent = 'Saving schedule...';

      try {
        const { error: insertError } = await supabase
          .from('tutor_lesson_slots')
          .insert(weekdays.map(weekday => ({
            assignment_id: assignment.id,
            student_id: assignment.student_id,
            tutor_id: signedInTutorId,
            subject: scheduleSubjectInput.value.trim(),
            lesson_category: scheduleCategorySelect.value,
            weekday,
            effective_from: scheduleEffectiveFrom.value,
            status: 'approved',
            notes: scheduleRequestNote.value.trim() || null
          })));
        if (insertError) throw insertError;

        tutorScheduleRequestForm.reset();
        scheduleEffectiveFrom.value = todayDate;
        scheduleEffectiveFrom.min = todayDate;
        scheduleRequestStatus.style.color = 'var(--success)';
        scheduleRequestStatus.textContent = `Schedule saved and ready for reports (${weekdays.map(day => weekdayNames[day]).join(', ')}).`;
        await loadTutorLessonSlots();
      } catch (error) {
        scheduleRequestStatus.style.color = 'var(--danger)';
        scheduleRequestStatus.textContent = error.code === '23505'
          ? 'This subject already has a schedule for one of those weekdays and start dates.'
          : error.message || 'Unable to save the schedule.';
      } finally {
        submitScheduleRequestBtn.disabled = false;
      }
    });
  }

  async function loadTutorAssignmentRequests() {
    if (!tutorMyRequestsList || !signedInTutorId) return;
    const { data, error } = await supabase
      .from('student_assignment_requests')
      .select('student_name, request_type, notes, status, created_at')
      .eq('tutor_id', signedInTutorId)
      .order('created_at', { ascending: false });

    if (error) {
      tutorMyRequestsList.innerHTML = `<p style="padding: 1rem; color: var(--danger); font-size: 0.85rem;">Unable to load your requests: ${escapeHtml(error.message)}</p>`;
      return;
    }

    const rows = data || [];
    if (rows.length === 0) {
      tutorMyRequestsList.innerHTML = '<p style="padding: 1rem; color: var(--text-muted); font-size: 0.88rem;">No assignment requests submitted yet.</p>';
      return;
    }

    tutorMyRequestsList.innerHTML = rows.map(r => {
      let statusClass = 'tag tag-makeup';
      if (r.status === 'approved') statusClass = 'tag tag-yes';
      else if (r.status === 'dismissed') statusClass = 'tag tag-no';
      const typeLabel = r.request_type === 'cover' ? 'Temporary Cover' : 'Regular Student';
      return `
        <div class="tutor-list-item">
          <div style="display: flex; flex-direction: column; gap: 0.15rem;">
            <strong>${escapeHtml(r.student_name)} <span style="font-weight: 400; color: var(--text-muted); font-size: 0.82rem;">(${typeLabel})</span></strong>
            ${r.notes ? `<span style="font-size: 0.8rem; color: var(--text-muted);">${escapeHtml(r.notes)}</span>` : ''}
            <span style="font-size: 0.75rem; color: var(--text-muted);">Requested ${formatDate(r.created_at.slice(0, 10))}</span>
          </div>
          <span class="${statusClass}">${escapeHtml(r.status)}</span>
        </div>
      `;
    }).join('');
  }

  if (portalRequestStudentForm) {
    portalRequestStudentForm.addEventListener('submit', async event => {
      event.preventDefault();
      const studentName = (reqStudentNameInput?.value || '').trim();
      if (!studentName || !signedInTutorId || !signedInTutorNameValue) return;

      submitRequestStudentBtn.disabled = true;
      requestStudentStatus.style.color = 'var(--text-muted)';
      requestStudentStatus.textContent = 'Sending request...';

      try {
        const { error } = await supabase
          .from('student_assignment_requests')
          .insert([{
            tutor_id: signedInTutorId,
            tutor_name: signedInTutorNameValue,
            student_name: studentName,
            request_type: reqAssignmentType?.value || 'primary',
            notes: (reqAssignmentNote?.value || '').trim() || null
          }]);
        if (error) throw error;

        portalRequestStudentForm.reset();
        requestStudentStatus.style.color = 'var(--success)';
        requestStudentStatus.textContent = 'Request sent to Admin for approval.';
        await loadTutorAssignmentRequests();
      } catch (err) {
        requestStudentStatus.style.color = 'var(--danger)';
        requestStudentStatus.textContent = err.code === '23505'
          ? 'You already have a pending request for this student and assignment type.'
          : err.message || 'Unable to send request.';
      } finally {
        submitRequestStudentBtn.disabled = false;
      }
    });
  }

  supabase.auth.onAuthStateChange((event, session) => {
    if ((event === 'SIGNED_IN' || event === 'INITIAL_SESSION' || event === 'TOKEN_REFRESHED') && session?.user) {
      restoreSession().catch(error => {
        signInMessage.textContent = error.message || 'Unable to load your tutor account.';
      });
    }
  });

  restoreSession().catch(error => {
    signInMessage.textContent = error.message || 'Unable to load your tutor account.';
  });
});
