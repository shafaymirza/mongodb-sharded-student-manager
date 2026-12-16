const express = require('express');
const c = require('../controllers/studentController');

const router = express.Router();

router.get('/', c.listStudents);
router.get('/stats/distribution', c.shardDistribution); // before /:studentId
router.get('/:studentId', c.getStudent);
router.post('/', c.createStudent);
router.put('/:studentId', c.updateStudent);
router.delete('/:studentId', c.deleteStudent);

module.exports = router;
