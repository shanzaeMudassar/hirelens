const router = require('express').Router();
const c = require('../controllers/job.controller');
const { protect, authorize } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const s = require('../validators/schemas');

const hr = [protect, authorize('admin', 'hr')];

// HR (registered before "/:idOrSlug" so "manage" is not treated as a slug)
router.get('/manage/all', ...hr, validate(s.manageJobsQuery, 'query'), c.listManaged);
router.get('/manage/:id', ...hr, c.getManaged);
router.post('/', ...hr, validate(s.createJob), c.create);
router.patch('/:id', ...hr, validate(s.updateJob), c.update);
router.patch('/:id/status', ...hr, validate(s.jobStatus), c.setStatus);
router.delete('/:id', ...hr, c.remove);
router.get('/:id/ranking', ...hr, validate(s.rankingQuery, 'query'), c.ranking);

// Public careers portal
router.get('/', validate(s.publicJobsQuery, 'query'), c.listPublic);
router.get('/:idOrSlug', c.getPublic);

module.exports = router;
