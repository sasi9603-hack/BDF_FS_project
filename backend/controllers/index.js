const config = require('../config/env');

const getControllers = () => {
  const mode = (process.env.DB_MODE || config.dbMode || 'sqlite').toLowerCase();
  if (mode === 'mongodb' || mode === 'mongo') {
    return {
      auth: require('./mongo/authController'),
      track: require('./mongo/trackController'),
      paper: require('./mongo/paperController'),
      assignment: require('./mongo/assignmentController'),
      review: require('./mongo/reviewController'),
      decision: require('./mongo/decisionController'),
      report: require('./mongo/reportController'),
    };
  }
  return {
    auth: require('./authController'),
    track: require('./trackController'),
    paper: require('./paperController'),
    assignment: require('./assignmentController'),
    review: require('./reviewController'),
    decision: require('./decisionController'),
    report: require('./reportController'),
  };
};

module.exports = getControllers();
