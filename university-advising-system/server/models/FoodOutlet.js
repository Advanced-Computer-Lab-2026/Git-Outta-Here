const mongoose = require('mongoose');

const menuItemSchema = new mongoose.Schema({
  outletId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'FoodOutlet',
    required: [true, 'Food place (outlet) ID is required'],
    index: true
  },
  name: {
    type: String,
    required: [true, 'Menu item name is required'],
    trim: true
  },
  description: {
    type: String,
    trim: true,
    default: ''
  },
  category: {
    type: String,
    enum: ['MEALS', 'SANDWICHES', 'SNACKS', 'DRINKS', 'DESSERTS'],
    default: 'MEALS'
  },
  price: {
    type: Number,
    required: [true, 'Item price in EGP is required'],
    min: [0, 'Price cannot be negative']
  },
  prepTimeMinutes: {
    type: Number,
    default: 10,
    min: [1, 'Preparation time must be at least 1 minute']
  },
  isAvailable: {
    type: Boolean,
    default: true
  }
}, { timestamps: true });

const foodOutletSchema = new mongoose.Schema({
  name: {
    type: String,
    required: [true, 'Outlet name is required'],
    unique: true,
    trim: true
  },
  location: {
    type: String,
    required: [true, 'Campus building or zone location is required'],
    trim: true
  },
  operatingHours: {
    type: String,
    default: '08:00 AM - 06:00 PM',
    trim: true
  },
  isOpen: {
    type: Boolean,
    default: true
  },
  supportsDelivery: {
    type: Boolean,
    default: true
  },
  chefUser: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: [true, 'Assigned Chef/Cafe user is required'],
    unique: true
  },
  menuItems: [menuItemSchema]
}, { timestamps: true });

// Automatically stamp outletId on embedded menuItems if not explicitly provided
foodOutletSchema.pre('validate', function (next) {
  if (Array.isArray(this.menuItems)) {
    for (const item of this.menuItems) {
      if (!item.outletId && this._id) {
        item.outletId = this._id;
      }
    }
  }
  next();
});

module.exports = mongoose.model('FoodOutlet', foodOutletSchema);