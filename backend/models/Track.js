const mongoose = require('mongoose');

const trackSchema = new mongoose.Schema(
  {
    track_name: {
      type: String,
      required: [true, 'Track name is required'],
      unique: true,
      trim: true,
      minlength: [2, 'Track name must be at least 2 characters long'],
    },
    description: {
      type: String,
      trim: true,
      default: '',
    },
  },
  {
    timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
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

module.exports = mongoose.model('Track', trackSchema);
