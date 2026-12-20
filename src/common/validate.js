const validate = (schemas) => (req, res, next) => {
  // Back-compat: validate(joiSchema) still validates body only
  const map =
    schemas && typeof schemas.validate === "function"
      ? { body: schemas }
      : schemas || {};

  for (const key of ["params", "query", "body"]) {
    if (!map[key]) continue;
    const { error, value } = map[key].validate(req[key], {
      abortEarly: false,
      stripUnknown: true,
    });
    if (error) {
      error.isJoi = true;
      return next(error);
    }
    // Express 5 exposes req.query as a getter-only property, so a plain
    // assignment is silently ignored; redefine it to keep validated values.
    Object.defineProperty(req, key, {
      value,
      writable: true,
      configurable: true,
      enumerable: true,
    });
  }
  return next();
};

module.exports = validate;
