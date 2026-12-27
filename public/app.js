document.addEventListener('DOMContentLoaded', () => {
  // Initialize Supabase client
  const supabase = window.supabase.createClient(window.SUPABASE_URL, window.SUPABASE_ANON_KEY, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
  });

  const form = document.getElementById('tutorReportForm');
  const tutorInput = document.getElementById('tutorInput');
  const signInCard = document.getElementById('tutorSignInCard');
  const signInForm = document.getElementById('tutorSignInForm');
  const signInEmail = document.getElementById('tutorSignInEmail');
  const signInButton = document.getElementById('tutorSignInButton');
  const signInMessage = document.getElementById('tutorSignInMessage');
  const scheduleOnboardingCard = document.getElementById('tutorScheduleOnboardingCard');
  const scheduleOnboardingForm = document.getElementById('tutorScheduleOnboardingForm');
  const scheduleOnboardingStudents = document.getElementById('tutorScheduleOnboardingStudents');
  const scheduleOnboardingStartDate = document.getElementById('onboardingScheduleStartDate');
  const scheduleOnboardingStatus = document.getElementById('tutorScheduleOnboardingStatus');
  const submitScheduleOnboardingButton = document.getElementById('submitScheduleOnboardingButton');
  const reportCard = document.getElementById('tutorReportCard');
  const lessonScheduleApprovalNotice = document.getElementById('lessonScheduleApprovalNotice');
  const signedInTutorName = document.getElementById('signedInTutorName');
  const signOutButton = document.getElementById('tutorSignOutButton');
  const lessonSlotSelect = document.getElementById('lessonSlot');
  const lessonSlotSummary = document.getElementById('lessonSlotSummary');
  const classDateInput = document.getElementById('classDate');
  const duplicateClassWarning = document.getElementById('duplicateClassWarning');
  const classTypeSelect = document.getElementById('classType');
  const makeupDateGroup = document.getElementById('makeupDateGroup');
  const makeupDateInput = document.getElementById('makeupDate');
  const assignmentYes = document.getElementById('assignmentYes');
  const assignmentNo = document.getElementById('assignmentNo');
  const assignmentDetailsGroup = document.getElementById('assignmentDetailsGroup');
  const assignmentDetails = document.getElementById('assignmentDetails');
  const submitBtn = document.getElementById('submitBtn');
  const emailCopyCheckbox = document.getElementById('emailCopyCheckbox');
  const emailTargetNotice = document.getElementById('emailTargetNotice');
  const tutorTargetEmail = document.getElementById('tutorTargetEmail');

  let selectedTutorEmail = '';
  let tutorUser = null;
  let tutorRecordId = null;
  let lessonSlots = [];
  const weekdayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

  function updateEmailNotice() {
    if (emailCopyCheckbox && emailCopyCheckbox.checked) {
      if (selectedTutorEmail) {
        tutorTargetEmail.textContent = selectedTutorEmail;
        emailTargetNotice.style.display = 'block';
      } else {
        emailTargetNotice.style.display = 'none';
      }
    } else {
      if (emailTargetNotice) emailTargetNotice.style.display = 'none';
    }
  }

  if (emailCopyCheckbox) {
    emailCopyCheckbox.addEventListener('change', updateEmailNotice);
  }

  async function checkScheduledOccurrenceDuplicate(slotId, scheduledDate) {
    if (!slotId || !scheduledDate) return [];
    const [classDateResult, makeupDateResult] = await Promise.all([
      supabase
      .from('reports')
      .select('id, topic, class_type')
        .eq('lesson_slot_id', slotId)
        .eq('class_date', scheduledDate),
      supabase
        .from('reports')
        .select('id, topic, class_type')
        .eq('lesson_slot_id', slotId)
        .eq('makeup_date', scheduledDate)
    ]);
    if (classDateResult.error) throw classDateResult.error;
    if (makeupDateResult.error) throw makeupDateResult.error;
    return [...(classDateResult.data || []), ...(makeupDateResult.data || [])];
  }

  async function checkStudentDateReports(studentId, classDate) {
    if (!studentId || !classDate) return [];
    const { data, error } = await supabase
      .from('reports')
      .select('id, subject, class_type')
      .eq('student_id', studentId)
      .eq('class_date', classDate);

    if (error) throw error;
    return data || [];
  }

  async function updateDuplicateWarning() {
    if (!duplicateClassWarning) return;
    const selectedSlot = lessonSlots.find(slot => slot.id === lessonSlotSelect.value);
    const scheduledDate = classTypeSelect.value === 'Make-up Class'
      ? makeupDateInput.value
      : classDateInput.value;

    if (!selectedSlot || !scheduledDate) {
      duplicateClassWarning.style.display = 'none';
      duplicateClassWarning.textContent = '';
      return;
    }

    try {
      const existing = await checkScheduledOccurrenceDuplicate(selectedSlot.id, scheduledDate);
      if (existing.length > 0) {
        duplicateClassWarning.textContent = `A report already exists for ${selectedSlot.student_name} — ${selectedSlot.subject} on the scheduled date ${scheduledDate}. This scheduled occurrence can only be reported once.`;
        duplicateClassWarning.style.display = 'block';
      } else {
        duplicateClassWarning.style.display = 'none';
        duplicateClassWarning.textContent = '';
      }
    } catch (error) {
      duplicateClassWarning.textContent = `Could not check for an existing report: ${error.message}. The database will still reject a duplicate scheduled lesson.`;
      duplicateClassWarning.style.display = 'block';
    }
  }

  lessonSlotSelect.addEventListener('change', () => {
    const selectedSlot = lessonSlots.find(slot => slot.id === lessonSlotSelect.value);
    lessonSlotSummary.textContent = selectedSlot
      ? `${selectedSlot.student_name} — ${selectedSlot.subject} · ${selectedSlot.lesson_category} · Every ${weekdayNames[selectedSlot.weekday]}`
      : '';
    updateDuplicateWarning();
  });
  classTypeSelect.addEventListener('change', updateDuplicateWarning);
  makeupDateInput.addEventListener('change', updateDuplicateWarning);
  classDateInput.addEventListener('change', updateDuplicateWarning);

  // Set default class date to today
  const today = new Date().toISOString().split('T')[0];
  classDateInput.value = today;
  classDateInput.max = today; // Prevent future entries
  classDateInput.min = '2026-01-01'; // Prevent ancient entries (1846!)

  let profileLoadInFlight = false;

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

  async function loadTutorProfile() {
    if (profileLoadInFlight) return;
    profileLoadInFlight = true;
    try {
      signInCard.style.display = 'block';
      reportCard.style.display = 'none';

      const urlError = getUrlAuthError();
      if (urlError) {
        signInMessage.textContent = `Sign-in link error: ${urlError}`;
        return;
      }

      const { data: { session }, error: sessionError } = await supabase.auth.getSession();
      if (sessionError) throw sessionError;
      const user = session?.user;
      if (!user) return;

      const { error: linkError } = await supabase.rpc('link_tutor_account');
      if (linkError) {
        signInMessage.textContent = linkError.message;
        return;
      }

      const { data: tutor, error: tutorError } = await supabase
        .from('tutors')
        .select('id, name, email')
        .eq('auth_user_id', user.id)
        .single();
      if (tutorError) throw tutorError;

      tutorUser = user;
      tutorRecordId = tutor.id;
      tutorInput.value = tutor.name;
      selectedTutorEmail = tutor.email || user.email || '';
      signedInTutorName.textContent = tutor.name;
      await loadTutorLessonSlots();
      const needsScheduleOnboarding = await loadTutorScheduleOnboarding();
      signInCard.style.display = 'none';
      scheduleOnboardingCard.style.display = needsScheduleOnboarding ? 'block' : 'none';
      reportCard.style.display = needsScheduleOnboarding ? 'none' : 'block';
      updateEmailNotice();
    } finally {
      profileLoadInFlight = false;
    }
  }

  async function loadTutorLessonSlots() {
    const { data: slots, error: slotsError } = await supabase
      .from('tutor_lesson_slots')
      .select('id, assignment_id, student_id, subject, lesson_category, weekday, effective_from, effective_to, status')
      .eq('tutor_id', tutorRecordId)
      .order('subject', { ascending: true });
    if (slotsError) throw slotsError;

    const todayDate = new Date().toISOString().split('T')[0];
    const allSlots = slots || [];
    const currentSlots = allSlots.filter(slot => slot.status === 'approved'
      && (!slot.effective_to || slot.effective_to >= todayDate));
    const pendingSlots = allSlots.filter(slot => slot.status === 'pending');
    const studentIds = [...new Set(currentSlots.map(slot => slot.student_id))];
    let studentsById = new Map();
    if (studentIds.length) {
      const { data: students, error: studentsError } = await supabase
        .from('students')
        .select('id, name')
        .in('id', studentIds)
        .eq('active', true);
      if (studentsError) throw studentsError;
      studentsById = new Map((students || []).map(student => [student.id, student.name]));
    }

    lessonSlots = currentSlots
      .filter(slot => studentsById.has(slot.student_id))
      .map(slot => ({ ...slot, student_name: studentsById.get(slot.student_id) }))
      .sort((left, right) => left.student_name.localeCompare(right.student_name)
        || left.subject.localeCompare(right.subject)
        || left.weekday - right.weekday);

    const placeholderText = lessonSlots.length === 0
      ? 'No saved lesson schedules. Add one in the Tutor Portal.'
      : 'Select a saved lesson...';
    const placeholderOption = document.createElement('option');
    placeholderOption.value = '';
    placeholderOption.disabled = true;
    placeholderOption.selected = true;
    placeholderOption.textContent = placeholderText;

    lessonSlotSelect.replaceChildren(
      placeholderOption,
      ...lessonSlots.map(slot => {
        const option = document.createElement('option');
        option.value = slot.id;
        option.textContent = `${slot.student_name} — ${slot.subject} (${weekdayNames[slot.weekday]}, ${slot.lesson_category})`;
        return option;
      })
    );

    if (lessonScheduleApprovalNotice) {
      lessonScheduleApprovalNotice.style.display = pendingSlots.length ? 'block' : 'none';
      lessonScheduleApprovalNotice.textContent = pendingSlots.length
        ? 'This schedule is not active yet. Refresh after the schedule update has been applied.'
        : '';
    }
  }

  function createOnboardingScheduleRow(subject = '') {
    return `
      <div class="onboarding-schedule-row" style="padding: 0.9rem; margin-top: 0.75rem; border: 1px solid var(--border); border-radius: 8px;">
        <div class="form-group">
          <label>Subject / skill</label>
          <input type="text" data-onboarding-subject maxlength="150" required placeholder="e.g. Mathematics" value="${escapeHtml(subject)}">
        </div>
        <div class="form-group">
          <label>Lesson category</label>
          <select data-onboarding-category required>
            <option value="Individual">Individual</option>
            <option value="GCSE">GCSE</option>
            <option value="Group">Group</option>
          </select>
        </div>
        <fieldset class="form-group" style="border: 0; padding: 0; margin: 0 0 0.5rem;">
          <legend style="font-weight: 600; margin-bottom: 0.5rem;">Regular weekday(s)</legend>
          <div style="display: flex; flex-wrap: wrap; gap: 0.65rem;">
            ${[1, 2, 3, 4, 5, 6, 0].map(day => `
              <label><input type="checkbox" data-onboarding-weekday value="${day}"> ${weekdayNames[day]}</label>
            `).join('')}
          </div>
        </fieldset>
        <button type="button" class="btn btn-outline" data-remove-onboarding-schedule style="display: none; width: auto; padding: 0.35rem 0.65rem;">Remove subject</button>
      </div>
    `;
  }

  async function loadTutorScheduleOnboarding() {
    const { data: assignments, error: assignmentsError } = await supabase
      .from('tutor_student_assignments')
      .select('id, student_id, assignment_type, subject_suggestions')
      .eq('tutor_id', tutorRecordId)
      .eq('active', true);
    if (assignmentsError) throw assignmentsError;

    const activeAssignments = assignments || [];
    if (!activeAssignments.length) {
      scheduleOnboardingStudents.replaceChildren();
      return false;
    }

    const studentIds = [...new Set(activeAssignments.map(assignment => assignment.student_id))];
    const [{ data: students, error: studentsError }, { data: slots, error: slotsError }] = await Promise.all([
      supabase
        .from('students')
        .select('id, name')
        .in('id', studentIds)
        .eq('active', true),
      supabase
        .from('tutor_lesson_slots')
        .select('assignment_id, status, effective_to')
        .eq('tutor_id', tutorRecordId)
        .in('assignment_id', activeAssignments.map(assignment => assignment.id))
    ]);
    if (studentsError) throw studentsError;
    if (slotsError) throw slotsError;

    const studentById = new Map((students || []).map(student => [student.id, student]));
    const todayDate = new Date().toISOString().split('T')[0];
    const configuredAssignmentIds = new Set((slots || [])
      .filter(slot => slot.status === 'pending'
        || (slot.status === 'approved' && (!slot.effective_to || slot.effective_to >= todayDate)))
      .map(slot => slot.assignment_id));
    const missingSchedules = activeAssignments
      .filter(assignment => studentById.has(assignment.student_id)
        && !configuredAssignmentIds.has(assignment.id))
      .map(assignment => ({
        ...assignment,
        student_name: studentById.get(assignment.student_id).name,
        subject_suggestions: (assignment.subject_suggestions || [])
          .map(subject => String(subject).trim())
          .filter(Boolean)
      }))
      .sort((left, right) => left.student_name.localeCompare(right.student_name));

    if (!missingSchedules.length) {
      scheduleOnboardingStudents.replaceChildren();
      return false;
    }

    scheduleOnboardingStudents.innerHTML = missingSchedules.map(assignment => `
      <section data-onboarding-assignment="${escapeHtml(assignment.id)}"
        data-onboarding-student="${escapeHtml(assignment.student_id)}"
        style="padding: 1rem; margin-bottom: 1rem; border: 1px solid var(--border); border-radius: 10px;">
        <h3 style="margin-bottom: 0.5rem; color: var(--primary);">${escapeHtml(assignment.student_name)}</h3>
      <div data-onboarding-schedule-rows>${(assignment.subject_suggestions.length
        ? assignment.subject_suggestions
        : ['']).map(subject => createOnboardingScheduleRow(subject)).join('')}</div>
        <button type="button" class="btn btn-outline" data-add-onboarding-schedule
          style="width: auto; margin-top: 0.75rem; padding: 0.4rem 0.7rem;">Add another subject</button>
      </section>
    `).join('');
    scheduleOnboardingStudents.querySelectorAll('[data-onboarding-assignment]').forEach(assignmentCard => {
      const rows = assignmentCard.querySelector('[data-onboarding-schedule-rows]');
      if (rows.querySelectorAll('.onboarding-schedule-row').length > 1) {
      rows.querySelectorAll('[data-remove-onboarding-schedule]')
        .forEach(button => { button.style.display = 'inline-flex'; });
      }
    });
    return true;
  }

  const onboardingToday = new Date().toISOString().split('T')[0];
  scheduleOnboardingStartDate.value = onboardingToday;
  scheduleOnboardingStartDate.min = onboardingToday;

  scheduleOnboardingStudents.addEventListener('click', event => {
    const addButton = event.target.closest('[data-add-onboarding-schedule]');
    if (addButton) {
      const assignmentCard = addButton.closest('[data-onboarding-assignment]');
      const rows = assignmentCard.querySelector('[data-onboarding-schedule-rows]');
      rows.insertAdjacentHTML('beforeend', createOnboardingScheduleRow());
      const removeButtons = rows.querySelectorAll('[data-remove-onboarding-schedule]');
      removeButtons.forEach(button => { button.style.display = 'inline-flex'; });
      return;
    }

    const removeButton = event.target.closest('[data-remove-onboarding-schedule]');
    if (removeButton) {
      const rows = removeButton.closest('[data-onboarding-schedule-rows]');
      removeButton.closest('.onboarding-schedule-row').remove();
      if (rows.querySelectorAll('.onboarding-schedule-row').length === 1) {
        rows.querySelector('[data-remove-onboarding-schedule]').style.display = 'none';
      }
    }
  });

  scheduleOnboardingForm.addEventListener('submit', async event => {
    event.preventDefault();
    const scheduleRows = [];
    const uniqueOccurrences = new Set();
    const effectiveFrom = scheduleOnboardingStartDate.value;

    for (const assignmentCard of scheduleOnboardingStudents.querySelectorAll('[data-onboarding-assignment]')) {
      const assignmentId = assignmentCard.dataset.onboardingAssignment;
      const studentId = assignmentCard.dataset.onboardingStudent;
      const subjectRows = assignmentCard.querySelectorAll('.onboarding-schedule-row');
      if (!subjectRows.length) {
        scheduleOnboardingStatus.textContent = 'Add at least one subject for every student shown.';
        return;
      }

      for (const subjectRow of subjectRows) {
        const subject = subjectRow.querySelector('[data-onboarding-subject]').value.trim();
        const lessonCategory = subjectRow.querySelector('[data-onboarding-category]').value;
        const weekdays = [...subjectRow.querySelectorAll('[data-onboarding-weekday]:checked')]
          .map(input => Number(input.value));
        if (!subject || !weekdays.length) {
          scheduleOnboardingStatus.textContent = 'Enter a subject and select at least one weekday for every schedule.';
          return;
        }

        for (const weekday of weekdays) {
          const uniqueKey = `${assignmentId}|${subject.toLowerCase()}|${weekday}`;
          if (uniqueOccurrences.has(uniqueKey)) {
            scheduleOnboardingStatus.textContent = `You listed ${subject} more than once for the same weekday. Combine the weekdays or remove the duplicate.`;
            return;
          }
          uniqueOccurrences.add(uniqueKey);
          scheduleRows.push({
            assignment_id: assignmentId,
            student_id: studentId,
            tutor_id: tutorRecordId,
            subject,
            lesson_category: lessonCategory,
            weekday,
            effective_from: effectiveFrom,
            status: 'approved',
            notes: 'Submitted during first sign-in schedule setup'
          });
        }
      }
    }

    if (!scheduleRows.length) {
      scheduleOnboardingStatus.textContent = 'No schedules to save. Add each subject and its regular weekday(s).';
      return;
    }

    submitScheduleOnboardingButton.disabled = true;
    scheduleOnboardingStatus.style.color = 'var(--text-muted)';
    scheduleOnboardingStatus.textContent = 'Saving your schedules...';
    try {
      const { error } = await supabase.from('tutor_lesson_slots').insert(scheduleRows);
      if (error) throw error;

      await loadTutorLessonSlots();
      scheduleOnboardingCard.style.display = 'none';
      reportCard.style.display = 'block';
      scheduleOnboardingStatus.style.color = 'var(--success)';
      scheduleOnboardingStatus.textContent = '';
    } catch (error) {
      scheduleOnboardingStatus.style.color = 'var(--danger)';
      scheduleOnboardingStatus.textContent = error.code === '23505'
        ? 'A matching schedule already exists for one of these subjects and weekdays. Refresh the page and check your schedule list.'
        : error.message || 'Unable to save schedules. Please try again.';
    } finally {
      submitScheduleOnboardingButton.disabled = false;
    }
  });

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
      signInMessage.textContent = 'Check your email for a secure sign-in link. You will stay signed in on this device.';
    } catch (error) {
      signInMessage.textContent = error.message || 'Unable to send a sign-in link.';
    } finally {
      signInButton.disabled = false;
    }
  });

  signOutButton.addEventListener('click', async () => {
    const { error } = await supabase.auth.signOut();
    if (error) {
      alert(error.message);
      return;
    }
    tutorUser = null;
    tutorInput.value = '';
    lessonSlots = [];
    lessonSlotSelect.replaceChildren();
    signInCard.style.display = 'block';
    scheduleOnboardingCard.style.display = 'none';
    reportCard.style.display = 'none';
  });

  // Handle Assignment Details visibility toggle
  function toggleAssignmentDetails() {
    if (assignmentYes.checked) {
      assignmentDetailsGroup.classList.add('show');
      assignmentDetails.required = true;
    } else {
      assignmentDetailsGroup.classList.remove('show');
      assignmentDetails.required = false;
      assignmentDetails.value = '';
    }
  }

  assignmentYes.addEventListener('change', toggleAssignmentDetails);
  assignmentNo.addEventListener('change', toggleAssignmentDetails);

  // Handle Class Type & Make-up For toggle
  function toggleClassType() {
    if (classTypeSelect.value === 'Make-up Class') {
      makeupDateGroup.classList.add('show');
      makeupDateInput.required = true;
      makeupDateInput.max = new Date().toISOString().split('T')[0];
    } else {
      makeupDateGroup.classList.remove('show');
      makeupDateInput.required = false;
      makeupDateInput.value = '';
      makeupDateInput.style.borderColor = 'var(--border)';
      makeupDateInput.style.boxShadow = 'none';
    }
  }

  classTypeSelect.addEventListener('change', toggleClassType);

  // Form Client-side validation style utility
  function validateField(inputElement) {
    if (!inputElement.required) return true;
    
    // For radio buttons check group
    if (inputElement.type === 'radio') {
      const name = inputElement.name;
      const checked = form.querySelector(`input[name="${name}"]:checked`);
      return !!checked;
    }

    const isValid = inputElement.value.trim() !== '';
    if (!isValid) {
      inputElement.style.borderColor = 'var(--danger)';
      inputElement.style.boxShadow = '0 0 0 3px rgba(229, 62, 98, 0.15)';
    } else {
      inputElement.style.borderColor = 'var(--border)';
      inputElement.style.boxShadow = 'none';
    }
    return isValid;
  }

  // Reset custom styling on input focus
  form.querySelectorAll('input, textarea').forEach(el => {
    el.addEventListener('input', () => {
      el.style.borderColor = 'var(--border)';
      el.style.boxShadow = 'none';
    });
  });

  function formatDateLabel(dateString) {
    if (!dateString) return '';
    const date = new Date(dateString);
    if (isNaN(date.getTime())) return dateString;
    return date.toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' });
  }

  function buildReceiptEmailHtml(data) {
    const esc = (str) => {
      if (!str) return '';
      return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
    };

    const assignmentHtml = (data.assignment_given === 'Yes' && data.assignment_details) 
      ? '<div style="font-size: 13px; font-weight: 700; color: #1B4DF5; text-transform: uppercase; letter-spacing: 0.5px; margin-top: 16px; margin-bottom: 6px;">Assignment Details</div><div style="background: #ffffff; border: 1px solid #e2e8f0; border-radius: 6px; padding: 12px; font-size: 14px; line-height: 1.5; color: #2d3748; white-space: pre-wrap;">' + esc(data.assignment_details) + '</div>'
      : '';

    const feedbackHtml = data.other_feedback 
      ? '<div style="font-size: 13px; font-weight: 700; color: #1B4DF5; text-transform: uppercase; letter-spacing: 0.5px; margin-top: 16px; margin-bottom: 6px;">Other Feedback / Remarks</div><div style="background: #ffffff; border: 1px solid #e2e8f0; border-radius: 6px; padding: 12px; font-size: 14px; line-height: 1.5; color: #2d3748; white-space: pre-wrap;">' + esc(data.other_feedback) + '</div>'
      : '';

    const makeupDisplay = data.makeup_date ? formatDateLabel(data.makeup_date) : (data.makeup_month || '');
    const makeupLabel = (data.class_type === 'Make-up Class' && makeupDisplay) 
      ? ` <span style="font-size: 12px; color: #B45309; font-weight: normal;">(Make-up for ${esc(makeupDisplay)})</span>` 
      : '';

    return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
</head>
<body style="font-family: 'Segoe UI', Arial, sans-serif; background-color: #f4f7fa; margin: 0; padding: 20px; color: #2d3748;">
  <div style="max-width: 600px; margin: 0 auto; background: #ffffff; border-radius: 12px; overflow: hidden; border: 1px solid #e2e8f0; box-shadow: 0 4px 6px -1px rgba(0,0,0,0.05);">
    <div style="background: #1B4DF5; color: #ffffff; padding: 24px 30px; border-bottom: 4px solid #F2A900;">
      <h1 style="margin: 0; font-size: 20px; font-weight: 700;">Giant Strides Online School</h1>
      <p style="margin: 4px 0 0 0; font-size: 13px; opacity: 0.9;">Official Daily Lesson Report Receipt</p>
    </div>
    
    <div style="padding: 28px 30px;">
      <div style="font-size: 15px; margin-bottom: 18px;">
        Hello <strong>${esc(data.tutor_name)}</strong>,
      </div>

      <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 18px; margin-bottom: 20px;">
        <table style="width: 100%; border-collapse: collapse; font-size: 14px;">
          <tr style="border-bottom: 1px solid #edf2f7;">
            <td style="padding: 7px 0; color: #718096; font-weight: 600;">Student Name</td>
            <td style="padding: 7px 0; text-align: right; font-weight: 600; color: #1a202c;">${esc(data.student_name)}</td>
          </tr>
          <tr style="border-bottom: 1px solid #edf2f7;">
            <td style="padding: 7px 0; color: #718096; font-weight: 600;">Date of Class</td>
            <td style="padding: 7px 0; text-align: right; color: #1a202c;">${esc(formatDateLabel(data.class_date) || data.class_date)}</td>
          </tr>
          <tr style="border-bottom: 1px solid #edf2f7;">
            <td style="padding: 7px 0; color: #718096; font-weight: 600;">Class Type</td>
            <td style="padding: 7px 0; text-align: right; color: #1a202c; font-weight: 600;">
              ${esc(data.class_type || 'Regular Class')}${makeupLabel}
            </td>
          </tr>
          <tr style="border-bottom: 1px solid #edf2f7;">
            <td style="padding: 7px 0; color: #718096; font-weight: 600;">Subject / Skill</td>
            <td style="padding: 7px 0; text-align: right; color: #1a202c;">${esc(data.subject)}</td>
          </tr>
          <tr style="border-bottom: 1px solid #edf2f7;">
            <td style="padding: 7px 0; color: #718096; font-weight: 600;">Topic Covered</td>
            <td style="padding: 7px 0; text-align: right; color: #1a202c;">${esc(data.topic)}</td>
          </tr>
          <tr>
            <td style="padding: 7px 0; color: #718096; font-weight: 600;">Assignment Given</td>
            <td style="padding: 7px 0; text-align: right; font-weight: 600; color: ${data.assignment_given === 'Yes' ? '#276749' : '#4a5568'};">
              ${esc(data.assignment_given)}
            </td>
          </tr>
        </table>
      </div>

      ${assignmentHtml}

      <div style="font-size: 13px; font-weight: 700; color: #1B4DF5; text-transform: uppercase; letter-spacing: 0.5px; margin-top: 16px; margin-bottom: 6px;">Learner Observation</div>
      <div style="background: #ffffff; border: 1px solid #e2e8f0; border-radius: 6px; padding: 12px; font-size: 14px; line-height: 1.5; color: #2d3748; white-space: pre-wrap;">${esc(data.learner_observation)}</div>

      ${feedbackHtml}
    </div>

    <div style="background: #f8fafc; padding: 16px 30px; text-align: center; font-size: 12px; color: #a0aec0; border-top: 1px solid #e2e8f0;">
      This is an automated receipt from Giant Strides Online School.<br>
      &copy; 2026 Giant Strides Online School. All Rights Reserved.
    </div>
  </div>
</body>
</html>
    `;
  }

  // Handle Form Submission
  form.addEventListener('submit', async (e) => {
    e.preventDefault();

    // Reset styles
    let isFormValid = true;
    const requiredInputs = form.querySelectorAll('[required]');
    
    requiredInputs.forEach(input => {
      // If conditional assignment details is hidden, skip it
      if (input.id === 'assignmentDetails' && !assignmentYes.checked) return;
      // If conditional makeup date is hidden, skip it
      if (input.id === 'makeupDate' && classTypeSelect.value !== 'Make-up Class') return;

      if (!validateField(input)) {
        isFormValid = false;
      }
    });

    if (!isFormValid) {
      alert('Please fill out all required fields marked with *');
      return;
    }

    if (!tutorUser) {
      alert('Please sign in with your registered tutor email before submitting a report.');
      return;
    }

    const selectedSlot = lessonSlots.find(slot => slot.id === lessonSlotSelect.value);
    if (!selectedSlot) {
      alert('Choose a saved recurring lesson. If it is missing, add the schedule in the Tutor Portal.');
      lessonSlotSelect.focus();
      return;
    }

    const tutor_name = tutorInput.value.trim();
    const student_name = selectedSlot.student_name;
    const class_date = classDateInput.value;
    const class_type = classTypeSelect.value;
    const lesson_category = selectedSlot.lesson_category;
    const makeup_date = (class_type === 'Make-up Class') ? makeupDateInput.value : null;
    const makeup_month = makeup_date ? makeup_date.slice(0, 7) : null;

    if (class_type === 'Make-up Class' && !makeup_date) {
      alert('Please select the date of the missed class this lesson is covering.');
      makeupDateInput.focus();
      return;
    }

    const subject = selectedSlot.subject;
    const topic = document.getElementById('topic').value.trim();
    const assignment_given = form.querySelector('input[name="assignmentGiven"]:checked').value;
    const assignment_details = assignmentDetails.value.trim();
    const learner_observation = document.getElementById('learnerObservation').value.trim();
    const other_feedback = document.getElementById('otherFeedback').value.trim();

    const scheduledDate = class_type === 'Make-up Class' ? makeup_date : class_date;
    let existingSameOccurrence;
    try {
      existingSameOccurrence = await checkScheduledOccurrenceDuplicate(selectedSlot.id, scheduledDate);
    } catch (error) {
      alert(`Could not check for a duplicate report: ${error.message}. Please try again.`);
      return;
    }
    if (existingSameOccurrence.length > 0) {
      alert(`A report already exists for ${student_name} — ${subject} on scheduled date ${scheduledDate}. Each recurring lesson can only be reported once.`);
      return;
    }

    let existingStudentDateReports;
    try {
      existingStudentDateReports = await checkStudentDateReports(selectedSlot.student_id, class_date);
    } catch (error) {
      alert(`Could not check for another report for this student on ${class_date}: ${error.message}. Please try again.`);
      return;
    }

    if (existingStudentDateReports.length > 0 && !confirm(
      `${student_name} already has a report for ${class_date}. If this was a separate lesson, choose OK to submit another report.`
    )) {
      return;
    }

    const payload = {
      tutor_name,
      student_name,
      student_id: selectedSlot.student_id,
      lesson_slot_id: selectedSlot.id,
      class_date,
      class_type,
      lesson_category,
      makeup_date: makeup_date || null,
      makeup_month: makeup_month || null,
      subject,
      topic,
      assignment_given,
      assignment_details: assignment_details || '',
      learner_observation,
      other_feedback: other_feedback || ''
    };

    // Show loading state
    submitBtn.disabled = true;
    submitBtn.textContent = 'Submitting Report...';

    try {
      const { data, error } = await supabase
        .from('reports')
        .insert([payload])
        .select('id')
        .single();

      if (error) {
        throw new Error(error.message || 'Failed to submit report. Please try again.');
      }

      const { error: mailError } = await supabase.functions.invoke('send-parent-report', {
        body: { report_id: data.id, tutor_copy: emailCopyCheckbox?.checked === true }
      });
      if (mailError) {
        const { error: statusError } = await supabase.rpc('mark_my_report_email_failed', {
          p_report_id: data.id
        });
        if (statusError) console.error('Unable to record parent email failure:', statusError.message);
        console.warn('Parent report email failed after report save:', mailError.message);
        window.location.href = 'success.html?email=failed';
        return;
      }

      window.location.href = 'success.html?email=sent';

    } catch (err) {
      alert(err.message);
    } finally {
      // Restore button state
      submitBtn.disabled = false;
      submitBtn.textContent = 'Submit Daily Report';
    }
  });

  // Restore an existing login and react immediately when magic-link auth completes.
  supabase.auth.onAuthStateChange((event, session) => {
    if ((event === 'SIGNED_IN' || event === 'INITIAL_SESSION' || event === 'TOKEN_REFRESHED') && session?.user && !tutorUser) {
      loadTutorProfile().catch(error => {
        console.error('Unable to load tutor session:', error);
        signInMessage.textContent = error.message || 'Unable to load your tutor account.';
      });
    }
  });

  loadTutorProfile().catch(error => {
    console.error('Unable to load tutor session:', error);
    signInMessage.textContent = error.message || 'Unable to load your tutor account.';
  });
});
