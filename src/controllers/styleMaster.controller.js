import * as service from '../services/styleMaster.service.js';
import { makeMasterController } from './simpleMaster.controller.js';

const { get, getOne, getSearch, create, update, remove } =
    makeMasterController(service, { duplicateMessage: "Style No already exists" });

export {
    get,
    getOne,
    getSearch,
    create,
    update,
    remove
};
