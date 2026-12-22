const MAX_INT = 2147483647; // upper bound of a PostgreSQL INTEGER

class HttpError extends Error {
    constructor(status, message) {
        super(message);
        this.status = status;
    }
}

// Express 4 does not catch rejected promises, so pass them to the error handler.
const asyncHandler = fn => (req, res, next) => fn(req, res, next).catch(next);

const isId = value => Number.isInteger(value) && value > 0 && value <= MAX_INT;

function parseId(value, name) {
    const id = /^\d+$/.test(value) ? Number(value) : NaN;
    if (!isId(id)) {
        throw new HttpError(400, `"${name}" must be a positive integer.`);
    }
    return id;
}

function parseLimit(value, fallback, max) {
    if (value === undefined) return fallback;
    return Math.min(parseId(value, 'limit'), max);
}

module.exports = { HttpError, asyncHandler, isId, parseId, parseLimit };
