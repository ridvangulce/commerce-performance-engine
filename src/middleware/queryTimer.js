/**
 * queryTimer middleware
 * Attaches X-Query-Time header with total DB execution time.
 */
function queryTimer(req, res, next) {
    req._queryTimes = [];

    // Patch res.json to inject header before sending
    const originalJson = res.json.bind(res);
    res.json = function (body) {
        const totalMs = req._queryTimes.reduce((sum, t) => sum + t, 0);
        res.set('X-Query-Time', `${Math.round(totalMs * 100) / 100}ms`);
        return originalJson(body);
    };

    next();
}

module.exports = queryTimer;
