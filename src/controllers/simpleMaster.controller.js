import pkg from '@prisma/client';
const { Prisma } = pkg;

// Express handlers for a simple master (Color, Style): get / getOne / getSearch / create / update / remove.
// Every error still answers the request (statusCode 1), so the client never waits on a hung call.

const errorMessage = (error) => (error?.message)?.match(/message: "(.*?)"/)?.[1] || error?.message;

export function makeMasterController(service, { duplicateMessage = "Already exists" } = {}) {
    const sendError = (res, error) => {
        console.error(`Error`, errorMessage(error));
        if (error instanceof Prisma.PrismaClientKnownRequestError) {
            if (error.code === 'P2002') return res.json({ statusCode: 1, message: duplicateMessage });
            if (error.code === 'P2025') return res.json({ statusCode: 1, message: "Record Not Found" });
            if (error.code === 'P2003') return res.json({ statusCode: 1, message: "Child record Exists" });
        }
        return res.json({ statusCode: 1, message: errorMessage(error) || "Something went wrong" });
    };

    const handle = (fn) => async (req, res) => {
        try {
            res.json(await fn(req));
        } catch (error) {
            sendError(res, error);
        }
    };

    return {
        get: handle((req) => service.get(req)),
        getOne: handle((req) => service.getOne(req.params.id)),
        getSearch: handle((req) => service.getSearch(req)),
        create: handle((req) => service.create(req.body)),
        update: handle((req) => service.update(req.params.id, req.body)),
        remove: handle((req) => service.remove(req.params.id)),
    };
}
