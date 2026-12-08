const { Sequelize, QueryTypes } = require('sequelize');
require('dotenv').config();

// La variable dédiée est liée directement à la nouvelle base Render.
// Elle prend volontairement priorité sur l'ancienne DATABASE_URL encore présente.
const databaseUrl = process.env.SIGNAL_MOI_DATABASE_URL || process.env.DATABASE_URL;
if (!databaseUrl) {
    throw new Error("Variable de connexion PostgreSQL absente (SIGNAL_MOI_DATABASE_URL ou DATABASE_URL).");
}

// Activer SSL uniquement en production ou si explicitement demandé via DATABASE_SSL
const useSsl = process.env.DATABASE_SSL === 'true' || process.env.NODE_ENV === 'production';

const sequelize = new Sequelize(databaseUrl, {
    dialect: 'postgres',
    dialectOptions: useSsl ? {
        ssl: {
            require: true,
            rejectUnauthorized: false
        }
    } : {},
    logging: false
});

// Préserver la méthode query originale de Sequelize pour éviter récursion
const originalQuery = sequelize.query.bind(sequelize);

// Wrapper universel pour toutes les requêtes SQL
const query = async (sql, params = [], options = {}) => {
    try {
        // Sequelize appelle aussi sequelize.query(sql, options) en interne
        // pour BEGIN/COMMIT. Préserver ces options (notamment transaction).
        let queryOptionsFromCaller = options || {};
        let bindValues = params;
        if (!Array.isArray(params) && params && typeof params === 'object') {
            queryOptionsFromCaller = params;
            bindValues = params.bind || [];
        }

        const sqlTrimmed = sql.trim().toUpperCase();
        let queryType = queryOptionsFromCaller.type || QueryTypes.SELECT;
        const hasReturning = sqlTrimmed.includes('RETURNING');

        if (!queryOptionsFromCaller.type && !hasReturning) {
            if (sqlTrimmed.startsWith('INSERT')) queryType = QueryTypes.INSERT;
            else if (sqlTrimmed.startsWith('UPDATE')) queryType = QueryTypes.UPDATE;
            else if (sqlTrimmed.startsWith('DELETE')) queryType = QueryTypes.DELETE;
        }

        const finalOptions = {
            ...queryOptionsFromCaller,
            type: queryType,
            raw: queryOptionsFromCaller.raw ?? true
        };
        if (Array.isArray(bindValues) && bindValues.length > 0 && !finalOptions.bind) {
            finalOptions.bind = bindValues;
        }
        const results = await originalQuery(sql, finalOptions);

        // Les appels internes de Sequelize doivent conserver leur format natif.
        if (queryOptionsFromCaller.transaction || queryOptionsFromCaller.type === QueryTypes.RAW) {
            return results;
        }

        return {
            rows: Array.isArray(results) ? results : (results ? [results] : [])
        };
    } catch (error) {
        console.error('[DB] Erreur SQL:', error.message);
        console.error('[DB] SQL:', sql);
        console.error('[DB] Paramètres:', params);
        throw error;
    }
};

// Exécuter plusieurs requêtes sur une seule connexion PostgreSQL.
// Indispensable pour que BEGIN/COMMIT ne soient jamais répartis entre
// plusieurs connexions du pool Sequelize.
const withTransaction = async (callback) => sequelize.transaction(async (transaction) => {
    const transactionQuery = async (sql, params = []) => {
        const sqlTrimmed = sql.trim().toUpperCase();
        let queryType = QueryTypes.SELECT;
        const hasReturning = sqlTrimmed.includes('RETURNING');

        if (!hasReturning) {
            if (sqlTrimmed.startsWith('INSERT')) queryType = QueryTypes.INSERT;
            else if (sqlTrimmed.startsWith('UPDATE')) queryType = QueryTypes.UPDATE;
            else if (sqlTrimmed.startsWith('DELETE')) queryType = QueryTypes.DELETE;
        }

        const queryOptions = { type: queryType, raw: true, transaction };
        if (Array.isArray(params) && params.length > 0) queryOptions.bind = params;
        const results = await originalQuery(sql, queryOptions);
        return { rows: Array.isArray(results) ? results : (results ? [results] : []) };
    };

    return callback({ query: transactionQuery });
});

sequelize.query = query;
sequelize.withTransaction = withTransaction;
module.exports = sequelize;
