function buildEmail(req) {
  const s = (typeof getSession === 'function') ? getSession() : null;
  const from = (s && s.name) ? s.name : 'OJT Coordinator';
  const sign = '\n\nThank you,\n' + from + '\nOJT Coordinator, ZPPSU On-the-Job Training';

  if (req.status === 'approved') {
    return {
      subject: 'OJT Company Request Approved: ' + req.company,
      body: 'Hi ' + req.studentName + ',\n\n' +
            'Good news! Your request to add “' + req.company + '” as your OJT company has been APPROVED.\n\n' +
            'Please wait for your Letter of Intent. We will send it to this email address.' + sign
    };
  }
  return {
    subject: 'OJT Company Request Update: ' + req.company,
    body: 'Hi ' + req.studentName + ',\n\n' +
          'Your request to add “' + req.company + '” as your OJT company was not approved.\n\n' +
          'Reason from the OJT Coordinator:\n' + req.reason + '\n\n' +
          'You may send another request, or choose a company from the dashboard.' + sign
  };
}

function sendEmail(to, subject, body) {
  const a = document.createElement('a');
  a.href = 'mailto:' + to + '?subject=' + encodeURIComponent(subject) +
           '&body=' + encodeURIComponent(body.replace(/\n/g, '\r\n'));
  document.body.appendChild(a);
  a.click();
  a.remove();
}

/* returns true if the email was prepared */
function emailStudent(req) {
  if (!req.studentEmail) { alert('This student has no email address on file.'); return false; }
  const mail = buildEmail(req);
  sendEmail(req.studentEmail, mail.subject, mail.body);
  return true;
}