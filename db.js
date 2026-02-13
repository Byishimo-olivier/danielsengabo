const mysql=require('mysql');

// const db= mysql.createConnection({
//     host: "localhost",
//     user: "root",
//     password: "",
//     database: "cwsms"
// });
const dbConfig = {
    host: process.env.DB_HOST || 'localhost',
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'SIMS',
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0
};


let pool;
try {
    pool = mysql.createPool(dbConfig);
    console.log('MySQL connection pool created successfully.');
} catch (error) {
    console.error('Failed to create MySQL connection pool:', error);
    process.exit(1);
}


app.use(async (req, res, next) => {
    try {
        
        const connection = await pool.getConnection();
        connection.release();
        next();
    } catch (error) {
        console.error('Database connection error:', error);
        res.status(500).json({ message: 'Database connection failed.', error: error.message });
    }
});

module.exports = db;
