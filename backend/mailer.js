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

module.exports = {
sendRequestDecisionEmail
};
