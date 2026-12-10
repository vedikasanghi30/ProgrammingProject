// Order matters: dependencies come before the entities that reference them.
module.exports = [
  require('./hotelBranch'),
  require('./customer'),
  require('./employee'),
  require('./stay'),
  require('./review'),
];
