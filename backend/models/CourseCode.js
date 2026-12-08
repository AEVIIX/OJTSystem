
const mongoose = require('mongoose');

const courseCodeSchema = new mongoose.Schema({
    course: {
        type: String,
        required: true,
        unique: true,
        trim: true,
        uppercase: true
    },
    code: {
        type: String,
        required: true,
        unique: true,
        trim: true,
        uppercase: true
    }
}, { timestamps: true });

module.exports = mongoose.model('CourseCode', courseCodeSchema, 'coursecodes');
