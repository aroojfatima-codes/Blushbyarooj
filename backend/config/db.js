const mongoose = require('mongoose');

const connectDB = async () => {
  if (!process.env.MONGODB_URI) {
    console.error('MONGODB_URI is missing. Copy backend/.env.example to backend/.env and set it.'.red.bold);
    process.exit(1);
  }

  try {
    const conn = await mongoose.connect(process.env.MONGODB_URI, {
      serverSelectionTimeoutMS: 8000,
    });
    console.log(`MongoDB Connected: ${conn.connection.host}`.cyan.underline);
  } catch (error) {
    console.error(`Could not connect to MongoDB: ${error.message}`.red.bold);
    console.error('Check that MongoDB is running, or that MONGODB_URI in backend/.env is correct.'.yellow);
    process.exit(1);
  }
};

module.exports = connectDB;
