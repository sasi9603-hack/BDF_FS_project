const mongoose = require('mongoose');

const reviewAssignmentSchema = new mongoose.Schema(
  {
    paper_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Paper',
      required: [true, 'Paper reference is required'],
      index: true,
    },
    reviewer_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Reviewer reference is required'],
      index: true,
    },
    assigned_by: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Program Chair reference is required'],
    },
  },
  {
    timestamps: { createdAt: 'assigned_at', updatedAt: false },
    toJSON: {
      virtuals: true,
      transform: (_doc, ret) => {
        ret.id = String(ret._id);
        delete ret._id;
        delete ret.__v;
        return ret;
      },
    },
  }
);

reviewAssignmentSchema.index({ paper_id: 1, reviewer_id: 1 }, { unique: true });

module.exports = mongoose.model('ReviewAssignment', reviewAssignmentSchema);
