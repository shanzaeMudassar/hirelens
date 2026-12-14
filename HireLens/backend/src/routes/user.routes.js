const router = require('express').Router();
const c = require('../controllers/user.controller');
const { protect, authorize } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const s = require('../validators/schemas');

router.use(protect, authorize('admin'));
router.get('/', c.list);
router.post('/', validate(s.createUser), c.create);
router.patch('/:id', validate(s.updateUser), c.update);
router.delete('/:id', c.remove);

module.exports = router;
