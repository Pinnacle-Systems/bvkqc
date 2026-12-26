import { Prisma } from '@prisma/client'
import { get as _get, getPaginated as _getPaginated, getOne as _getOne, getSearch as _getSearch, create as _create, update as _update, remove as _remove } from '../services/employees.service.js';

// "Employee_biometricNo_key" -> the message shown when that unique field is repeated
function duplicateMessage(error) {
    const field = String(error.meta?.target ?? "").split("_")[1] ?? "";
    return `${field === "biometricNo" ? "Bio Metric Number" : field.toUpperCase()} Already exists`;
}

async function get(req, res, next) {
    try {
        res.json(await _get(req));
        console.log(res.statusCode);
    } catch (err) {
        console.error(`Error `, err.message);
    }
}

async function getPaginated(req, res, next) {
    try {
        res.json(await _getPaginated(req));
        console.log(res.statusCode);
    } catch (err) {
        console.error(`Error `, err.message);
    }
}

async function getOne(req, res, next) {
    try {
        res.json(await _getOne(req.params.id));
        console.log(res.statusCode);
    } catch (err) {
        console.error(`Error`, err.message);
    }
}

async function getSearch(req, res, next) {
    try {
        res.json(await _getSearch(req));
        console.log(res.statusCode);
    } catch (err) {
        console.error(`Error`, err.message);
    }
}

async function create(req, res, next) {
    try {
        res.json(await _create(req));
        console.log(res.statusCode);
    } catch (error) {
        console.error(`Error`, error);
        if (error instanceof Prisma.PrismaClientKnownRequestError) {
            if (error.code === 'P2002') {
                res.statusCode = 200;
                res.json({ statusCode: 1, message: duplicateMessage(error) })
                console.log(res.statusCode)
            } else {
                res.json({ statusCode: 1, message: error.message })
            }
        } else {
            res.json({ statusCode: 1, message: error.message })
        }
    }
}

async function update(req, res, next) {
    try {
        res.json(await _update(req.params.id, req));
        console.log(res.statusCode);
    } catch (error) {
        console.error(`Error`, error);
        if (error instanceof Prisma.PrismaClientKnownRequestError) {
            if (error.code === 'P2002') {
                res.statusCode = 200;
                res.send({ statusCode: 1, message: duplicateMessage(error) })
                console.log(res.statusCode)
            } else {
                res.json({ statusCode: 1, message: error.message })
            }
        } else {
            res.json({ statusCode: 1, message: error.message })
        }
    }
}

async function remove(req, res, next) {
    try {
        res.json(await _remove(req.params.id));
        console.log(res.statusCode);
    } catch (error) {
        if (error.code === 'P2025') {
            res.statusCode = 200;
            res.json({ statusCode: 1, message: `Record Not Found` })
            console.log(res.statusCode)
        }
        else if (error.code === "P2003") {
            res.statusCode = 200;
            res.json({ statusCode: 1, message: "Child record Exists" })
        }
        console.log(`Error`, error.message);
    }
}

export {
    get,
    getPaginated,
    getOne,
    getSearch,
    create,
    update,
    remove
};
