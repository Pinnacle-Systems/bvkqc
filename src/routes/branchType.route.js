import { Router } from 'express';
const router = Router();
import { get, getOne, create, update, remove } from '../controllers/branchType.controller.js';

// GET /branchType?active=true | GET /:id | POST { name, active? } | PUT /:id { name, active } | DELETE /:id
router.get('/', get);
router.get('/:id', getOne);
router.post('/', create);
router.put('/:id', update);
router.delete('/:id', remove);

export default router;
