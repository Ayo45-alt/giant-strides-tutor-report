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
  const reportCard = document.getElementById('tutorReportCard');
  const signedInTutorName = document.getElementById('signedInTutorName');
  const signOutButton = document.getElementById('tutorSignOutButton');
  const studentNameInput = document.getElementById('studentName');
  const classDateInput = document.getElementById('classDate');
  const duplicateClassWarning = document.getElementById('duplicateClassWarning');
  const classTypeSelect = document.getElementById('classType');
  const lessonCategorySelect = document.getElementById('lessonCategory');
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
  let studentsList = [];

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

  async function checkSameDayDuplicate(tutorName, studentId, classDate) {
    if (!tutorName || !studentId || !classDate) return [];
    const { data, error } = await supabase
      .from('reports')
      .select('id, topic, class_type')
      .eq('tutor_name', tutorName)
      .eq('student_id', studentId)
      .eq('class_date', classDate);
    if (error) {
      console.warn('Duplicate check skipped:', error.message);
      return [];
    }
    return data || [];
  }

  async function updateDuplicateWarning() {
    if (!duplicateClassWarning) return;
    const tutorName = tutorInput.value.trim();
    const studentName = studentNameInput.value.trim();
    const classDate = classDateInput.value;
    const matchedStudent = studentsList.find(s => s.name.toLowerCase() === studentName.toLowerCase());

    if (!tutorName || !matchedStudent || !classDate) {
      duplicateClassWarning.style.display = 'none';
      duplicateClassWarning.textContent = '';
      return;
    }

    const existing = await checkSameDayDuplicate(tutorName, matchedStudent.id, classDate);
    if (existing.length > 0) {
      const topics = existing.map(r => r.topic).filter(Boolean).join(', ');
      duplicateClassWarning.textContent = `Heads up: You already submitted ${existing.length} report(s) for ${matchedStudent.name} on ${classDate}${topics ? ` (${topics})` : ''}. You can still submit if a second class took place today.`;
      duplicateClassWarning.style.display = 'block';
    } else {
      duplicateClassWarning.style.display = 'none';
      duplicateClassWarning.textContent = '';
    }
  }

  studentNameInput.addEventListener('change', updateDuplicateWarning);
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
      await loadStudents();
      signInCard.style.display = 'none';
      reportCard.style.display = 'block';
      updateEmailNotice();
    } finally {
      profileLoadInFlight = false;
    }
  }

  async function loadStudents() {
    const { data, error } = await supabase
      .from('students')
      .select('id, name')
      .eq('active', true)
      .order('name', { ascending: true });
    if (error) throw error;

    studentsList = data || [];
    const placeholderText = studentsList.length === 0
      ? 'No students currently assigned to your account'
      : 'Select an assigned student...';
    const placeholderOption = document.createElement('option');
    placeholderOption.value = '';
    placeholderOption.disabled = true;
    placeholderOption.selected = true;
    placeholderOption.textContent = placeholderText;

    studentNameInput.replaceChildren(
      placeholderOption,
      ...studentsList.map(student => {
        const option = document.createElement('option');
        option.value = student.name;
        option.textContent = student.name;
        return option;
      })
    );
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
    studentsList = [];
    studentNameInput.replaceChildren();
    signInCard.style.display = 'block';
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

    const tutor_name = tutorInput.value.trim();
    const student_name = studentNameInput.value.trim();
    const selectedStudent = studentsList.find(student => student.name.toLowerCase() === student_name.toLowerCase());
    if (!selectedStudent) {
      alert('Choose a student from the school list. If the student is missing, contact the administrator to add them.');
      studentNameInput.focus();
      return;
    }

    const class_date = classDateInput.value;
    const class_type = classTypeSelect.value;
    const lesson_category = lessonCategorySelect.value;
    const makeup_date = (class_type === 'Make-up Class') ? makeupDateInput.value : null;
    const makeup_month = makeup_date ? makeup_date.slice(0, 7) : null;

    if (class_type === 'Make-up Class' && !makeup_date) {
      alert('Please select the date of the missed class this lesson is covering.');
      makeupDateInput.focus();
      return;
    }

    const subject = document.getElementById('subject').value.trim();
    const topic = document.getElementById('topic').value.trim();
    const assignment_given = form.querySelector('input[name="assignmentGiven"]:checked').value;
    const assignment_details = assignmentDetails.value.trim();
    const learner_observation = document.getElementById('learnerObservation').value.trim();
    const other_feedback = document.getElementById('otherFeedback').value.trim();

    const existingSameDay = await checkSameDayDuplicate(tutor_name, selectedStudent.id, class_date);
    if (existingSameDay.length > 0) {
      const topics = existingSameDay.map(r => r.topic).filter(Boolean).join(', ');
      const proceed = confirm(
        `You already submitted ${existingSameDay.length} report(s) for ${selectedStudent.name} on ${class_date}${topics ? ` (${topics})` : ''}.\n\nClick OK to confirm a second class took place today, or Cancel to review the date.`
      );
      if (!proceed) return;
    }

    const payload = {
      tutor_name,
      student_name,
      student_id: selectedStudent.id,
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
