const mongoose = require('mongoose');

const selectionSchema = new mongoose.Schema({
    studentId: { type: String, required: true, trim: true },
    username: { type: String, required: true, trim: true },
    name: { type: String, required: true, trim: true },
    course: { type: String, required: true, uppercase: true, trim: true },
    section: { type: String, default: '' },
    contact: { type: String, default: '' }
}, { _id: false });

const companySchema = new mongoose.Schema({
    name: {
        type: String,
        required: true,
        trim: true
    },
    details: {
        type: String,
        required: true,
        trim: true
    },
    slots: {
        type: Number,
        required: true,
        min: 1,
        default: 2
    },
    course: {
        type: String,
        required: true,
        uppercase: true,
        trim: true
    },
    coordinator: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Coordinator',
        default: null
    },
    closed: {
        type: Boolean,
        default: false
    },
    closesAt: {
        type: String,
        default: ''
    },
    selections: {
        type: [selectionSchema],
        default: []
    }
}, { timestamps: true });

module.exports = mongoose.model('Company', companySchema, 'companies');