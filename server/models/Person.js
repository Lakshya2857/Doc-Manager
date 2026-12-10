const mongoose = require('mongoose');

const personSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Person name is required'],
      trim: true,
      maxlength: 100,
    },
    sections: {
      type: [String],
      default: ['Aadhar Card'],
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Person', personSchema);
