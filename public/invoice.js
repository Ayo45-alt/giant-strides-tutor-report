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
  const deferredItems = document.getElementById('invoiceDeferredItems');
  const tutorMonthlyCountBadge = document.getElementById('tutorMonthlyCountBadge');
  const tutorStudentTally = document.getElementById('tutorStudentTally');
  const tutorRecentClassesBody = document.getElementById('tutorRecentClassesBody');
  const sidebarTabs = document.querySelectorAll('.sidebar-tab');
  const tabContents = document.querySelectorAll('.tab-content');
  const tutorAssignedStudentsList = document.getElementById('tutorAssignedStudentsList');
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
    } finally {
      sessionRestoreInFlight = false;
    }
  }

  function renderItems(rows, container, includeAmount, includeNote) {
    if (rows.length === 0) {
      const cellCount = includeNote ? 6 : (includeAmount ? 6 : 4);
      container.innerHTML = `<tr><td colspan="${cellCount}" style="text-align: center; color: var(--text-muted);">No classes in this section.</td></tr>`;
      return;
    }

    container.innerHTML = rows.map(item => `
      <tr>
        <td data-label="Date">${formatDate(item.class_date)}</td>
        <td data-label="Student">${escapeHtml(item.student_name)}</td>
        <td data-label="Class type">${escapeHtml(item.class_type)}</td>
        ${includeNote
          ? `<td data-label="Category">${escapeHtml(item.lesson_category)}</td><td data-label="Rate">${formatMoney(item.rate)}</td><td data-label="Reason">${escapeHtml(item.note || 'Not payable.')}</td>`
          : includeAmount
          ? `<td data-label="Category">${escapeHtml(item.lesson_category)}</td><td data-label="Rate">${formatMoney(item.rate)}</td><td data-label="Amount">${formatMoney(item.amount)}</td>`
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
    status.textContent = 'Generating invoice from your submitted reports...';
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
      const deferred = rows.filter(item => item.item_status === 'deferred');

      renderItems(payable, payableItems, true, false);
      renderItems(extra, extraItems, true, true);
      renderItems(deferred, deferredItems, false, false);

      const [year, monthNumber] = month.split('-').map(Number);
      document.getElementById('invoiceMonthLabel').textContent =
        new Date(year, monthNumber - 1, 1).toLocaleDateString('en-NG', { month: 'long', year: 'numeric' });
      document.getElementById('invoiceGeneratedDate').textContent =
        new Date(invoice.generated_at).toLocaleDateString('en-NG', { day: '2-digit', month: 'short', year: 'numeric' });
      document.getElementById('invoiceTotal').textContent = formatMoney(invoice.total_amount);
      document.getElementById('invoiceExtraSection').style.display = extra.length ? 'block' : 'none';
      document.getElementById('invoiceDeferredSection').style.display = deferred.length ? 'block' : 'none';
      documentContainer.style.display = 'block';
      status.textContent = rows.length
        ? 'Invoice generated from your saved class reports.'
        : 'No reports were found for this month; the invoice total is zero.';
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
    const { data, error } = await supabase
      .from('students')
      .select('id, name')
      .eq('active', true)
      .order('name', { ascending: true });

    if (error) {
      tutorAssignedStudentsList.innerHTML = `<p style="padding: 1rem; color: var(--danger);">${escapeHtml(error.message)}</p>`;
      return;
    }

    const students = data || [];
    if (students.length === 0) {
      tutorAssignedStudentsList.innerHTML = '<p style="padding: 1rem; color: var(--text-muted); font-size: 0.88rem;">No students currently assigned to your roster.</p>';
      return;
    }

    tutorAssignedStudentsList.innerHTML = students.map(s => `
      <div class="tutor-list-item">
        <strong>${escapeHtml(s.name)}</strong>
        <span class="tag tag-yes">Assigned</span>
      </div>
    `).join('');
  }

  async function loadTutorAssignmentRequests() {
    if (!tutorMyRequestsList || !signedInTutorId) return;
    const { data, error } = await supabase
      .from('student_assignment_requests')
      .select('student_name, request_type, notes, status, created_at')
      .eq('tutor_id', signedInTutorId)
      .order('created_at', { ascending: false });

    if (error) {
      tutorMyRequestsList.innerHTML = '<p style="padding: 1rem; color: var(--text-muted); font-size: 0.85rem;">Requests will appear here once enabled.</p>';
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
      const typeLabel = r.request_type === 'cover' ? 'Temporary Cover' : 'New / Primary';
      return `
        <div class="tutor-list-item">
          <div style="display: flex; flex-direction: column; gap: 0.15rem;">
            <strong>${escapeHtml(r.student_name)} <span style="font-weight: 400; color: var(--text-muted); font-size: 0.82rem;">(${typeLabel})</span></strong>
            ${r.notes ? `<span style="font-size: 0.8rem; color: var(--text-muted);">${escapeHtml(r.notes)}</span>` : ''}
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
        requestStudentStatus.textContent = err.message || 'Unable to send request.';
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
