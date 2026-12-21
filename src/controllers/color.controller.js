import * as service from '../services/color.service.js';
import { makeMasterController } from './simpleMaster.controller.js';

const { get, getOne, getSearch, create, update, remove } =
    makeMasterController(service, { duplicateMessage: "Color name already exists" });

export {
    get,
    getOne,
    getSearch,
    create,
    update,
    remove
};
