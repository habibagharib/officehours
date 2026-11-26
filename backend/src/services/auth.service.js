const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const userRepository = require('../repositories/user.repository');
const { ValidationError } = require('../middleware/errorHandler');

const login = async (email, password) => {
  if (typeof email !== 'string' || typeof password !== 'string'
      || !email.trim() || !password) {
    throw new ValidationError('Email and password are required');
  }

  const user = await userRepository.findByEmail(email);

  if (!user) {
    return null;
  }

  const validPassword = await bcrypt.compare(
    password,
    user.password_hash
  );

  if (!validPassword) {
    return null;
  }

  const token = jwt.sign(
    {
      id: user.id,
      role: user.role
    },
    process.env.JWT_SECRET,
    {
      algorithm: 'HS256',
      expiresIn: '1h'
    }
  );

  return {
    token,
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role
    }
  };
};

module.exports = { login };