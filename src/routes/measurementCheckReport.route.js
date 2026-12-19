import { Router } from 'express';
const router = Router();
import { get, getOne, template, create, update, remove } from '../controllers/measurementCheckReport.controller.js';

router.post('/', create);

router.get('/', get);

// specs of the latest report of a style (before '/:id', which would take "template" as an id)
router.get('/template', template);

router.get('/:id', getOne);

router.put('/:id', update);

router.delete('/:id', remove);

export default router;
