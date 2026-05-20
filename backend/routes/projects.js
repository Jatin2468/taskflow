const express = require('express');
const router = express.Router();
const { body, validationResult } = require('express-validator');
const db = require('../db/database');
const { authenticate, requireProjectAccess } = require('../middleware/auth');

// GET /api/projects — list projects for current user
router.get('/', authenticate, (req, res) => {
  const userId = req.user.id;
  const isAdmin = req.user.role === 'admin';

  const query = isAdmin
    ? `SELECT p.*, u.name as owner_name,
        (SELECT COUNT(*) FROM tasks t WHERE t.project_id = p.id) as task_count,
        (SELECT COUNT(*) FROM project_members pm WHERE pm.project_id = p.id) as member_count
       FROM projects p JOIN users u ON p.owner_id = u.id ORDER BY p.created_at DESC`
    : `SELECT p.*, u.name as owner_name, pm.role as my_role,
        (SELECT COUNT(*) FROM tasks t WHERE t.project_id = p.id) as task_count,
        (SELECT COUNT(*) FROM project_members pm2 WHERE pm2.project_id = p.id) as member_count
       FROM projects p
       JOIN users u ON p.owner_id = u.id
       JOIN project_members pm ON pm.project_id = p.id AND pm.user_id = ?
       ORDER BY p.created_at DESC`;

  const params = isAdmin ? [] : [userId];
  db.all(query, params, (err, rows) => {
    if (err) return res.status(500).json({ error: 'Database error' });
    res.json(rows);
  });
});

// POST /api/projects — create project
router.post('/', authenticate, [
  body('name').trim().notEmpty().withMessage('Project name is required'),
  body('description').optional().trim()
], (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

  const { name, description } = req.body;
  const ownerId = req.user.id;

  db.run(
    'INSERT INTO projects (name, description, owner_id) VALUES (?, ?, ?)',
    [name, description || null, ownerId],
    function (err) {
      if (err) return res.status(500).json({ error: 'Failed to create project' });
      const projectId = this.lastID;
      // Auto-add creator as admin member
      db.run(
        'INSERT INTO project_members (project_id, user_id, role) VALUES (?, ?, ?)',
        [projectId, ownerId, 'admin'],
        (err2) => {
          if (err2) console.error('Failed to add owner as member:', err2.message);
          db.get('SELECT * FROM projects WHERE id = ?', [projectId], (err3, project) => {
            res.status(201).json(project);
          });
        }
      );
    }
  );
});

// GET /api/projects/:id — project detail
router.get('/:id', authenticate, requireProjectAccess, (req, res) => {
  const projectId = req.params.id;
  db.get(
    `SELECT p.*, u.name as owner_name FROM projects p JOIN users u ON p.owner_id = u.id WHERE p.id = ?`,
    [projectId],
    (err, project) => {
      if (err) return res.status(500).json({ error: 'Database error' });
      if (!project) return res.status(404).json({ error: 'Project not found' });

      db.all(
        `SELECT pm.role as project_role, u.id, u.name, u.email FROM project_members pm
         JOIN users u ON pm.user_id = u.id WHERE pm.project_id = ?`,
        [projectId],
        (err2, members) => {
          project.members = members || [];
          res.json(project);
        }
      );
    }
  );
});

// PUT /api/projects/:id — update project
router.put('/:id', authenticate, requireProjectAccess, [
  body('name').optional().trim().notEmpty(),
  body('status').optional().isIn(['active', 'completed', 'archived'])
], (req, res) => {
  const { name, description, status } = req.body;
  const projectId = req.params.id;

  db.get('SELECT * FROM projects WHERE id = ?', [projectId], (err, project) => {
    if (!project) return res.status(404).json({ error: 'Project not found' });

    const updName = name || project.name;
    const updDesc = description !== undefined ? description : project.description;
    const updStatus = status || project.status;

    db.run(
      'UPDATE projects SET name = ?, description = ?, status = ? WHERE id = ?',
      [updName, updDesc, updStatus, projectId],
      (err2) => {
        if (err2) return res.status(500).json({ error: 'Failed to update project' });
        db.get('SELECT * FROM projects WHERE id = ?', [projectId], (_, updated) => res.json(updated));
      }
    );
  });
});

// DELETE /api/projects/:id — admin only
router.delete('/:id', authenticate, (req, res) => {
  if (req.user.role !== 'admin') {
    db.get('SELECT * FROM project_members WHERE project_id = ? AND user_id = ? AND role = ?',
      [req.params.id, req.user.id, 'admin'],
      (err, member) => {
        if (!member) return res.status(403).json({ error: 'Only project admins can delete projects' });
        deleteProject(req.params.id, res);
      }
    );
  } else {
    deleteProject(req.params.id, res);
  }
});

function deleteProject(id, res) {
  db.run('DELETE FROM projects WHERE id = ?', [id], function (err) {
    if (err) return res.status(500).json({ error: 'Failed to delete project' });
    if (this.changes === 0) return res.status(404).json({ error: 'Project not found' });
    res.json({ message: 'Project deleted successfully' });
  });
}

// POST /api/projects/:id/members — add member
router.post('/:id/members', authenticate, requireProjectAccess, [
  body('email').isEmail().withMessage('Valid email required'),
  body('role').optional().isIn(['admin', 'member'])
], (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

  const { email, role = 'member' } = req.body;
  const projectId = req.params.id;

  db.get('SELECT id, name, email FROM users WHERE email = ?', [email], (err, user) => {
    if (!user) return res.status(404).json({ error: 'User not found with that email' });

    db.run(
      'INSERT OR IGNORE INTO project_members (project_id, user_id, role) VALUES (?, ?, ?)',
      [projectId, user.id, role],
      function (err2) {
        if (err2) return res.status(500).json({ error: 'Failed to add member' });
        if (this.changes === 0) return res.status(409).json({ error: 'User already a member' });
        res.status(201).json({ message: 'Member added', user, role });
      }
    );
  });
});

// DELETE /api/projects/:id/members/:userId
router.delete('/:id/members/:userId', authenticate, requireProjectAccess, (req, res) => {
  db.run(
    'DELETE FROM project_members WHERE project_id = ? AND user_id = ?',
    [req.params.id, req.params.userId],
    function (err) {
      if (err) return res.status(500).json({ error: 'Failed to remove member' });
      if (this.changes === 0) return res.status(404).json({ error: 'Member not found' });
      res.json({ message: 'Member removed' });
    }
  );
});

module.exports = router;
