const mongoose = require('mongoose');

const companyRequestSchema = new mongoose.Schema({
  studentId: {
    type: String,
    default: '',
    trim: true
  },
  username: {
    type: String,
    required: true,
    trim: true
  },
  studentName: {
    type: String,
    required: true,
    trim: true
  },
  studentEmail: {
    type: String,
    default: '',
    trim: true
  },
  course: {
    type: String,
    default: '',
    uppercase: true,
    trim: true
  },
  section: {
    type: String,
    default: '',
    trim: true
  },
  company: {
    type: String,
    required: true,
    trim: true
  },
  address: {
    type: String,
    required: true,
    trim: true
  },
  contactPerson: {
    type: String,
    required: true,
    trim: true
  },
  position: {
    type: String,
    default: '',
    trim: true
  },
  contactNumber: {
    type: String,
    required: true,
    trim: true
  },
  status: {
    type: String,
    enum: ['pending', 'approved', 'declined'],
    default: 'pending'
  },
  reason: {
    type: String,
    default: ''
  },
  decidedAt: {
    type: Number,
    default: null
  },
  decidedBy: {
    type: String,
    default: ''
  },
  createdAt: {
    type: Number,
    default: () => Date.now()
  }
}, { timestamps: true });

module.exports = mongoose.model('CompanyRequest', companyRequestSchema, 'companyrequests');