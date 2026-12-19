const mongoose = require('mongoose');
const config = require('../config/env');

const connectMongo = async (customUri = null) => {
  const uri = customUri || config.mongodbUri;
  if (mongoose.connection.readyState === 1) return mongoose.connection;

  mongoose.set('strictQuery', true);
  await mongoose.connect(uri);
  return mongoose.connection;
};

const closeMongo = async () => {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.connection.close();
  }
};

module.exports = { connectMongo, closeMongo };
