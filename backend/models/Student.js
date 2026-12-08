const mongoose = require('mongoose');

const studentSchema = new mongoose.Schema({
    studentId: {
        type: String,
        required: true,
        unique: true,
        trim: true
    },
    username: {
        type: String,
        required: true,
        unique: true,
        trim: true
    },
    firstName: {
        type: String,
        required: true,
        trim: true
    },
    lastName: {
        type: String,
        required: true,
        trim: true
    },
    middleName: {
        type: String,
        default: ''
    },
    birthdate: {
        type: Date,
        required: true
    },
    course: {
        type: String,
        required: true,
        uppercase: true,
        trim: true
    },
    section: {
        type: String,
        default: ''
    },
    yearLevel: {
        type: String,
        default: ''
    },
    email: {
        type: String,
        default: ''
    },
    contact: {
        type: String,
        default: ''
    },
    photo: {
        type: String,
        default: ''
    },
    password: {
        type: String,
        required: true
    },
    coordinator: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Coordinator',
        required: true
    }
}, {
    timestamps: true
});

module.exports = mongoose.model('Student', studentSchema, 'students');