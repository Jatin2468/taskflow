const express = require('express');
const router = express.Router();
const db = require('../db/database');
const { authenticate, requireAdmin } = require('../middleware/auth');

// GET /api/dashboard — personal stats
router.get('/', authenticate, (req, res) => {
  const userId = req.user.id;
  const isAdmin = req.user.role === 'admin';

  const projectFilter = isAdmin ? '' : `JOIN project_members pm ON pm.project_id = p.id AND pm.user_id = ${userId}`;
  const taskFilter = isAdmin ? '' : `AND (t.assigned_to = ${userId} OR t.created_by = ${userId})`;

  const queries = {
    projects: `SELECT COUNT(*) as count FROM projects p ${projectFilter}`,
    totalTasks: `SELECT COUNT(*) as count FROM tasks t JOIN projects p ON t.project_id = p.id ${projectFilter} WHERE 1=1 ${taskFilter}`,
    todoTasks: `SELECT COUNT(*) as count FROM tasks t JOIN projects p ON t.project_id = p.id ${projectFilter} WHERE t.status = 'todo' ${taskFilter}`,
    inProgressTasks: `SELECT COUNT(*) as count FROM tasks t JOIN projects p ON t.project_id = p.id ${projectFilter} WHERE t.status = 'in_progress' ${taskFilter}`,
    doneTasks: `SELECT COUNT(*) as count FROM tasks t JOIN projects p ON t.project_id = p.id ${projectFilter} WHERE t.status = 'done' ${taskFilter}`,
    overdueTasks: `SELECT COUNT(*) as count FROM tasks t JOIN projects p ON t.project_id = p.id ${projectFilter} WHERE t.due_date < date('now') AND t.status != 'done' ${taskFilter}`
  };

  const results = {};
  let pending = Object.keys(queries).length;

  for (const [key, query] of Object.entries(queries)) {
    db.get(query, [], (err, row) => {
      results[key] = row ? row.count : 0;
      if (--pending === 0) {
        // Fetch recent tasks
        const recentQuery = isAdmin
          ? `SELECT t.*, p.name as project_name, u.name as assignee_name FROM tasks t
             JOIN projects p ON t.project_id = p.id LEFT JOIN users u ON t.assigned_to = u.id
             ORDER BY t.updated_at DESC LIMIT 5`
          : `SELECT t.*, p.name as project_name, u.name as assignee_name FROM tasks t
             JOIN projects p ON t.project_id = p.id LEFT JOIN users u ON t.assigned_to = u.id
             JOIN project_members pm ON pm.project_id = p.id AND pm.user_id = ?
             ORDER BY t.updated_at DESC LIMIT 5`;

        const params = isAdmin ? [] : [userId];
        db.all(recentQuery, params, (err2, recentTasks) => {
          res.json({ stats: results, recentTasks: recentTasks || [] });
        });
      }
    });
  }
});

// GET /api/users — admin only
router.get('/users', authenticate, requireAdmin, (req, res) => {
  db.all('SELECT id, name, email, role, created_at FROM users ORDER BY created_at DESC', [], (err, users) => {
    if (err) return res.status(500).json({ error: 'Database error' });
    res.json(users);
  });
});

// GET /api/users/search?email=
router.get('/users/search', authenticate, (req, res) => {
  const { email } = req.query;
  if (!email) return res.status(400).json({ error: 'Email query required' });
  db.all(
    'SELECT id, name, email FROM users WHERE email LIKE ? LIMIT 10',
    [`%${email}%`],
    (err, users) => {
      if (err) return res.status(500).json({ error: 'Database error' });
      res.json(users);
    }
  );
});

module.exports = router;
