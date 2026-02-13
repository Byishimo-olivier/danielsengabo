
const express = require('express');
const cors=require('cors');
const mysql = require('mysql2/promise');
require('dotenv').config();

const app = express();
const port = process.env.PORT || 3000;


app.use(cors());
app.use(express.json());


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


// GET endpoint to retrieve all products
app.get('/api/spare_parts', async (req, res) => {
    let connection;
    try {
        connection = await pool.getConnection();
        const [rows] = await connection.execute('SELECT * FROM products');
        res.status(200).json(rows);
    } catch (error) {
        console.error('Error fetching products:', error);
        res.status(500).json({ message: 'Failed to fetch products.', error: error.message });
    } finally {
        if (connection) connection.release();
    }
});

app.post('/api/spare_parts', async (req, res) => {
    const { Name, Category, Quantity, UnitPrice, buying_price, selling_price } = req.body;

    if (!Name || Quantity === undefined || UnitPrice === undefined) {
        return res.status(400).json({ message: 'Name, Quantity, and UnitPrice are required.' });
    }
    if (Quantity < 0 || UnitPrice < 0) {
        return res.status(400).json({ message: 'Quantity and UnitPrice cannot be negative.' });
    }

    let connection;
    try {
        connection = await pool.getConnection();
        const [result] = await connection.execute(
            'INSERT INTO products (Name, Category, Quantity, UnitPrice, buying_price, selling_price) VALUES (?, ?, ?, ?, ?, ?)',
            [Name, Category, Quantity, UnitPrice, buying_price || null, selling_price || null]
        );
        res.status(201).json({
            message: 'item added successfully.',
            partId: result.insertId,
            data: req.body
        });
    } catch (error) {
        console.error('Error inserting item:', error);
        res.status(500).json({ message: 'Failed to add item.', error: error.message });
    } finally {
        if (connection) connection.release(); 
    }
});


app.post('/api/stock_in', async (req, res) => {
    const { PartID, StockInQuantity, buying_price, StockInDate } = req.body;

    if (!PartID || StockInQuantity === undefined || !StockInDate) {
        return res.status(400).json({ message: 'PartID, StockInQuantity, and StockInDate are required.' });
    }
    if (StockInQuantity <= 0) {
        return res.status(400).json({ message: 'StockInQuantity must be positive.' });
    }

    let connection;
    try {
        connection = await pool.getConnection();
        await connection.beginTransaction();

        const [stockInResult] = await connection.execute(
            'INSERT INTO Stock_In (PartID, StockInQuantity, buying_price, StockInDate) VALUES (?, ?, ?, ?)',
            [PartID, StockInQuantity, buying_price || null, StockInDate]
        );

        const [updateResult] = await connection.execute(
            'UPDATE products SET Quantity = Quantity + ? WHERE PartID = ?',
            [StockInQuantity, PartID]
        );

        if (updateResult.affectedRows === 0) {
            await connection.rollback();
            return res.status(404).json({ message: `Product with PartID ${PartID} not found.` });
        }

        await connection.commit(); 

        res.status(201).json({
            message: 'Stock In recorded and product quantity updated successfully.',
            stockInId: stockInResult.insertId,
            data: req.body
        });
    } catch (error) {
        if (connection) await connection.rollback(); 
        console.error('Error recording stock in:', error);
        res.status(500).json({ message: 'Failed to record stock in.', error: error.message });
    } finally {
        if (connection) connection.release();
    }
});


app.post('/api/stock_out', async (req, res) => {
    const { PartID, StockOutQuantity, buying_price, selling_price, StockOutDate } = req.body;


    if (!PartID || StockOutQuantity === undefined || buying_price === undefined || selling_price === undefined || !StockOutDate) {
        return res.status(400).json({ message: 'PartID, StockOutQuantity, buying_price, selling_price, and StockOutDate are required.' });
    }
    if (StockOutQuantity <= 0 || buying_price < 0 || selling_price < 0) {
        return res.status(400).json({ message: 'StockOutQuantity must be positive and buying_price/selling_price cannot be negative.' });
    }

    let connection;
    try {
        connection = await pool.getConnection();
        await connection.beginTransaction(); 

        const [partRows] = await connection.execute(
            'SELECT Quantity FROM products WHERE PartID = ? FOR UPDATE', 
            [PartID]
        );

        if (partRows.length === 0) {
            await connection.rollback();
            return res.status(404).json({ message: `Product with PartID ${PartID} not found.` });
        }

        const currentQuantity = partRows[0].Quantity;
        if (currentQuantity < StockOutQuantity) {
            await connection.rollback();
            return res.status(400).json({ message: `Insufficient quantity for PartID ${PartID}. Available: ${currentQuantity}, Requested: ${StockOutQuantity}` });
        }

        // Calculate total price
        const totalPrice = StockOutQuantity * selling_price;
        
        const [stockOutResult] = await connection.execute(
            'INSERT INTO Stock_Out (PartID, StockOutQuantity, buying_price, selling_price, TotalPrice, StockOutDate) VALUES (?, ?, ?, ?, ?, ?)',
            [PartID, StockOutQuantity, buying_price, selling_price, totalPrice, StockOutDate]
        );

        await connection.execute(
            'UPDATE products SET Quantity = Quantity - ? WHERE PartID = ?',
            [StockOutQuantity, PartID]
        );

        await connection.commit();

        res.status(201).json({
            message: 'Stock Out recorded and product quantity updated successfully.',
            stockOutId: stockOutResult.insertId,
            data: req.body
        });
    } catch (error) {
        if (connection) await connection.rollback();
        console.error('Error recording stock out:', error);
        res.status(500).json({ message: 'Failed to record stock out.', error: error.message });
    } finally {
        if (connection) connection.release();
    }
});


app.get('/', (req, res) => {
    res.send('SIMS Backend is running!');
});


app.listen(port, () => {
    console.log(`SIMS Backend listening at http://localhost:${port}`);
});

process.on('SIGINT', async () => {
    console.log('Shutting down server...');
    if (pool) {
        await pool.end();
        console.log('MySQL connection pool closed.');
    }
    process.exit(0);
});
