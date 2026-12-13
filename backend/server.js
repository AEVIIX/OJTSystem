const dns = require('dns');
dns.setServers(['8.8.8.8', '1.1.1.1']);

const crypto = require('crypto');
const path = require('path');
const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const dotenv = require('dotenv');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const multer = require('multer');
const XLSX = require('xlsx');

dotenv.config({ path: path.join(__dirname, '.env') });

const mailerModule = require(path.join(__dirname, 'mailer.js'));
const sendRequestDecisionEmail = mailerModule.sendRequestDecisionEmail;
const sendCoordinatorResetEmail = mailerModule.sendCoordinatorResetEmail;
const sendCoordinatorPasswordChangedEmail = mailerModule.sendCoordinatorPasswordChangedEmail;

const Admin = require(path.join(__dirname, 'models', 'Admin.js'));
const Coordinator = require(path.join(__dirname, 'models', 'Coordinator.js'));
const CourseCode = require(path.join(__dirname, 'models', 'CourseCode.js'));
const Student = require(path.join(__dirname, 'models', 'Student.js'));
const Company = require(path.join(__dirname, 'models', 'Company.js'));
const CompanyRequest = require(path.join(__dirname, 'models', 'CompanyRequest.js'));

const app = express();
const JWT_SECRET = process.env.JWT_SECRET;

if (!JWT_SECRET) {
    console.warn('WARNING: JWT_SECRET is missing from environment variables.');
}

app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Reuse the MongoDB connection between Vercel serverless invocations.
let cached = global.mongoose;

if (!cached) {
    cached = global.mongoose = {
        conn: null,
        promise: null
    };
}

async function connectDB() {
    if (cached.conn && mongoose.connection.readyState === 1) {
        return cached.conn;
    }

    if (!process.env.MONGO_URI) {
        throw new Error('MONGO_URI is missing from environment variables.');
    }

    if (!cached.promise || mongoose.connection.readyState === 0) {
        cached.promise = mongoose.connect(process.env.MONGO_URI)
            .then(connection => connection)
            .catch(error => {
                cached.promise = null;
                throw error;
            });
    }

    cached.conn = await cached.promise;
    return cached.conn;
}

// Connect to MongoDB before handling API requests.
app.use(async (req, res, next) => {
    try {
        await connectDB();
        next();
    } catch (error) {
        console.error('MONGODB CONNECTION ERROR:', error);
        res.status(500).json({
            success: false,
            message: 'Database connection failed.'
        });
    }
});

const upload = multer({
    storage: multer.memoryStorage(),
    limits: {
        fileSize: 5 * 1024 * 1024
    }
});

function normalizeCourse(course) {
    return String(course || '').trim().toUpperCase();
}

function coursePattern(course) {
    const clean = String(course || '').trim().toUpperCase();
    const escaped = clean.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`^\\s*${escaped.replace(/\s+/g, '\\s+')}\\s*$`, 'i');
}

function validISODate(value) {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
        return false;
    }

    const date = new Date(`${value}T00:00:00.000Z`);

    return !Number.isNaN(date.getTime()) &&
        date.toISOString().slice(0, 10) === value;
}

function createStudentPassword(lastName, birthdate) {
    const date = new Date(birthdate);

    const day = String(date.getUTCDate()).padStart(2, '0');
    const month = String(date.getUTCMonth() + 1).padStart(2, '0');
    const year = String(date.getUTCFullYear());

    const normalizedLastName = String(lastName || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toUpperCase()
        .replace(/[^A-Z0-9]/g, '');

    return normalizedLastName + day + month + year;
}

function createToken(payload) {
    if (!JWT_SECRET) {
        throw new Error('JWT_SECRET is missing from environment variables.');
    }

    return jwt.sign(payload, JWT_SECRET, {
        expiresIn: '1d'
    });
}

function verifyToken(token) {
    if (!JWT_SECRET) {
        throw new Error('JWT_SECRET is missing from environment variables.');
    }

    return jwt.verify(token, JWT_SECRET);
}

function verifyAdmin(req, res, next) {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return res.status(401).json({
            success: false,
            message: 'Authorization token is required.'
        });
    }

    const token = authHeader.split(' ')[1];

    try {
        const decoded = verifyToken(token);

        if (decoded.role !== 'admin') {
            return res.status(403).json({
                success: false,
                message: 'Admin access only.'
            });
        }

        req.admin = decoded;
        next();

    } catch (error) {
        return res.status(401).json({
            success: false,
            message: 'Invalid or expired token.'
        });
    }
}

async function verifyCoordinator(req, res, next) {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return res.status(401).json({
            success: false,
            message: 'Coordinator authorization is required.'
        });
    }

    try {
        const token = authHeader.split(' ')[1];
        const decoded = verifyToken(token);

        if (decoded.role !== 'coordinator' || !decoded.id) {
            return res.status(403).json({
                success: false,
                message: 'Coordinator access only.'
            });
        }

        const coordinator = await Coordinator.findById(decoded.id);

        if (!coordinator) {
            return res.status(401).json({
                success: false,
                message: 'Coordinator account not found.'
            });
        }

        req.coordinator = coordinator;
        next();

    } catch (error) {
        console.error('COORDINATOR AUTH ERROR:', error);

        return res.status(401).json({
            success: false,
            message: 'Invalid or expired coordinator token.'
        });
    }
}

async function verifyStudent(req, res, next) {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return res.status(401).json({
            success: false,
            message: 'Student authorization is required.'
        });
    }

    try {
        const token = authHeader.split(' ')[1];
        const decoded = verifyToken(token);

        if (decoded.role !== 'student' || !decoded.id) {
            return res.status(403).json({
                success: false,
                message: 'Student access only.'
            });
        }

        const student = await Student.findById(decoded.id).select('-password');

        if (!student) {
            return res.status(401).json({
                success: false,
                message: 'Student account not found.'
            });
        }

        req.student = student;
        next();

    } catch (error) {
        console.error('STUDENT AUTH ERROR:', error);

        return res.status(401).json({
            success: false,
            message: 'Invalid or expired student token.'
        });
    }
}

function duplicateError(res, error) {
    if (error.code === 11000) {
        const duplicateField = Object.keys(error.keyPattern || {})[0];

        return res.status(409).json({
            success: false,
            message: duplicateField
                ? `${duplicateField} already exists.`
                : 'Duplicate record detected.'
        });
    }

    console.error(error);

    return res.status(500).json({
        success: false,
        message: 'A server error occurred.'
    });
}

async function isCourseAssigned(course, excludedId = null) {
    const filter = {
        course: normalizeCourse(course)
    };

    if (excludedId) {
        filter._id = { $ne: excludedId };
    }

    return await Coordinator.exists(filter);
}

async function syncCourseCoordinator(course, coordinatorId) {
    const normalizedCourse = normalizeCourse(course);
    if (!normalizedCourse || !coordinatorId) return;

    await Company.updateMany(
        { course: coursePattern(normalizedCourse) },
        { $set: { coordinator: coordinatorId, course: normalizedCourse } }
    );

    await Student.updateMany(
        { course: coursePattern(normalizedCourse) },
        { $set: { coordinator: coordinatorId } }
    );
}

// ROOT ROUTE
app.get('/', (req, res) => {
    res.json({
        success: true,
        message: 'OJT System Backend is running.'
    });
});

// TEST ROUTE
app.get('/api/test', (req, res) => {
    res.json({
        success: true,
        message: 'OJT System API is working.'
    });
});

// ADMIN LOGIN
app.post('/api/admin/login', async (req, res) => {
    try {
        const { username, password } = req.body;

        if (!username || !password) {
            return res.status(400).json({
                success: false,
                message: 'Please enter your username and password.'
            });
        }

        const admin = await Admin.findOne({
            username: username.trim()
        });

        if (!admin) {
            return res.status(401).json({
                success: false,
                message: 'Invalid username or password.'
            });
        }

        const passwordMatch = await bcrypt.compare(
            password,
            admin.password
        );

        if (!passwordMatch) {
            return res.status(401).json({
                success: false,
                message: 'Invalid username or password.'
            });
        }

        const token = createToken({
            id: admin._id,
            username: admin.username,
            role: 'admin'
        });

        res.json({
            success: true,
            message: 'Admin login successful.',
            token,
            admin: {
                id: admin._id,
                username: admin.username,
                name: admin.name || admin.username,
                email: admin.email || '',
                contact: admin.contact || '',
                address: admin.address || '',
                photo: admin.photo || ''
            }
        });

    } catch (error) {
        duplicateError(res, error);
    }
});

// PUBLIC COURSE LIST WITH ASSIGNMENT STATUS
app.get('/api/coordinator/courses', async (req, res) => {
    try {
        const courses = await CourseCode.find()
            .select('course')
            .sort({ course: 1 });

        const coordinators = await Coordinator.find()
            .select('course');

        const assignedCourses = new Set(
            coordinators.map(item => normalizeCourse(item.course))
        );

        const availableCourses = courses.map(item => ({
            course: item.course,
            assigned: assignedCourses.has(normalizeCourse(item.course))
        }));

        res.json({
            success: true,
            courses: availableCourses
        });

    } catch (error) {
        console.error('LOAD COURSES ERROR:', error);

        res.status(500).json({
            success: false,
            message: 'Unable to load courses.'
        });
    }
});

// COORDINATOR SIGNUP
app.post('/api/coordinator/signup', async (req, res) => {
    try {
        const {
            name,
            email,
            contact,
            course,
            username,
            password
        } = req.body;

        if (!name || !email || !contact || !course || !username || !password) {
            return res.status(400).json({
                success: false,
                message: 'Please complete all required fields.'
            });
        }

        if (password.length < 8) {
            return res.status(400).json({
                success: false,
                message: 'Password must contain at least 8 characters.'
            });
        }

        const normalizedCourse = normalizeCourse(course);

        const existingUsername = await Coordinator.findOne({
            username: username.trim()
        });

        if (existingUsername) {
            return res.status(409).json({
                success: false,
                message: 'Username already exists.'
            });
        }

        const courseRecord = await CourseCode.findOne({
            course: normalizedCourse
        });

        if (!courseRecord) {
            return res.status(404).json({
                success: false,
                message: 'Selected course does not exist.'
            });
        }

        const assigned = await isCourseAssigned(normalizedCourse);

        if (assigned) {
            return res.status(409).json({
                success: false,
                message: 'This course already has a coordinator. Please select another course.'
            });
        }

        const hashedPassword = await bcrypt.hash(password, 12);

        const coordinator = await Coordinator.create({
            name: name.trim(),
            email: email.trim(),
            contact: contact.trim(),
            course: normalizedCourse,
            code: courseRecord.code,
            username: username.trim(),
            password: hashedPassword
        });

        await syncCourseCoordinator(normalizedCourse, coordinator._id);

        res.status(201).json({
            success: true,
            message: 'Coordinator account created successfully.',
            courseCode: courseRecord.code,
            coordinator: {
                id: coordinator._id,
                name: coordinator.name,
                username: coordinator.username,
                course: coordinator.course
            }
        });

    } catch (error) {
        console.error('COORDINATOR SIGNUP ERROR:', error);

        if (error.code === 11000) {
            return duplicateError(res, error);
        }

        res.status(500).json({
            success: false,
            message: 'Unable to create coordinator account.'
        });
    }
});

// COORDINATOR LOGIN
app.post('/api/coordinator/login', async (req, res) => {
    try {
        const { username, password } = req.body;

        if (!username || !password) {
            return res.status(400).json({
                success: false,
                message: 'Please enter your username and password.'
            });
        }

        const coordinator = await Coordinator.findOne({
            username: username.trim()
        });

        if (!coordinator) {
            return res.status(401).json({
                success: false,
                message: 'Invalid username or password.'
            });
        }

        const passwordMatch = await bcrypt.compare(
            password,
            coordinator.password
        );

        if (!passwordMatch) {
            return res.status(401).json({
                success: false,
                message: 'Invalid username or password.'
            });
        }

        const token = createToken({
            id: coordinator._id,
            username: coordinator.username,
            course: coordinator.course,
            role: 'coordinator'
        });

        res.json({
            success: true,
            message: 'Coordinator login successful.',
            token,
            coordinator: {
                id: coordinator._id,
                name: coordinator.name,
                username: coordinator.username,
                course: coordinator.course,
                code: coordinator.code,
                email: coordinator.email || '',
                contact: coordinator.contact || '',
                address: coordinator.address || '',
                department: coordinator.department || '',
                photo: coordinator.photo || ''
            }
        });

    } catch (error) {
        console.error('COORDINATOR LOGIN ERROR:', error);

        res.status(500).json({
            success: false,
            message: 'Unable to log in.'
        });
    }
});

// STUDENT LOGIN
app.post('/api/student/login', async (req, res) => {
    try {
        const username = String(req.body.username || '').trim();
        const password = String(req.body.password || '');

        if (!username || !password) {
            return res.status(400).json({
                success: false,
                message: 'Please enter your Student ID and password.'
            });
        }

        const student = await Student.findOne({
            $or: [
                { studentId: username },
                { username: username }
            ]
        });

        if (!student || !student.password) {
            return res.status(401).json({
                success: false,
                message: 'Student ID or password is incorrect.'
            });
        }

        const passwordMatch = await bcrypt.compare(password, student.password);

        if (!passwordMatch) {
            return res.status(401).json({
                success: false,
                message: 'Student ID or password is incorrect.'
            });
        }

        const token = createToken({
            id: student._id,
            studentId: student.studentId || student.username,
            username: student.username,
            course: student.course,
            role: 'student'
        });

        const fullName = student.name || [student.firstName, student.lastName].filter(Boolean).join(' ');

        res.json({
            success: true,
            message: 'Student login successful.',
            token,
            student: {
                id: student._id,
                studentId: student.studentId || student.username,
                username: student.username,
                name: fullName,
                course: student.course || '',
                section: student.section || '',
                yearLevel: student.yearLevel || student.yearlevel || '',
                email: student.email || '',
                contact: student.contact || '',
                address: student.address || '',
                photo: student.photo || ''
            }
        });
    } catch (error) {
        console.error('STUDENT LOGIN ERROR:', error);
        res.status(500).json({
            success: false,
            message: 'Unable to log in.'
        });
    }
});

// COORDINATOR FORGOT PASSWORD (STEP 1: CONFIRM CONNECTED GMAIL IN POP-UP)
app.post('/api/coordinator/forgot-password', async (req, res) => {
    try {
        const email = String(req.body.email || '').trim().toLowerCase();

        if (!email) {
            return res.status(400).json({
                success: false,
                message: 'Please enter your connected Gmail address.'
            });
        }

        const coordinator = await Coordinator.findOne({
            email: new RegExp(`^${email.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i')
        });

        if (!coordinator) {
            return res.status(404).json({
                success: false,
                message: 'No coordinator account is connected to that Gmail address.'
            });
        }

        const rawToken = crypto.randomBytes(24).toString('hex');
        const hashedToken = crypto.createHash('sha256').update(rawToken).digest('hex');

        coordinator.resetPasswordToken = hashedToken;
        coordinator.resetPasswordExpires = new Date(Date.now() + 15 * 60 * 1000);
        await coordinator.save();

        return res.json({
            success: true,
            verified: true,
            email: coordinator.email,
            resetToken: rawToken,
            message: 'Gmail confirmed. Enter your new password below.'
        });
    } catch (error) {
        console.error('COORDINATOR FORGOT PASSWORD ERROR:', error);
        return res.status(500).json({
            success: false,
            message: 'Unable to process forgot password request.'
        });
    }
});

// COORDINATOR RESET PASSWORD (STEP 2: SAVE NEW PASSWORD & SEND SUCCESS EMAIL)
app.post('/api/coordinator/reset-password', async (req, res) => {
    try {
        const email = String(req.body.email || '').trim().toLowerCase();
        const resetToken = String(req.body.resetToken || '').trim();
        const newPassword = String(req.body.newPassword || '');

        if (!email || !resetToken || !newPassword) {
            return res.status(400).json({
                success: false,
                message: 'Email, reset verification, and new password are required.'
            });
        }

        if (newPassword.length < 8) {
            return res.status(400).json({
                success: false,
                message: 'Password must contain at least 8 characters.'
            });
        }

        const hashedToken = crypto.createHash('sha256').update(resetToken).digest('hex');

        const coordinator = await Coordinator.findOne({
            email: new RegExp(`^${email.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i'),
            resetPasswordToken: hashedToken,
            resetPasswordExpires: { $gt: new Date() }
        });

        if (!coordinator) {
            return res.status(400).json({
                success: false,
                message: 'Reset session is invalid or expired. Please confirm your Gmail again.'
            });
        }

        coordinator.password = await bcrypt.hash(newPassword, 12);
        coordinator.resetPasswordToken = undefined;
        coordinator.resetPasswordExpires = undefined;
        await coordinator.save();

        if (typeof sendCoordinatorPasswordChangedEmail === 'function') {
            try {
                await sendCoordinatorPasswordChangedEmail({
                    to: coordinator.email,
                    name: coordinator.name,
                    username: coordinator.username
                });
            } catch (mailErr) {
                console.warn('PASSWORD CHANGED EMAIL WARNING:', mailErr.message);
            }
        }

        return res.json({
            success: true,
            message: 'Password updated successfully. A confirmation email has been sent to your Gmail.'
        });
    } catch (error) {
        console.error('COORDINATOR RESET PASSWORD ERROR:', error);
        return res.status(500).json({
            success: false,
            message: 'Unable to reset password.'
        });
    }
});

// ======================================================
// SETTINGS - STUDENT, COORDINATOR & ADMIN PROFILE / PASSWORD
// ======================================================

app.get('/api/student/profile', verifyStudent, async (req, res) => {
    try {
        const s = await Student.findById(req.student._id).select('-password');
        if (!s) {
            return res.status(404).json({ success: false, message: 'Student not found.' });
        }

        res.json({
            success: true,
            profile: {
                id: s._id,
                studentId: s.studentId,
                username: s.username,
                name: s.name || [s.firstName, s.lastName].filter(Boolean).join(' '),
                email: s.email || '',
                contact: s.contact || '',
                birthdate: s.birthdate ? new Date(s.birthdate).toISOString().slice(0, 10) : '',
                address: s.address || '',
                course: s.course || '',
                section: s.section || '',
                yearlevel: s.yearLevel || s.yearlevel || '',
                photo: s.photo || '',
                fromList: true
            }
        });
    } catch (error) {
        console.error('GET STUDENT PROFILE ERROR:', error);
        res.status(500).json({ success: false, message: 'Unable to load profile.' });
    }
});

app.put('/api/student/profile', verifyStudent, async (req, res) => {
    try {
        const s = await Student.findById(req.student._id);
        if (!s) {
            return res.status(404).json({ success: false, message: 'Student not found.' });
        }

        if (req.body.name !== undefined) s.name = String(req.body.name).trim();
        if (req.body.email !== undefined) s.email = String(req.body.email).trim();
        if (req.body.contact !== undefined) s.contact = String(req.body.contact).trim();
        if (req.body.address !== undefined) s.address = String(req.body.address).trim();
        if (req.body.photo !== undefined) s.photo = String(req.body.photo);

        await s.save();

        res.json({
            success: true,
            message: 'Profile updated.',
            profile: {
                id: s._id,
                studentId: s.studentId,
                username: s.username,
                name: s.name || [s.firstName, s.lastName].filter(Boolean).join(' '),
                email: s.email || '',
                contact: s.contact || '',
                birthdate: s.birthdate ? new Date(s.birthdate).toISOString().slice(0, 10) : '',
                address: s.address || '',
                course: s.course || '',
                section: s.section || '',
                yearlevel: s.yearLevel || s.yearlevel || '',
                photo: s.photo || '',
                fromList: true
            }
        });
    } catch (error) {
        console.error('UPDATE STUDENT PROFILE ERROR:', error);
        res.status(500).json({ success: false, message: 'Unable to save profile.' });
    }
});

app.put('/api/student/password', verifyStudent, async (req, res) => {
    try {
        const { currentPassword, newPassword } = req.body;

        if (!currentPassword || !newPassword || String(newPassword).length < 4) {
            return res.status(400).json({
                success: false,
                message: 'New password must be at least 4 characters.'
            });
        }

        const s = await Student.findById(req.student._id);
        if (!s) {
            return res.status(404).json({ success: false, message: 'Student not found.' });
        }

        const ok = await bcrypt.compare(String(currentPassword), s.password);
        if (!ok) {
            return res.status(400).json({ success: false, message: 'Your current password is wrong.' });
        }

        s.password = await bcrypt.hash(String(newPassword), 12);
        await s.save();

        res.json({ success: true, message: 'Password updated.' });
    } catch (error) {
        console.error('STUDENT PASSWORD ERROR:', error);
        res.status(500).json({ success: false, message: 'Unable to update password.' });
    }
});

app.get('/api/coordinator/profile', verifyCoordinator, async (req, res) => {
    try {
        const c = await Coordinator.findById(req.coordinator._id).select('-password');
        if (!c) {
            return res.status(404).json({ success: false, message: 'Coordinator not found.' });
        }

        res.json({
            success: true,
            profile: {
                id: c._id,
                username: c.username,
                name: c.name || '',
                email: c.email || '',
                contact: c.contact || '',
                address: c.address || '',
                department: c.department || '',
                course: c.course || '',
                code: c.code || '',
                photo: c.photo || ''
            }
        });
    } catch (error) {
        console.error('GET COORDINATOR PROFILE ERROR:', error);
        res.status(500).json({ success: false, message: 'Unable to load profile.' });
    }
});

app.put('/api/coordinator/profile', verifyCoordinator, async (req, res) => {
    try {
        const c = await Coordinator.findById(req.coordinator._id);
        if (!c) {
            return res.status(404).json({ success: false, message: 'Coordinator not found.' });
        }

        if (req.body.name !== undefined) c.name = String(req.body.name).trim();
        if (req.body.email !== undefined) c.email = String(req.body.email).trim();
        if (req.body.contact !== undefined) c.contact = String(req.body.contact).trim();
        if (req.body.address !== undefined) c.address = String(req.body.address).trim();
        if (req.body.department !== undefined) c.department = String(req.body.department).trim();
        if (req.body.photo !== undefined) c.photo = String(req.body.photo);

        await c.save();

        res.json({
            success: true,
            message: 'Profile updated.',
            profile: {
                id: c._id,
                username: c.username,
                name: c.name || '',
                email: c.email || '',
                contact: c.contact || '',
                address: c.address || '',
                department: c.department || '',
                course: c.course || '',
                code: c.code || '',
                photo: c.photo || ''
            }
        });
    } catch (error) {
        console.error('UPDATE COORDINATOR PROFILE ERROR:', error);
        res.status(500).json({ success: false, message: 'Unable to save profile.' });
    }
});

app.put('/api/coordinator/password', verifyCoordinator, async (req, res) => {
    try {
        const { currentPassword, newPassword } = req.body;

        if (!currentPassword || !newPassword || String(newPassword).length < 8) {
            return res.status(400).json({
                success: false,
                message: 'New password must be at least 8 characters.'
            });
        }

        const c = await Coordinator.findById(req.coordinator._id);
        if (!c) {
            return res.status(404).json({ success: false, message: 'Coordinator not found.' });
        }

        const ok = await bcrypt.compare(String(currentPassword), c.password);
        if (!ok) {
            return res.status(400).json({ success: false, message: 'Your current password is wrong.' });
        }

        c.password = await bcrypt.hash(String(newPassword), 12);
        await c.save();

        res.json({ success: true, message: 'Password updated.' });
    } catch (error) {
        console.error('COORDINATOR PASSWORD ERROR:', error);
        res.status(500).json({ success: false, message: 'Unable to update password.' });
    }
});

app.get('/api/admin/profile', verifyAdmin, async (req, res) => {
    try {
        const a = await Admin.findById(req.admin.id).select('-password');
        if (!a) {
            return res.status(404).json({ success: false, message: 'Admin not found.' });
        }

        res.json({
            success: true,
            profile: {
                id: a._id,
                username: a.username,
                name: a.name || a.username || '',
                email: a.email || '',
                contact: a.contact || '',
                address: a.address || '',
                photo: a.photo || ''
            }
        });
    } catch (error) {
        console.error('GET ADMIN PROFILE ERROR:', error);
        res.status(500).json({ success: false, message: 'Unable to load profile.' });
    }
});

app.put('/api/admin/profile', verifyAdmin, async (req, res) => {
    try {
        const a = await Admin.findById(req.admin.id);
        if (!a) {
            return res.status(404).json({ success: false, message: 'Admin not found.' });
        }

        if (req.body.name !== undefined) a.name = String(req.body.name).trim();
        if (req.body.email !== undefined) a.email = String(req.body.email).trim();
        if (req.body.contact !== undefined) a.contact = String(req.body.contact).trim();
        if (req.body.address !== undefined) a.address = String(req.body.address).trim();
        if (req.body.photo !== undefined) a.photo = String(req.body.photo);

        await a.save();

        res.json({
            success: true,
            message: 'Profile updated.',
            profile: {
                id: a._id,
                username: a.username,
                name: a.name || a.username || '',
                email: a.email || '',
                contact: a.contact || '',
                address: a.address || '',
                photo: a.photo || ''
            }
        });
    } catch (error) {
        console.error('UPDATE ADMIN PROFILE ERROR:', error);
        res.status(500).json({ success: false, message: 'Unable to save profile.' });
    }
});

app.put('/api/admin/password', verifyAdmin, async (req, res) => {
    try {
        const { currentPassword, newPassword } = req.body;

        if (!currentPassword || !newPassword || String(newPassword).length < 4) {
            return res.status(400).json({
                success: false,
                message: 'New password must be at least 4 characters.'
            });
        }

        const a = await Admin.findById(req.admin.id);
        if (!a) {
            return res.status(404).json({ success: false, message: 'Admin not found.' });
        }

        const ok = await bcrypt.compare(String(currentPassword), a.password);
        if (!ok) {
            return res.status(400).json({ success: false, message: 'Your current password is wrong.' });
        }

        a.password = await bcrypt.hash(String(newPassword), 12);
        await a.save();

        res.json({ success: true, message: 'Password updated.' });
    } catch (error) {
        console.error('ADMIN PASSWORD ERROR:', error);
        res.status(500).json({ success: false, message: 'Unable to update password.' });
    }
});

// GET ALL COORDINATORS
app.get(
    ['/api/coordinators', '/api/admin/coordinators'],
    verifyAdmin,
    async (req, res) => {
        try {
            const coordinators = await Coordinator.find()
                .select('-password')
                .sort({ createdAt: -1 });

            res.json({
                success: true,
                coordinators
            });

        } catch (error) {
            console.error('GET COORDINATORS ERROR:', error);

            res.status(500).json({
                success: false,
                message: 'Unable to load coordinators.'
            });
        }
    }
);

// ADD COORDINATOR THROUGH ADMIN
app.post(
    ['/api/coordinators', '/api/admin/coordinators'],
    verifyAdmin,
    async (req, res) => {
        try {
            const {
                name,
                email,
                contact,
                username,
                password,
                course
            } = req.body;

            if (!name || !username || !password || !course) {
                return res.status(400).json({
                    success: false,
                    message: 'Name, username, password, and course are required.'
                });
            }

            if (password.length < 8) {
                return res.status(400).json({
                    success: false,
                    message: 'Password must contain at least 8 characters.'
                });
            }

            const normalizedCourse = normalizeCourse(course);

            const courseRecord = await CourseCode.findOne({
                course: normalizedCourse
            });

            if (!courseRecord) {
                return res.status(404).json({
                    success: false,
                    message: 'Course code record not found.'
                });
            }

            if (await isCourseAssigned(normalizedCourse)) {
                return res.status(409).json({
                    success: false,
                    message: 'This course already has a coordinator.'
                });
            }

            const hashedPassword = await bcrypt.hash(password, 12);

            const coordinator = await Coordinator.create({
                name: name.trim(),
                email: (email || '').trim(),
                contact: (contact || '').trim(),
                username: username.trim(),
                password: hashedPassword,
                course: normalizedCourse,
                code: courseRecord.code
            });

            await syncCourseCoordinator(normalizedCourse, coordinator._id);

            res.status(201).json({
                success: true,
                message: 'Coordinator added successfully.',
                coordinator: {
                    id: coordinator._id,
                    name: coordinator.name,
                    email: coordinator.email,
                    contact: coordinator.contact,
                    username: coordinator.username,
                    course: coordinator.course,
                    code: coordinator.code
                }
            });

        } catch (error) {
            duplicateError(res, error);
        }
    }
);

// UPDATE COORDINATOR
app.put(
    ['/api/coordinators/:id', '/api/admin/coordinators/:id'],
    verifyAdmin,
    async (req, res) => {
        try {
            const { id } = req.params;
            const {
                name,
                email,
                contact,
                username,
                password,
                course
            } = req.body;

            const coordinator = await Coordinator.findById(id);

            if (!coordinator) {
                return res.status(404).json({
                    success: false,
                    message: 'Coordinator not found.'
                });
            }

            if (course) {
                const normalizedCourse = normalizeCourse(course);

                const courseRecord = await CourseCode.findOne({
                    course: normalizedCourse
                });

                if (!courseRecord) {
                    return res.status(404).json({
                        success: false,
                        message: 'Selected course does not exist.'
                    });
                }

                if (await isCourseAssigned(normalizedCourse, id)) {
                    return res.status(409).json({
                        success: false,
                        message: 'Another coordinator is already assigned to this course.'
                    });
                }

                coordinator.course = normalizedCourse;
                coordinator.code = courseRecord.code;
            }

            if (name !== undefined) coordinator.name = name.trim();
            if (email !== undefined) coordinator.email = email.trim();
            if (contact !== undefined) coordinator.contact = contact.trim();
            if (username !== undefined) coordinator.username = username.trim();

            if (password) {
                if (password.length < 8) {
                    return res.status(400).json({
                        success: false,
                        message: 'Password must contain at least 8 characters.'
                    });
                }

                coordinator.password = await bcrypt.hash(password, 12);
            }

            await coordinator.save();
            await syncCourseCoordinator(coordinator.course, coordinator._id);

            res.json({
                success: true,
                message: 'Coordinator updated successfully.',
                coordinator: {
                    id: coordinator._id,
                    name: coordinator.name,
                    email: coordinator.email,
                    contact: coordinator.contact,
                    username: coordinator.username,
                    course: coordinator.course,
                    code: coordinator.code
                }
            });

        } catch (error) {
            duplicateError(res, error);
        }
    }
);

// DELETE COORDINATOR
app.delete(
    ['/api/coordinators/:id', '/api/admin/coordinators/:id'],
    verifyAdmin,
    async (req, res) => {
        try {
            const coordinator = await Coordinator.findByIdAndDelete(
                req.params.id
            );

            if (!coordinator) {
                return res.status(404).json({
                    success: false,
                    message: 'Coordinator not found.'
                });
            }

            if (coordinator.course) {
                await CompanyRequest.deleteMany({
                    course: coursePattern(coordinator.course)
                });
            }

            res.json({
                success: true,
                message: 'Coordinator deleted successfully.'
            });

        } catch (error) {
            console.error('DELETE COORDINATOR ERROR:', error);

            res.status(500).json({
                success: false,
                message: 'Unable to delete coordinator.'
            });
        }
    }
);

// GET COURSE CODES
app.get(
    ['/api/course-codes', '/api/admin/course-codes', '/api/coursecodes'],
    verifyAdmin,
    async (req, res) => {

        try {
            const courseCodes = await CourseCode.find()
                .sort({ course: 1 });

            res.json({
                success: true,
                courseCodes
            });

        } catch (error) {
            console.error('GET COURSE CODES ERROR:', error);

            res.status(500).json({
                success: false,
                message: 'Unable to load course codes.'
            });
        }
    }
);

// ADD COURSE CODE
app.post(
    ['/api/course-codes', '/api/admin/course-codes', '/api/coursecodes'],
    verifyAdmin,
    async (req, res) => {
        try {
            const { course, code } = req.body;

            if (!course || !code) {
                return res.status(400).json({
                    success: false,
                    message: 'Course name and course code are required.'
                });
            }

            const courseCode = await CourseCode.create({
                course: normalizeCourse(course),
                code: String(code).trim().toUpperCase()
            });

            res.status(201).json({
                success: true,
                message: 'Course code added successfully.',
                courseCode
            });

        } catch (error) {
            duplicateError(res, error);
        }
    }
);

// UPDATE COURSE CODE
app.put(
    [
        '/api/course-codes/:id',
        '/api/admin/course-codes/:id',
        '/api/coursecodes/:id'
    ],
    verifyAdmin,
    async (req, res) => {
        try {
            const { id } = req.params;

            if (!mongoose.Types.ObjectId.isValid(id)) {
                return res.status(400).json({
                    success: false,
                    message: 'Invalid course code ID.'
                });
            }

            const course = normalizeCourse(req.body.course || req.body.courseName);
            const code = String(req.body.code || req.body.courseCode || '').trim().toUpperCase();

            if (!course || !code) {
                return res.status(400).json({
                    success: false,
                    message: 'Course name and course code are required.'
                });
            }

            const courseCode = await CourseCode.findById(id);

            if (!courseCode) {
                return res.status(404).json({
                    success: false,
                    message: 'Course code not found.'
                });
            }

            const duplicateCourse = await CourseCode.findOne({
                _id: { $ne: id },
                course
            });

            if (duplicateCourse) {
                return res.status(409).json({
                    success: false,
                    message: 'Course name already exists.'
                });
            }

            const duplicateCode = await CourseCode.findOne({
                _id: { $ne: id },
                code
            });

            if (duplicateCode) {
                return res.status(409).json({
                    success: false,
                    message: 'Course code already exists.'
                });
            }

            const oldCourseRaw = String(courseCode.course || '').trim();
            courseCode.course = course;
            courseCode.code = code;
            await courseCode.save();

            const courseMatch = {
                $or: [
                    { course: coursePattern(oldCourseRaw) },
                    { course: coursePattern(course) }
                ]
            };

            await Coordinator.updateMany(
                courseMatch,
                { $set: { course, code } }
            );

            await Company.updateMany(
                courseMatch,
                { $set: { course } }
            );

            res.json({
                success: true,
                message: 'Course code updated successfully.',
                courseCode
            });

        } catch (error) {
            duplicateError(res, error);
        }
    }
);

// DELETE COURSE CODE
app.delete(
    [
        '/api/course-codes/:id',
        '/api/admin/course-codes/:id',
        '/api/coursecodes/:id'
    ],
    verifyAdmin,
    async (req, res) => {
        try {
            const courseCode = await CourseCode.findById(req.params.id);

            if (!courseCode) {
                return res.status(404).json({
                    success: false,
                    message: 'Course code not found.'
                });
            }

            const assigned = await Coordinator.exists({
                course: normalizeCourse(courseCode.course)
            });

            if (assigned) {
                return res.status(409).json({
                    success: false,
                    message: 'Cannot delete this course because a coordinator is assigned to it.'
                });
            }

            await CourseCode.findByIdAndDelete(req.params.id);

            res.json({
                success: true,
                message: 'Course code deleted successfully.'
            });

        } catch (error) {
            console.error('DELETE COURSE CODE ERROR:', error);

            res.status(500).json({
                success: false,
                message: 'Unable to delete course code.'
            });
        }
    }
);

// UPLOAD COURSE CODES FROM EXCEL
app.post(
    [
        '/api/course-codes/upload',
        '/api/admin/course-codes/upload',
        '/api/coursecodes/upload'
    ],
    verifyAdmin,
    upload.single('file'),
    async (req, res) => {
        try {
            if (!req.file) {
                return res.status(400).json({
                    success: false,
                    message: 'Please select an Excel file.'
                });
            }

            const workbook = XLSX.read(req.file.buffer, {
                type: 'buffer'
            });

            const sheetName = workbook.SheetNames[0];

            if (!sheetName) {
                return res.status(400).json({
                    success: false,
                    message: 'The Excel file has no worksheet.'
                });
            }

            const worksheet = workbook.Sheets[sheetName];

            const rows = XLSX.utils.sheet_to_json(worksheet, {
                defval: ''
            });

            if (!rows.length) {
                return res.status(400).json({
                    success: false,
                    message: 'The Excel file contains no records.'
                });
            }

            let added = 0;
            let updated = 0;
            let skipped = 0;

            for (const row of rows) {
                const normalizedRow = {};

                Object.keys(row).forEach(key => {
                    normalizedRow[key.trim().toLowerCase()] = row[key];
                });

                const course = normalizeCourse(
                    normalizedRow.course ||
                    normalizedRow.coursename ||
                    normalizedRow['course name']
                );

                const code = String(
                    normalizedRow.code ||
                    normalizedRow.coursecode ||
                    normalizedRow['course code'] ||
                    ''
                ).trim().toUpperCase();

                if (!course || !code) {
                    skipped++;
                    continue;
                }

                const existingCourse = await CourseCode.findOne({
                    course
                });

                const existingCode = await CourseCode.findOne({
                    code
                });

                if (existingCode && normalizeCourse(existingCode.course) !== course) {
                    skipped++;
                    continue;
                }

                if (existingCourse) {
                    existingCourse.code = code;
                    await existingCourse.save();

                    await Coordinator.updateMany(
                        { course },
                        { $set: { code } }
                    );

                    updated++;

                } else {
                    await CourseCode.create({
                        course,
                        code
                    });

                    added++;
                }
            }

            res.json({
                success: true,
                message: 'Excel file processed successfully.',
                added,
                updated,
                skipped
            });

        } catch (error) {
            console.error('EXCEL UPLOAD ERROR:', error);

            if (error.code === 11000) {
                return duplicateError(res, error);
            }

            res.status(500).json({
                success: false,
                message: 'Unable to process the Excel file.'
            });
        }
    }
);

// ==========================================
// ADMIN STUDENT MANAGEMENT
// ==========================================

app.get('/api/admin/students', verifyAdmin, async (req, res) => {
    try {
        const filter = {};

        if (req.query.course) {
            filter.course = normalizeCourse(req.query.course);
        }

        const students = await Student.find(filter)
            .select('-password')
            .sort({ course: 1, lastName: 1, firstName: 1 });

        res.json({
            success: true,
            students
        });

    } catch (error) {
        console.error('Admin get students error:', error);

        res.status(500).json({
            success: false,
            message: 'Failed to retrieve students.'
        });
    }
});

app.put('/api/admin/students/:id', verifyAdmin, async (req, res) => {
    try {
        const { id } = req.params;

        if (!mongoose.Types.ObjectId.isValid(id)) {
            return res.status(400).json({
                success: false,
                message: 'Invalid student ID.'
            });
        }

        const student = await Student.findById(id);

        if (!student) {
            return res.status(404).json({
                success: false,
                message: 'Student not found.'
            });
        }

        const {
            studentId,
            firstName,
            lastName,
            middleName,
            birthdate,
            section,
            yearLevel,
            email,
            contact
        } = req.body;

        if (studentId !== undefined) {
            const cleanStudentId = String(studentId).trim();

            if (!cleanStudentId) {
                return res.status(400).json({
                    success: false,
                    message: 'Student ID is required.'
                });
            }

            student.studentId = cleanStudentId;
            student.username = cleanStudentId;
        }

        if (firstName !== undefined) {
            student.firstName = String(firstName).trim();
        }

        if (lastName !== undefined) {
            student.lastName = String(lastName).trim();
        }

        if (middleName !== undefined) {
            student.middleName = String(middleName).trim();
        }

        if (section !== undefined) {
            student.section = String(section).trim();
        }

        if (yearLevel !== undefined) {
            student.yearLevel = String(yearLevel).trim();
        }

        if (email !== undefined) {
            student.email = String(email).trim();
        }

        if (contact !== undefined) {
            student.contact = String(contact).trim();
        }

        if (birthdate !== undefined) {
            if (!validISODate(birthdate)) {
                return res.status(400).json({
                    success: false,
                    message: 'Invalid birthdate. Use YYYY-MM-DD.'
                });
            }

            student.birthdate = new Date(birthdate + 'T00:00:00.000Z');
        }

        if (lastName !== undefined || birthdate !== undefined) {
            const newPassword = createStudentPassword(
                student.lastName,
                student.birthdate
            );

            student.password = await bcrypt.hash(newPassword, 12);
        }

        await student.save();

        const updatedStudent = await Student.findById(student._id)
            .select('-password');

        res.json({
            success: true,
            message: 'Student updated successfully.',
            student: updatedStudent
        });

    } catch (error) {
        console.error('Admin update student error:', error);

        if (error.code === 11000) {
            return res.status(409).json({
                success: false,
                message: 'Student ID already exists.'
            });
        }

        res.status(500).json({
            success: false,
            message: 'Failed to update student.'
        });
    }
});

app.delete('/api/admin/students/:id', verifyAdmin, async (req, res) => {
    try {
        const { id } = req.params;

        if (!mongoose.Types.ObjectId.isValid(id)) {
            return res.status(400).json({
                success: false,
                message: 'Invalid student ID.'
            });
        }

        const student = await Student.findById(id);

        if (!student) {
            return res.status(404).json({
                success: false,
                message: 'Student not found.'
            });
        }

        await Student.findByIdAndDelete(id);

        res.json({
            success: true,
            message: 'Student deleted successfully.'
        });

    } catch (error) {
        console.error('Admin delete student error:', error);

        res.status(500).json({
            success: false,
            message: 'Failed to delete student.'
        });
    }
});

// ======================================================
// STUDENT MANAGEMENT - COORDINATOR
// ======================================================

app.get(
    '/api/coordinator/students',
    verifyCoordinator,
    async (req, res) => {
        try {
            const rawCourse = String(req.coordinator.course || '').trim();
            const filter = rawCourse
                ? {
                    $and: [
                        { course: coursePattern(rawCourse) },
                        {
                            $or: [
                                { coordinator: req.coordinator._id },
                                { coordinator: { $exists: false } },
                                { coordinator: null }
                            ]
                        }
                    ]
                }
                : { coordinator: req.coordinator._id };

            const students = await Student.find(filter)
                .select('-password')
                .sort({ lastName: 1, firstName: 1 });

            res.json({ success: true, students });

        } catch (error) {
            console.error('GET STUDENTS ERROR:', error);
            res.status(500).json({
                success: false,
                message: 'Unable to load student records.'
            });
        }
    }
);

app.post(
    '/api/coordinator/students/bulk',
    verifyCoordinator,
    async (req, res) => {
        try {
            const { students, replace } = req.body;

            if (!Array.isArray(students) || students.length === 0) {
                return res.status(400).json({
                    success: false,
                    message: 'No valid student records were provided.'
                });
            }

            const course = normalizeCourse(req.coordinator.course);
            const seen = new Set();
            const prepared = [];

            for (const item of students) {
                const studentId = String(item.studentId || '').trim();
                const firstName = String(item.firstName || '').trim();
                const lastName = String(item.lastName || '').trim();
                const birthdate = String(item.birthdate || '').trim();

                if (!studentId || !firstName || !lastName || !validISODate(birthdate)) {
                    return res.status(400).json({
                        success: false,
                        message: 'Each student needs a valid Student ID, first name, last name, and birthdate.'
                    });
                }

                const key = studentId.toUpperCase();
                if (seen.has(key)) {
                    return res.status(409).json({
                        success: false,
                        message: `Duplicate Student ID in upload: ${studentId}`
                    });
                }
                seen.add(key);

                if (item.course && normalizeCourse(item.course) !== course) {
                    return res.status(400).json({
                        success: false,
                        message: `Student ${studentId} does not belong to your assigned course.`
                    });
                }

                prepared.push({
                    studentId,
                    username: studentId,
                    firstName,
                    lastName,
                    middleName: String(item.middleName || '').trim(),
                    birthdate: new Date(`${birthdate}T00:00:00.000Z`),
                    course,
                    section: String(item.section || '').trim(),
                    yearLevel: String(item.yearLevel || '').trim(),
                    email: String(item.email || '').trim(),
                    contact: String(item.contact || '').trim()
                });
            }

            for (const item of prepared) {
                const existing = await Student.findOne({
                    $or: [
                        { studentId: item.studentId },
                        { username: item.username }
                    ]
                });

                if (
                    existing &&
                    (
                        normalizeCourse(existing.course) !== course ||
                        String(existing.coordinator) !== String(req.coordinator._id)
                    )
                ) {
                    return res.status(409).json({
                        success: false,
                        message: `Student ID ${item.studentId} is already assigned to another course or coordinator.`
                    });
                }
            }

            let added = 0;
            let updated = 0;

            for (const item of prepared) {
                const existing = await Student.findOne({
                    studentId: item.studentId,
                    coordinator: req.coordinator._id,
                    course
                });

                const plainPassword = createStudentPassword(
                    item.lastName,
                    item.birthdate
                );
                const hashedPassword = await bcrypt.hash(plainPassword, 12);

                if (existing) {
                    Object.assign(existing, item, { password: hashedPassword });
                    await existing.save();
                    updated++;
                } else {
                    await Student.create({
                        ...item,
                        password: hashedPassword,
                        coordinator: req.coordinator._id
                    });
                    added++;
                }
            }

            let removed = 0;
            if (replace === true) {
                const uploadedIds = prepared.map(item => item.studentId);
                const result = await Student.deleteMany({
                    coordinator: req.coordinator._id,
                    course,
                    studentId: { $nin: uploadedIds }
                });
                removed = result.deletedCount || 0;
            }

            res.json({
                success: true,
                message: 'Student records saved successfully.',
                added,
                updated,
                removed
            });

        } catch (error) {
            console.error('STUDENT BULK UPLOAD ERROR:', error);

            if (error.code === 11000) {
                return duplicateError(res, error);
            }

            res.status(500).json({
                success: false,
                message: 'Unable to save student records.'
            });
        }
    }
);

app.delete(
    '/api/coordinator/students/:id',
    verifyCoordinator,
    async (req, res) => {
        try {
            const student = await Student.findOneAndDelete({
                _id: req.params.id,
                coordinator: req.coordinator._id,
                course: normalizeCourse(req.coordinator.course)
            });

            if (!student) {
                return res.status(404).json({
                    success: false,
                    message: 'Student not found in your assigned course.'
                });
            }

            res.json({
                success: true,
                message: 'Student deleted successfully.'
            });

        } catch (error) {
            console.error('DELETE STUDENT ERROR:', error);
            res.status(500).json({
                success: false,
                message: 'Unable to delete student.'
            });
        }
    }
);

app.delete(
    '/api/coordinator/students',
    verifyCoordinator,
    async (req, res) => {
        try {
            const result = await Student.deleteMany({
                coordinator: req.coordinator._id,
                course: normalizeCourse(req.coordinator.course)
            });

            res.json({
                success: true,
                message: 'Your course student records have been deleted.',
                deleted: result.deletedCount || 0
            });

        } catch (error) {
            console.error('DELETE ALL STUDENTS ERROR:', error);
            res.status(500).json({
                success: false,
                message: 'Unable to delete student records.'
            });
        }
    }
);

app.post(
    '/api/coordinator/students',
    verifyCoordinator,
    async (req, res) => {
        try {
            const {
                studentId,
                firstName,
                lastName,
                middleName,
                birthdate,
                section,
                yearLevel,
                email,
                contact
            } = req.body;

            const id = String(studentId || '').trim();
            const first = String(firstName || '').trim();
            const last = String(lastName || '').trim();
            const date = String(birthdate || '').trim();

            if (!id || !first || !last || !date) {
                return res.status(400).json({
                    success: false,
                    message: 'Student ID, first name, last name, and birthdate are required.'
                });
            }

            if (!validISODate(date)) {
                return res.status(400).json({
                    success: false,
                    message: 'Please enter a valid birthdate.'
                });
            }

            const existing = await Student.findOne({
                $or: [
                    { studentId: id },
                    { username: id }
                ]
            });

            if (existing) {
                return res.status(409).json({
                    success: false,
                    message: 'This Student ID is already registered.'
                });
            }

            const course = normalizeCourse(req.coordinator.course);
            const parsedBirthdate = new Date(`${date}T00:00:00.000Z`);

            const plainPassword = createStudentPassword(
                last,
                parsedBirthdate
            );

            const hashedPassword = await bcrypt.hash(
                plainPassword,
                12
            );

            const student = await Student.create({
                studentId: id,
                username: id,
                firstName: first,
                lastName: last,
                middleName: String(middleName || '').trim(),
                birthdate: parsedBirthdate,
                course,
                section: String(section || '').trim(),
                yearLevel: String(yearLevel || '').trim(),
                email: String(email || '').trim(),
                contact: String(contact || '').trim(),
                password: hashedPassword,
                coordinator: req.coordinator._id
            });

            res.status(201).json({
                success: true,
                message: 'Student added successfully.',
                student: {
                    _id: student._id,
                    studentId: student.studentId,
                    username: student.username,
                    firstName: student.firstName,
                    lastName: student.lastName,
                    middleName: student.middleName,
                    birthdate: student.birthdate,
                    course: student.course,
                    section: student.section,
                    yearLevel: student.yearLevel,
                    email: student.email,
                    contact: student.contact
                }
            });

        } catch (error) {
            console.error('MANUAL STUDENT ADD ERROR:', error);

            if (error.code === 11000) {
                return duplicateError(res, error);
            }

            res.status(500).json({
                success: false,
                message: 'Unable to add student.'
            });
        }
    }
);

// ======================================================
// COMPANY MANAGEMENT - STUDENT, COORDINATOR & ADMIN
// ======================================================

app.get('/api/student/companies', verifyStudent, async (req, res) => {
    try {
        const rawCourse = String(req.student.course || '').trim();
        let filter = {};

        if (rawCourse) {
            const normalizedStudentCourse = normalizeCourse(rawCourse);
            const matchers = [
                { course: coursePattern(rawCourse) },
                { course: coursePattern(normalizedStudentCourse) }
            ];

            const courseDocs = await CourseCode.find({
                $or: [
                    { course: coursePattern(rawCourse) },
                    { code: coursePattern(rawCourse) },
                    { course: coursePattern(normalizedStudentCourse) },
                    { code: coursePattern(normalizedStudentCourse) }
                ]
            }).select('course code');

            for (const doc of courseDocs) {
                if (doc.course) {
                    matchers.push({ course: coursePattern(doc.course) });
                    matchers.push({ course: coursePattern(normalizeCourse(doc.course)) });
                }
                if (doc.code) {
                    matchers.push({ course: coursePattern(doc.code) });
                    matchers.push({ course: coursePattern(normalizeCourse(doc.code)) });
                }
            }

            filter = { $or: matchers };
        }

        const companies = await Company.find(filter)
            .populate('coordinator', 'name username course code')
            .sort({ createdAt: -1 });

        res.json({ success: true, companies });
    } catch (error) {
        console.error('GET STUDENT COMPANIES ERROR:', error);
        res.status(500).json({ success: false, message: 'Unable to load companies.' });
    }
});

app.post('/api/student/companies/:id/select', verifyStudent, async (req, res) => {
    try {
        const company = await Company.findById(req.params.id);
        if (!company) {
            return res.status(404).json({ success: false, message: 'Company not found.' });
        }

        const studentCourse = normalizeCourse(req.student.course);
        if (studentCourse && normalizeCourse(company.course) !== studentCourse) {
            return res.status(403).json({ success: false, message: 'This company is not for your course.' });
        }

        if (company.closed) {
            return res.status(400).json({ success: false, message: 'Selection is closed for this company.' });
        }

        await Company.updateMany(
            {},
            { $pull: { selections: { username: req.student.username } } }
        );

        const refreshed = await Company.findById(req.params.id);
        const currentSels = Array.isArray(refreshed.selections) ? refreshed.selections : [];

        if (currentSels.length >= refreshed.slots) {
            return res.status(400).json({ success: false, message: 'No slots available for this company.' });
        }

        const entry = {
            studentId: req.student.studentId || req.student.username,
            username: req.student.username,
            name: req.student.name || [req.student.firstName, req.student.lastName].filter(Boolean).join(' '),
            course: req.student.course || '',
            section: req.student.section || '',
            contact: req.student.contact || '',
            selectedAt: Date.now()
        };

        refreshed.selections = [...currentSels, entry];
        await refreshed.save();

        res.json({ success: true, company: refreshed });
    } catch (error) {
        console.error('SELECT COMPANY ERROR:', error);
        res.status(500).json({ success: false, message: 'Unable to select company.' });
    }
});

app.delete('/api/student/companies/:id/select', verifyStudent, async (req, res) => {
    try {
        const company = await Company.findById(req.params.id);
        if (!company) {
            return res.status(404).json({ success: false, message: 'Company not found.' });
        }

        company.selections = (company.selections || []).filter(
            s => s.username !== req.student.username
        );
        await company.save();

        res.json({ success: true, company });
    } catch (error) {
        console.error('CANCEL SELECTION ERROR:', error);
        res.status(500).json({ success: false, message: 'Unable to cancel selection.' });
    }
});

app.get('/api/coordinator/companies', verifyCoordinator, async (req, res) => {
    try {
        const rawCourse = String(req.coordinator.course || '').trim();
        const rawCode = String(req.coordinator.code || '').trim();
        const courseMatchers = [];

        if (rawCourse) courseMatchers.push({ course: coursePattern(rawCourse) });
        if (rawCode) courseMatchers.push({ course: coursePattern(rawCode) });

        const filter = courseMatchers.length
            ? {
                $or: [
                    { coordinator: req.coordinator._id },
                    ...courseMatchers
                ]
            }
            : { coordinator: req.coordinator._id };

        const companies = await Company.find(filter)
            .populate('coordinator', 'name username course code')
            .sort({ createdAt: -1 });

        res.json({ success: true, companies });
    } catch (error) {
        console.error('GET COORDINATOR COMPANIES ERROR:', error);
        res.status(500).json({ success: false, message: 'Unable to load companies.' });
    }
});

app.post('/api/coordinator/companies', verifyCoordinator, async (req, res) => {
    try {
        const name = String(req.body.name || '').trim();
        const details = String(req.body.details || '').trim();
        const slots = parseInt(req.body.slots, 10);
        const course = normalizeCourse(req.coordinator.course);

        if (!name || !details || Number.isNaN(slots) || slots < 1) {
            return res.status(400).json({
                success: false,
                message: 'Company name, details, and valid slots (at least 1) are required.'
            });
        }

        const company = await Company.create({
            name,
            details,
            slots,
            course,
            coordinator: req.coordinator._id,
            closed: Boolean(req.body.closed),
            closesAt: String(req.body.closesAt || '').trim()
        });

        res.status(201).json({ success: true, company });
    } catch (error) {
        console.error('CREATE COORDINATOR COMPANY ERROR:', error);
        res.status(500).json({ success: false, message: 'Unable to add company.' });
    }
});

app.put('/api/coordinator/companies/:id', verifyCoordinator, async (req, res) => {
    try {
        const course = normalizeCourse(req.coordinator.course);
        const company = await Company.findOne({ _id: req.params.id, course });

        if (!company) {
            return res.status(404).json({ success: false, message: 'Company not found.' });
        }

        const taken = (company.selections || []).length;

        if (req.body.slots !== undefined) {
            const slots = parseInt(req.body.slots, 10);
            if (Number.isNaN(slots) || slots < 1) {
                return res.status(400).json({ success: false, message: 'Slots must be at least 1.' });
            }
            if (slots < taken) {
                return res.status(400).json({
                    success: false,
                    message: `${taken} student(s) already selected this company, so slots cannot be lower than ${taken}.`
                });
            }
            company.slots = slots;
        }

        if (req.body.name !== undefined) company.name = String(req.body.name).trim();
        if (req.body.details !== undefined) company.details = String(req.body.details).trim();
        if (req.body.closed !== undefined) company.closed = Boolean(req.body.closed);
        if (req.body.closesAt !== undefined) company.closesAt = String(req.body.closesAt || '').trim();

        await company.save();
        res.json({ success: true, company });
    } catch (error) {
        console.error('UPDATE COORDINATOR COMPANY ERROR:', error);
        res.status(500).json({ success: false, message: 'Unable to update company.' });
    }
});

app.delete('/api/coordinator/companies/:id', verifyCoordinator, async (req, res) => {
    try {
        const course = normalizeCourse(req.coordinator.course);
        const company = await Company.findOneAndDelete({ _id: req.params.id, course });

        if (!company) {
            return res.status(404).json({ success: false, message: 'Company not found.' });
        }

        res.json({ success: true, message: 'Company deleted successfully.' });
    } catch (error) {
        console.error('DELETE COORDINATOR COMPANY ERROR:', error);
        res.status(500).json({ success: false, message: 'Unable to delete company.' });
    }
});

app.get('/api/admin/companies', verifyAdmin, async (req, res) => {
    try {
        const filter = {};

        if (req.query.course) {
            filter.course = coursePattern(req.query.course);
        }

        const companies = await Company.find(filter)
            .populate('coordinator', 'name username course code')
            .sort({ createdAt: -1 });

        res.json({ success: true, companies });
    } catch (error) {
        console.error('GET ADMIN COMPANIES ERROR:', error);
        res.status(500).json({ success: false, message: 'Unable to load companies.' });
    }
});

app.post('/api/admin/companies', verifyAdmin, async (req, res) => {
    try {
        const name = String(req.body.name || '').trim();
        const details = String(req.body.details || '').trim();
        const slots = parseInt(req.body.slots, 10);
        const rawCourse = String(req.body.course || '').trim();

        if (!name || !details || Number.isNaN(slots) || slots < 1 || !rawCourse) {
            return res.status(400).json({
                success: false,
                message: 'Company name, details, slots (at least 1), and course are required.'
            });
        }

        const course = normalizeCourse(rawCourse);
        const coordinator = await Coordinator.findOne({ course: coursePattern(course) });

        const company = await Company.create({
            name,
            details,
            slots,
            course,
            coordinator: coordinator ? coordinator._id : undefined,
            closed: Boolean(req.body.closed),
            closesAt: String(req.body.closesAt || '').trim()
        });

        res.status(201).json({ success: true, company });
    } catch (error) {
        console.error('CREATE ADMIN COMPANY ERROR:', error);
        res.status(500).json({ success: false, message: 'Unable to add company.' });
    }
});

app.put('/api/admin/companies/:id', verifyAdmin, async (req, res) => {
    try {
        if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
            return res.status(400).json({ success: false, message: 'Invalid company ID.' });
        }

        const company = await Company.findById(req.params.id);
        if (!company) {
            return res.status(404).json({ success: false, message: 'Company not found.' });
        }

        const taken = (company.selections || []).length;

        if (req.body.slots !== undefined) {
            const slots = parseInt(req.body.slots, 10);
            if (Number.isNaN(slots) || slots < 1) {
                return res.status(400).json({ success: false, message: 'Slots must be at least 1.' });
            }
            if (slots < taken) {
                return res.status(400).json({
                    success: false,
                    message: `${taken} student(s) already selected this company, so slots cannot be lower than ${taken}.`
                });
            }
            company.slots = slots;
        }

        if (req.body.name !== undefined) company.name = String(req.body.name).trim();
        if (req.body.details !== undefined) company.details = String(req.body.details).trim();
        if (req.body.course !== undefined && String(req.body.course).trim()) {
            company.course = normalizeCourse(req.body.course);
        }
        if (req.body.closed !== undefined) company.closed = Boolean(req.body.closed);
        if (req.body.closesAt !== undefined) company.closesAt = String(req.body.closesAt || '').trim();

        await company.save();
        res.json({ success: true, company });
    } catch (error) {
        console.error('UPDATE ADMIN COMPANY ERROR:', error);
        res.status(500).json({ success: false, message: 'Unable to update company.' });
    }
});

app.delete('/api/admin/companies/:id', verifyAdmin, async (req, res) => {
    try {
        if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
            return res.status(400).json({ success: false, message: 'Invalid company ID.' });
        }

        const deleted = await Company.findByIdAndDelete(req.params.id);
        if (!deleted) {
            return res.status(404).json({ success: false, message: 'Company not found.' });
        }

        res.json({ success: true, message: 'Company deleted successfully.' });
    } catch (error) {
        console.error('DELETE ADMIN COMPANY ERROR:', error);
        res.status(500).json({ success: false, message: 'Unable to delete company.' });
    }
});

// ======================================================
// COMPANY REQUESTS - COORDINATOR & ADMIN
// ======================================================

app.get('/api/coordinator/requests', verifyCoordinator, async (req, res) => {
    try {
        const rawCourse = String(req.coordinator.course || '').trim();
        const rawCode = String(req.coordinator.code || '').trim();
        const matchers = [];

        if (rawCourse) matchers.push({ course: coursePattern(rawCourse) });
        if (rawCode) matchers.push({ course: coursePattern(rawCode) });

        const filter = matchers.length ? { $or: matchers } : {};
        const requests = await CompanyRequest.find(filter).sort({ createdAt: -1 });

        res.json({ success: true, requests });
    } catch (error) {
        console.error('GET COORDINATOR REQUESTS ERROR:', error);
        res.status(500).json({ success: false, message: 'Unable to load requests.' });
    }
});

app.put('/api/coordinator/requests/:id/decide', verifyCoordinator, async (req, res) => {
    try {
        if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
            return res.status(400).json({ success: false, message: 'Invalid request ID.' });
        }

        const status = String(req.body.status || '').trim().toLowerCase();
        const reason = String(req.body.reason || '').trim();

        if (!['approved', 'declined'].includes(status)) {
            return res.status(400).json({ success: false, message: 'Invalid status.' });
        }

        if (status === 'declined' && reason.length < 5) {
            return res.status(400).json({
                success: false,
                message: 'Please provide a reason of at least 5 characters.'
            });
        }

        const requestDoc = await CompanyRequest.findById(req.params.id);
        if (!requestDoc) {
            return res.status(404).json({ success: false, message: 'Request not found.' });
        }

        requestDoc.status = status;
        requestDoc.reason = status === 'declined' ? reason : '';
        requestDoc.decidedAt = new Date();
        requestDoc.decidedBy = req.coordinator._id;
        await requestDoc.save();

        if (typeof sendRequestDecisionEmail === 'function') {
            try {
                await sendRequestDecisionEmail(requestDoc);
            } catch (mailErr) {
                console.warn('REQUEST DECISION EMAIL WARNING:', mailErr.message);
            }
        }

        res.json({ success: true, request: requestDoc });
    } catch (error) {
        console.error('DECIDE REQUEST ERROR:', error);
        res.status(500).json({ success: false, message: 'Unable to update request.' });
    }
});

app.delete('/api/coordinator/requests/:id', verifyCoordinator, async (req, res) => {
    try {
        if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
            return res.status(400).json({ success: false, message: 'Invalid request ID.' });
        }

        const deleted = await CompanyRequest.findByIdAndDelete(req.params.id);
        if (!deleted) {
            return res.status(404).json({ success: false, message: 'Request not found.' });
        }

        res.json({ success: true, message: 'Request deleted.' });
    } catch (error) {
        console.error('DELETE COORDINATOR REQUEST ERROR:', error);
        res.status(500).json({ success: false, message: 'Unable to delete request.' });
    }
});

app.get('/api/admin/requests', verifyAdmin, async (req, res) => {
    try {
        const requests = await CompanyRequest.find({}).sort({ createdAt: -1 });
        res.json({ success: true, requests });
    } catch (error) {
        console.error('GET ADMIN REQUESTS ERROR:', error);
        res.status(500).json({ success: false, message: 'Unable to load requests.' });
    }
});

app.delete('/api/admin/requests/:id', verifyAdmin, async (req, res) => {
    try {
        if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
            return res.status(400).json({ success: false, message: 'Invalid request ID.' });
        }

        const deleted = await CompanyRequest.findByIdAndDelete(req.params.id);
        if (!deleted) {
            return res.status(404).json({ success: false, message: 'Request not found.' });
        }

        res.json({ success: true, message: 'Request deleted.' });
    } catch (error) {
        console.error('DELETE ADMIN REQUEST ERROR:', error);
        res.status(500).json({ success: false, message: 'Unable to delete request.' });
    }
});

if (require.main === module) {
    const PORT = process.env.PORT || 3000;
    app.listen(PORT, () => {
        console.log(`Server running on port ${PORT}`);
    });
}

module.exports = app;