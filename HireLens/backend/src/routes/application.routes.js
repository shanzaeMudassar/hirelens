const router = require('express').Router();
const c = require('../controllers/application.controller');
const { protect, authorize } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const { resumeUpload } = require('../middleware/upload');
const { applyLimiter } = require('../middleware/rateLimit');
const s = require('../validators/schemas');

const hr = [protect, authorize('admin', 'hr')];

// Public (candidates)
router.post('/', applyLimiter, resumeUpload, validate(s.apply), c.apply);
router.get('/status', validate(s.statusQuery, 'query'), c.publicStatus);

// HR workspace
router.get('/', ...hr, validate(s.listApplicationsQuery, 'query'), c.list);
router.patch('/bulk/stage', ...hr, validate(s.bulkStage), c.bulkStage);
router.get('/:id', ...hr, c.getOne);
router.patch('/:id/stage', ...hr, validate(s.updateStage), c.updateStage);
router.post('/:id/notes', ...hr, validate(s.addNote), c.addNote);
router.delete('/:id/notes/:noteId', ...hr, c.deleteNote);
router.post('/:id/reanalyze', ...hr, c.reanalyze);
router.delete('/:id', ...hr, c.remove);

module.exports = router;
