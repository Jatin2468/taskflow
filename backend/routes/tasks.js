const express = require('express');
const router = express.Router({ mergeParams: true });
const { body, validationResult } = require('express-validator');
const db = require('../db/database');
const { authenticate, requireProjectAccess } = require('../middleware/auth');

// GET /api/projects/:projectId/tasks
router.get('/', authenticate, requireProjectAccess, (req, res) => {
  const { projectId } = req.params;
  const { status, assigned_to } = req.query;

  let query = `
    SELECT t.*, u.name as assignee_name, c.name as creator_name
    FROM tasks t
    LEFT JOIN users u ON t.assigned_to = u.id
    JOIN users c ON t.created_by = c.id
    WHERE t.project_id = ?
  `;
  const params = [projectId];

  if (status) { query += ' AND t.status = ?'; params.push(status); }
  if (assigned_to) { query += ' AND t.assigned_to = ?'; params.push(assigned_to); }
  query += ' ORDER BY t.created_at DESC';

  db.all(query, params, (err, rows) => {
    if (err) return res.status(500).json({ error: 'Database error' });
    res.json(rows);
  });
});

// POST /api/projects/:projectId/tasks
router.post('/', authenticate, requireProjectAccess, [
  body('title').trim().notEmpty().withMessage('Task title is required'),
  body('status').optional().isIn(['todo', 'in_progress', 'done']),
  body('priority').optional().isIn(['low', 'medium', 'high']),
  body('due_date').optional().isISO8601().withMessage('Invalid date format')
], (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

  const { title, description, status = 'todo', priority = 'medium', due_date, assigned_to } = req.body;
  const { projectId } = req.params;
  const createdBy = req.user.id;

  // Validate assigned user is project member
  const insertTask = () => {
    db.run(
      `INSERT INTO tasks (title, description, status, priority, due_date, project_id, assigned_to, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [title, description || null, status, priority, due_date || null, projectId, assigned_to || null, createdBy],
      function (err) {
        if (err) return res.status(500).json({ error: 'Failed to create task' });
        db.get(
          `SELECT t.*, u.name as assignee_name, c.name as creator_name
           FROM tasks t LEFT JOIN users u ON t.assigned_to = u.id JOIN users c ON t.created_by = c.id
           WHERE t.id = ?`,
          [this.lastID],
          (_, task) => res.status(201).json(task)
        );
      }
    );
  };

  if (assigned_to) {
    db.get('SELECT * FROM project_members WHERE project_id = ? AND user_id = ?', [projectId, assigned_to], (err, member) => {
      if (!member) return res.status(400).json({ error: 'Assigned user is not a project member' });
      insertTask();
    });
  } else {
    insertTask();
  }
});

// PUT /api/projects/:projectId/tasks/:taskId
router.put('/:taskId', authenticate, requireProjectAccess, [
  body('status').optional().isIn(['todo', 'in_progress', 'done']),
  body('priority').optional().isIn(['low', 'medium', 'high'])
], (req, res) => {
  const { taskId, projectId } = req.params;
  const { title, description, status, priority, due_date, assigned_to } = req.body;

  db.get('SELECT * FROM tasks WHERE id = ? AND project_id = ?', [taskId, projectId], (err, task) => {
    if (!task) return res.status(404).json({ error: 'Task not found' });

    const updTitle = title || task.title;
    const updDesc = description !== undefined ? description : task.description;
    const updStatus = status || task.status;
    const updPriority = priority || task.priority;
    const updDue = due_date !== undefined ? due_date : task.due_date;
    const updAssigned = assigned_to !== undefined ? assigned_to : task.assigned_to;

    db.run(
      `UPDATE tasks SET title=?, description=?, status=?, priority=?, due_date=?, assigned_to=?, updated_at=CURRENT_TIMESTAMP
       WHERE id=?`,
      [updTitle, updDesc, updStatus, updPriority, updDue, updAssigned, taskId],
      (err2) => {
        if (err2) return res.status(500).json({ error: 'Failed to update task' });
        db.get(
          `SELECT t.*, u.name as assignee_name, c.name as creator_name
           FROM tasks t LEFT JOIN users u ON t.assigned_to = u.id JOIN users c ON t.created_by = c.id
           WHERE t.id = ?`,
          [taskId],
          (_, updated) => res.json(updated)
        );
      }
    );
  });
});

// DELETE /api/projects/:projectId/tasks/:taskId
router.delete('/:taskId', authenticate, requireProjectAccess, (req, res) => {
  const { taskId, projectId } = req.params;
  db.run('DELETE FROM tasks WHERE id = ? AND project_id = ?', [taskId, projectId], function (err) {
    if (err) return res.status(500).json({ error: 'Failed to delete task' });
    if (this.changes === 0) return res.status(404).json({ error: 'Task not found' });
    res.json({ message: 'Task deleted' });
  });
});

module.exports = router;
