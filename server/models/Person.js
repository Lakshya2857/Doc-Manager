const mongoose = require('mongoose');

const personSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    name: {
      type: String,
      required: [true, 'Person name is required'],
      trim: true,
      maxlength: 100,
    },
    role: {
      type: String,
      enum: ['doctor', 'staff'],
      default: 'doctor',
      index: true,
    },
    sections: {
      type: [String],
      default: ['Aadhar Card'],
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Person', personSchema);
