import { Router } from 'express';
const router = Router();
import { get, getOne, getSearch, create, update, remove } from '../controllers/styleMaster.controller.js';

router.post('/', create);

router.get('/', get);

router.get('/search/:searchKey', getSearch);

router.get('/:id', getOne);

router.put('/:id', update);

router.delete('/:id', remove);

export default router;
