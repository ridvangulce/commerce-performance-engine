require('dotenv').config();
const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const morgan = require('morgan');
const compression = require('compression');
const queryTimer = require('./middleware/queryTimer');
const swaggerUi = require('swagger-ui-express');
const swaggerSpec = require('./config/swagger');

const productRoutes = require('./routes/product.routes');
const orderRoutes = require('./routes/order.routes');
const dashboardRoutes = require('./routes/dashboard.routes');

const app = express();
const PORT = process.env.PORT || 3000;

// ── Middleware ────────────────────────────────────────────
app.use(helmet());
app.use(cors());
app.use(compression());
if (process.env.NODE_ENV !== 'test') app.use(morgan('dev'));
app.use(express.json());
app.use(queryTimer);

// ── Health Check ─────────────────────────────────────────
app.get('/api/health', (req, res) => {
    res.json({
        status: 'ok',
        uptime: process.uptime(),
        timestamp: new Date().toISOString(),
    });
});

// ── API Documentation ────────────────────────────────────
app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(swaggerSpec, {
    customCss: '.swagger-ui .topbar { display: none }',
    customSiteTitle: 'Commerce Performance Engine — API Docs',
}));

// Serve raw OpenAPI spec
app.get('/api-docs.json', (req, res) => {
    res.json(swaggerSpec);
});

// ── Routes ───────────────────────────────────────────────
app.use('/api/products', productRoutes);
app.use('/api', orderRoutes);
app.use('/api/dashboard', dashboardRoutes);

// ── 404 Handler ──────────────────────────────────────────
app.use((req, res) => {
    res.status(404).json({ error: `Route ${req.method} ${req.url} not found.` });
});

// ── Error Handler ────────────────────────────────────────
app.use((err, req, res, _next) => {
    // PostgreSQL class 22 errors mean the client sent a value it cannot parse.
    const status = err.status || (/^22/.test(err.code) ? 400 : 500);
    if (status < 500) {
        return res.status(status).json({ error: err.status ? err.message : 'Invalid input.' });
    }

    console.error('[ERROR]', err.stack || err.message);
    res.status(500).json({
        error: process.env.NODE_ENV === 'production'
            ? 'Internal server error.'
            : err.message,
    });
});

// ── Start ────────────────────────────────────────────────
// Only listen when run directly, so the tests can load the app on their own port.
if (require.main === module) {
    app.listen(PORT, () => {
        console.log(`\n🚀 Commerce Performance Engine`);
        console.log(`   Environment: ${process.env.NODE_ENV || 'development'}`);
        console.log(`   Port:        ${PORT}`);
        console.log(`   Health:      http://localhost:${PORT}/api/health`);
        console.log(`   API Docs:    http://localhost:${PORT}/api-docs\n`);
    });
}

module.exports = app;
