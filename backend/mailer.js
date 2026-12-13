const nodemailer = require('nodemailer');

const mailer = process.env.EMAIL_USER && process.env.EMAIL_PASS
    ? nodemailer.createTransport({
        service: 'gmail',
        auth: {
            user: process.env.EMAIL_USER,
            pass: process.env.EMAIL_PASS
        }
    })
    : null;

async function sendRequestDecisionEmail(reqItem) {
    if (!mailer || !reqItem || !reqItem.studentEmail) return;

    const decider = reqItem.decidedBy || 'OJT Coordinator';
    const isApproved = reqItem.status === 'approved';
    const subject = isApproved
        ? `OJT Company Request Approved: ${reqItem.company}`
        : `OJT Company Request Declined: ${reqItem.company}`;

    const text = isApproved
        ? `Hi ${reqItem.studentName || 'Student'},\n\nYour company request for ${reqItem.company} has been APPROVED by ${decider}. Please wait for your Letter of Intent.`
        : `Hi ${reqItem.studentName || 'Student'},\n\nYour company request for ${reqItem.company} has been DECLINED by ${decider}.\nReason: ${reqItem.reason || 'No reason provided.'}`;

    await mailer.sendMail({
        from: process.env.EMAIL_FROM || process.env.EMAIL_USER,
        to: reqItem.studentEmail,
        subject,
        text
    });
}

async function sendCoordinatorResetEmail({ to, name, resetUrl }) {
    if (!mailer || !to || !resetUrl) {
        console.warn('Coordinator reset email skipped: mailer not configured or missing recipient/URL. Reset URL:', resetUrl);
        return;
    }

    const subject = 'OJT Coordinator Password Reset';
    const text =
        `Hi ${name || 'Coordinator'},\n\n` +
        `We received a request to reset your OJT Coordinator password.\n` +
        `Open this link to set a new password (valid for 30 minutes):\n${resetUrl}\n\n` +
        `If you did not request this, please ignore this email.`;

    await mailer.sendMail({
        from: process.env.EMAIL_FROM || process.env.EMAIL_USER,
        to,
        subject,
        text
    });
}

async function sendCoordinatorPasswordChangedEmail({ to, name, username }) {
    if (!mailer || !to) {
        console.warn('Password changed email skipped: mailer not configured or missing recipient.');
        return;
    }

    const subject = 'OJT Coordinator Password Changed Successfully';
    const text =
        `Hi ${name || 'Coordinator'},\n\n` +
        `Your OJT Coordinator password${username ? ` for account (${username})` : ''} has been changed successfully.\n\n` +
        `If you did not make this change, please contact the OJT system administrator immediately.`;

    await mailer.sendMail({
        from: process.env.EMAIL_FROM || process.env.EMAIL_USER,
        to,
        subject,
        text
    });
}

module.exports = {
    sendRequestDecisionEmail,
    sendCoordinatorResetEmail,
    sendCoordinatorPasswordChangedEmail
};