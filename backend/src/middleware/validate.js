'use strict';
const validate = (schema, source = 'query') => (req, res, next) => {
  const { error, value } = schema.validate(req[source], {
    abortEarly: false,
    stripUnknown: true,
    convert: true,
  });
  if (error) {
    return res.status(400).json({
      error: 'ข้อมูลไม่ถูกต้อง',
      details: error.details.map(d => d.message),
    });
  }
  req[source] = value;
  next();
};

module.exports = { validate };