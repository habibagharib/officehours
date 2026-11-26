const authService = require('../services/auth.service');

const login = async (req, res, next) => {
  try {
    const { email, password } = req.body || {};

    const result = await authService.login(email, password);

    if (!result) {
      return res.status(401).json({
        error: 'Invalid email or password'
      });
    }

    return res.status(200).json(result);
  } catch (err) {
    next(err);
  }
};

module.exports = { login };