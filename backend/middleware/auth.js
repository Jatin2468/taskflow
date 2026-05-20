const jwt = require('jsonwebtoken');
const db = require('../db/database');

const JWT_SECRET = process.env.JWT_SECRET || 'taskflow_secret_key_2024';

const authenticate = (req, res, next) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'No token provided' });
  }

  const token = authHeader.split(' ')[1];
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    db.get('SELECT id, name, email, role FROM users WHERE id = ?', [decoded.id], (err, user) => {
      if (err || !user) return res.status(401).json({ error: 'Invalid token' });
      req.user = user;
      next();
    });
  } catch {
    return res.status(401).json({ error: 'Invalid or expired token' });
  }
};

const requireAdmin = (req, res, next) => {
  if (req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Admin access required' });
  }
  next();
};

const requireProjectAccess = (req, res, next) => {
  const projectId = req.params.projectId || req.params.id;
  const userId = req.user.id;

  if (req.user.role === 'admin') return next();

  db.get(
    'SELECT * FROM project_members WHERE project_id = ? AND user_id = ?',
    [projectId, userId],
    (err, member) => {
      if (err || !member) {
        return res.status(403).json({ error: 'Access denied to this project' });
      }
      req.projectRole = member.role;
      next();
    }
  );
};

module.exports = { authenticate, requireAdmin, requireProjectAccess, JWT_SECRET };
