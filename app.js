// app.js
// This file sets up an Express.js backend for the SIMS database.
// It provides API endpoints for CRUD operations on Spare_Part and Read operations for Stock_In/Stock_Out.

// Import necessary modules
const cors = require('cors');
const express = require('express');
const mysql = require('mysql2/promise'); // Using mysql2/promise for async/await support
require('dotenv').config(); // Load environment variables from .env file

// Initialize the Express application
const app = express();
const port = process.env.PORT || 3000; // Define the port, default to 3000

// Middleware to parse JSON request bodies
app.use(cors());
app.use(express.json());

// Database connection configuration
const dbConfig = {
    host: process.env.DB_HOST || 'localhost',
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'SIMS',
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0
};

// Create a connection pool for efficient database connections
let pool;
try {
    pool = mysql.createPool(dbConfig);
    console.log('MySQL connection pool created successfully.');
} catch (error) {
    console.error('Failed to create MySQL connection pool:', error);
    process.exit(1); // Exit if database connection cannot be established
}

// Middleware to check database connection before handling requests
app.use(async (req, res, next) => {
    try {
        // Attempt to get a connection from the pool to ensure it's active
        const connection = await pool.getConnection();
        connection.release(); // Release the connection immediately
        next(); // Proceed to the next middleware/route handler
    } catch (error) {
        console.error('Database connection error:', error);
        res.status(500).json({ message: 'Database connection failed.', error: error.message });
    }
});

// Create required tables if they do not exist (alerts)
(async () => {
    let connection;
    try {
        connection = await pool.getConnection();
        await connection.execute(`
            CREATE TABLE IF NOT EXISTS alerts (
                id INT AUTO_INCREMENT PRIMARY KEY,
                PartID INT NOT NULL,
                type ENUM('LOW_STOCK') NOT NULL,
                level ENUM('warning','critical') NOT NULL,
                message VARCHAR(255),
                quantity INT NOT NULL,
                threshold INT NOT NULL,
                status ENUM('open','resolved') NOT NULL DEFAULT 'open',
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                resolved_at TIMESTAMP NULL,
                CONSTRAINT fk_alerts_part FOREIGN KEY (PartID) REFERENCES products(PartID) ON UPDATE CASCADE
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
        `);
        console.log('Ensured alerts table exists.');
    } catch (err) {
        console.error('Failed ensuring alerts table exists:', err);
    } finally {
        if (connection) connection.release();
    }
})();

// Ensure products.reorder_level exists for per-product thresholds
;(async () => {
    let connection;
    try {
        connection = await pool.getConnection();
        const [cols] = await connection.query(
            `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'products' AND COLUMN_NAME = 'reorder_level'`
        );
        if (cols.length === 0) {
            await connection.execute(`ALTER TABLE products ADD COLUMN reorder_level INT NOT NULL DEFAULT 5`);
            console.log('Added products.reorder_level column with default 5');
        }
    } catch (err) {
        console.error('Failed ensuring products.reorder_level exists:', err);
    } finally {
        if (connection) connection.release();
    }
})();

// Ensure users.role column exists
;(async () => {
    let connection;
    try {
        connection = await pool.getConnection();
        
        // Check and add role column
        const [roleCols] = await connection.query(
            `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'role'`
        );
        if (roleCols.length === 0) {
            await connection.execute(`ALTER TABLE users ADD COLUMN role ENUM('admin','manager','user') NOT NULL DEFAULT 'user'`);
            console.log('Added users.role column with default user');
        }
        
        // Check and add created_at column
        const [createdCols] = await connection.query(
            `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'created_at'`
        );
        if (createdCols.length === 0) {
            await connection.execute(`ALTER TABLE users ADD COLUMN created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP`);
            console.log('Added users.created_at column');
        }
        
    } catch (err) {
        console.error('Failed ensuring users columns exist:', err);
    } finally {
        if (connection) connection.release();
    }
})();

app.post('/api/categories', async (req, res) => {
    const { name } = req.body;
    if (!name) {
        return res.status(400).json({ message: 'Category name is required.' });
    }

    let connection;
    try {
        connection = await pool.getConnection();
        const [result] = await connection.execute(
            'INSERT INTO categories (name) VALUES (?)',
            [name]
        );
        res.status(201).json({ message: 'Category added successfully!', id: result.insertId });
    } catch (error) {
        console.error('Error inserting category:', error);
        res.status(500).json({ message: 'Failed to add category.', error: error.message });
    } finally {
        if (connection) connection.release();
    }
});

// DELETE /api/categories/:id - Soft delete a category
app.delete('/api/categories/:id', async (req, res) => {
    const { id } = req.params;
    let connection;
    try {
        connection = await pool.getConnection();
        const [result] = await connection.execute('UPDATE categories SET deleted = "deleted" WHERE id = ?', [id]);
        if (result.affectedRows === 0) {
            return res.status(404).json({ message: 'Category not found.' });
        }
        res.status(200).json({ message: 'Category deleted successfully.' });
    } catch (error) {
        console.error('Error deleting category:', error);
        res.status(500).json({ message: 'Failed to delete category.', error: error.message });
    } finally {
        if (connection) connection.release();
    }
});

// GET /api/categories - Get all categories
app.get('/api/categories', async (req, res) => {
    let connection;
    try {
        connection = await pool.getConnection();
        const [rows] = await connection.execute('SELECT * FROM categories WHERE deleted = "notDeleted" ORDER BY name');
        res.status(200).json(rows);
    } catch (error) {
        console.error('Error fetching categories:', error);
        res.status(500).json({ message: 'Failed to retrieve categories.', error: error.message });
    } finally {
        if (connection) connection.release();
    }
});

// --- API Endpoints for Manufacturers ---

// POST /api/manufacturers - Create a new manufacturer
app.post('/api/manufacturers', async (req, res) => {
    const { name, location, description } = req.body;

    // Basic validation
    if (!name || !location) {
        return res.status(400).json({ message: 'Name and location are required.' });
    }

    let connection;
    try {
        connection = await pool.getConnection();
        const [result] = await connection.execute(
            'INSERT INTO manufacturers (name, location, description) VALUES (?, ?, ?)',
            [name, location, description]
        );
        res.status(201).json({
            message: 'Manufacturer added successfully!',
            id: result.insertId
        });
    } catch (error) {
        console.error('Error inserting manufacturer:', error);
        res.status(500).json({ message: 'Failed to add manufacturer.', error: error.message });
    } finally {
        if (connection) connection.release();
    }
});

// GET /api/manufacturers - Get all manufacturers
app.get('/api/manufacturers', async (req, res) => {
    let connection;
    try {
        connection = await pool.getConnection();
        const [rows] = await connection.execute('SELECT * FROM manufacturers WHERE deleted = "notDeleted" ORDER BY name');
        res.status(200).json(rows);
    } catch (error) {
        console.error('Error fetching manufacturers:', error);
        res.status(500).json({ message: 'Failed to retrieve manufacturers.', error: error.message });
    } finally {
        if (connection) connection.release();
    }
});

// DELETE /api/manufacturers/:id - Soft delete a manufacturer
app.delete('/api/manufacturers/:id', async (req, res) => {
    const { id } = req.params;
    let connection;
    try {
        connection = await pool.getConnection();
        const [result] = await connection.execute('UPDATE manufacturers SET deleted = "deleted" WHERE id = ?', [id]);
        if (result.affectedRows === 0) {
            return res.status(404).json({ message: 'Manufacturer not found.' });
        }
        res.status(200).json({ message: 'Manufacturer deleted successfully.' });
    } catch (error) {
        console.error('Error deleting manufacturer:', error);
        res.status(500).json({ message: 'Failed to delete manufacturer.', error: error.message });
    } finally {
        if (connection) connection.release();
    }
});

// --- API Endpoints for Spare_Part ---

// POST /api/spare_parts - Insert a new Product (Create)
app.post('/api/spare_parts', async (req, res) => {
    const { Name, Category, Manufacturer, Quantity, buying_price, selling_price, lowstock_threshold } = req.body;

    // Basic validation
    if (!Name || Quantity === undefined) {
        return res.status(400).json({ message: 'Name and Quantity are required.' });
    }
    if (Quantity < 0) {
        return res.status(400).json({ message: 'Quantity cannot be negative.' });
    }

    let connection;
    try {
        connection = await pool.getConnection();
        const [result] = await connection.execute(
            'INSERT INTO products (Name, Category, manufacturer_id, Quantity, buying_price, selling_price, lowstock_threshold) VALUES (?, ?, ?, ?, ?, ?, ?)',
            [Name, Category, Manufacturer || null, Quantity, buying_price || null, selling_price || null, lowstock_threshold || 5]
        );
        res.status(201).json({
            message: 'Product added successfully.',
            productId: result.insertId,
            data: req.body
        });
    } catch (error) {
        console.error('Error inserting product:', error);
        res.status(500).json({ message: 'Failed to add product.', error: error.message });
    } finally {
        if (connection) connection.release(); // Release the connection back to the pool
    }
});

// GET /api/spare_parts - Get all Products (Read All)
app.get('/api/spare_parts', async (req, res) => {
    let connection;
    try {
        connection = await pool.getConnection();
        const [rows] = await connection.execute(`
            SELECT 
                p.*, 
                c.name AS category_name,
                m.name AS manufacturer_name,
                p.lowstock_threshold
            FROM products p
            LEFT JOIN categories c ON p.Category = c.id
            LEFT JOIN manufacturers m ON p.manufacturer_id = m.id
            WHERE p.deleted = "notDeleted"
        `);
        res.status(200).json(rows);
    } catch (error) {
        console.error('Error fetching products:', error);
        res.status(500).json({ message: 'Failed to retrieve products.', error: error.message });
    } finally {
        if (connection) connection.release();
    }
});

// GET /api/spare_parts/:id - Get a single Product by ID (Read One)
app.get('/api/spare_parts/:id', async (req, res) => {
    const { id } = req.params;
    let connection;
    try {
        connection = await pool.getConnection();
        const [rows] = await connection.execute('SELECT * FROM products WHERE PartID = ? AND deleted = "notDeleted"', [id]);
        if (rows.length === 0) {
            return res.status(404).json({ message: 'Product not found.' });
        }
        res.status(200).json(rows[0]);
    } catch (error) {
        console.error('Error fetching product by ID:', error);
        res.status(500).json({ message: 'Failed to retrieve product.', error: error.message });
    } finally {
        if (connection) connection.release();
    }
});

// PUT /api/spare_parts/:id - Update a Product by ID (Update)
app.put('/api/spare_parts/:id', async (req, res) => {
    const { id } = req.params;
    const { Name, Category, Manufacturer, Quantity, buying_price, selling_price, lowstock_threshold } = req.body;

    // Basic validation for update fields
    if (!Name && !Category && Manufacturer === undefined && Quantity === undefined && 
        buying_price === undefined && selling_price === undefined && lowstock_threshold === undefined) {
        return res.status(400).json({ message: 'At least one field is required for update.' });
    }
    if ((Quantity !== undefined && Quantity < 0) ||
        (buying_price !== undefined && buying_price < 0) || (selling_price !== undefined && selling_price < 0) ||
        (lowstock_threshold !== undefined && lowstock_threshold < 0)) {
        return res.status(400).json({ message: 'Quantity, buying_price, selling_price, and lowstock_threshold cannot be negative.' });
    }

    let connection;
    try {
        connection = await pool.getConnection();
        // Build update query dynamically
        const updates = [];
        const values = [];

        if (Name !== undefined) {
            updates.push('Name = ?');
            values.push(Name);
        }
        if (Category !== undefined) {
            updates.push('Category = ?');
            values.push(Category);
        }
        if (Manufacturer !== undefined) {
            updates.push('manufacturer_id = ?');
            values.push(Manufacturer || null);
        }
        if (Quantity !== undefined) {
            updates.push('Quantity = ?');
            values.push(Quantity);
        }
        if (buying_price !== undefined) {
            updates.push('buying_price = ?');
            values.push(buying_price);
        }
        if (selling_price !== undefined) {
            updates.push('selling_price = ?');
            values.push(selling_price);
        }
        if (lowstock_threshold !== undefined) {
            updates.push('lowstock_threshold = ?');
            values.push(lowstock_threshold);
        }

        if (updates.length === 0) {
            return res.status(400).json({ message: 'No valid fields provided for update.' });
        }

        values.push(id); // Add PartID for the WHERE clause

        const updateQuery = `UPDATE products SET ${updates.join(', ')} WHERE PartID = ?`;
        const [result] = await connection.execute(updateQuery, values);

        if (result.affectedRows === 0) {
            return res.status(404).json({ message: 'Product not found or no changes made.' });
        }
        res.status(200).json({ message: 'Product updated successfully.' });
    } catch (error) {
        console.error('Error updating product:', error);
        res.status(500).json({ message: 'Failed to update product.', error: error.message });
    } finally {
        if (connection) connection.release();
    }
});

// DELETE /api/spare_parts/:id - Soft delete a Product by ID (Delete)
app.delete('/api/spare_parts/:id', async (req, res) => {
    const { id } = req.params;
    let connection;
    try {
        connection = await pool.getConnection();
        const [result] = await connection.execute('UPDATE products SET deleted = "deleted" WHERE PartID = ?', [id]);
        if (result.affectedRows === 0) {
            return res.status(404).json({ message: 'Product not found.' });
        }
        res.status(200).json({ message: 'Product deleted successfully.' });
    } catch (error) {
        console.error('Error deleting product:', error);
        res.status(500).json({ message: 'Failed to delete product.', error: error.message });
    } finally {
        if (connection) connection.release();
    }
});

// --- API Endpoints for Stock_In ---

// POST /api/stock_in - Record a Stock In transaction (Create)
app.post('/api/stock_in', async (req, res) => {
    const { PartID, StockInQuantity, buying_price, StockInDate } = req.body;

    // Basic validation
    if (!PartID || StockInQuantity === undefined || !StockInDate) {
        return res.status(400).json({ message: 'PartID, StockInQuantity, and StockInDate are required.' });
    }
    if (StockInQuantity <= 0) {
        return res.status(400).json({ message: 'StockInQuantity must be positive.' });
    }

    let connection;
    try {
        connection = await pool.getConnection();
        await connection.beginTransaction(); // Start a transaction for atomicity

        // 1. Insert into Stock_In table
        const [stockInResult] = await connection.execute(
            'INSERT INTO Stock_In (PartID, StockInQuantity, buying_price, StockInDate) VALUES (?, ?, ?, ?)',
            [PartID, StockInQuantity, buying_price || null, StockInDate]
        );

        // 2. Update Quantity in products table
        const [updateResult] = await connection.execute(
            'UPDATE products SET Quantity = Quantity + ? WHERE PartID = ?',
            [StockInQuantity, PartID]
        );

        if (updateResult.affectedRows === 0) {
            // If no rows were affected, the PartID might not exist
            await connection.rollback(); // Rollback the transaction
            return res.status(404).json({ message: `Product with PartID ${PartID} not found.` });
        }

        await connection.commit(); // Commit the transaction if all operations are successful

        // Check and resolve/create low stock alerts after stock increase
        const [[updated]] = await connection.query('SELECT Quantity, COALESCE(lowstock_threshold, 5) AS threshold, Name FROM products WHERE PartID = ?', [PartID]);
        const newQty = updated ? updated.Quantity : null;
        const usedThreshold = updated ? updated.threshold : 5;
        const partName = updated ? updated.Name : 'Unknown Item';
        
        if (newQty !== null && newQty <= usedThreshold) {
            // Still low stock after restocking - update or create alert
            const level = newQty <= 2 ? 'critical' : 'warning';
            const message = `Low stock for ${partName} (ID ${PartID}). Quantity: ${newQty}`;

            // Check existing open alert for this part
            const [existingAlerts] = await connection.execute(
                `SELECT id, level FROM alerts WHERE PartID = ? AND type = 'LOW_STOCK' AND status = 'open' ORDER BY id DESC LIMIT 1`,
                [PartID]
            );

            if (existingAlerts.length === 0) {
                await connection.execute(
                    `INSERT INTO alerts (PartID, type, level, message, quantity, threshold, status) VALUES (?, 'LOW_STOCK', ?, ?, ?, ?, 'open')`,
                    [PartID, level, message, newQty, usedThreshold]
                );
            } else {
                const existing = existingAlerts[0];
                if (existing.level !== level) {
                    await connection.execute(
                        `UPDATE alerts SET level = ?, message = ?, quantity = ?, threshold = ?, created_at = CURRENT_TIMESTAMP WHERE id = ?`,
                        [level, message, newQty, usedThreshold, existing.id]
                    );
                } else {
                    await connection.execute(
                        `UPDATE alerts SET message = ?, quantity = ?, threshold = ? WHERE id = ?`,
                        [message, newQty, usedThreshold, existing.id]
                    );
                }
            }
        } else if (newQty !== null && newQty > usedThreshold) {
            // Stock recovered above threshold - resolve any open low stock alerts
            await connection.execute(
                `UPDATE alerts SET status = 'resolved', resolved_at = CURRENT_TIMESTAMP WHERE PartID = ? AND type = 'LOW_STOCK' AND status = 'open'`,
                [PartID]
            );
        }

        // Fetch the item name to include in the response
        const [itemRows] = await connection.execute(
            'SELECT Name FROM products WHERE PartID = ?',
            [PartID]
        );
        
        const itemName = itemRows.length > 0 ? itemRows[0].Name : 'Unknown Item';

        res.status(201).json({
            message: 'Stock In recorded and item quantity updated successfully.',
            stockInId: stockInResult.insertId,
            data: {
                ...req.body,
                PartName: itemName
            }
        });
    } catch (error) {
        if (connection) await connection.rollback(); // Rollback on error
        console.error('Error recording stock in:', error);
        res.status(500).json({ message: 'Failed to record stock in.', error: error.message });
    } finally {
        if (connection) connection.release();
    }
});

// GET /api/stock_in - Get all Stock In records (Read All)
app.get('/api/stock_in', async (req, res) => {
    let connection;
    try {
        connection = await pool.getConnection();
        const [rows] = await connection.execute(`
            SELECT si.*, p.Name AS PartName 
            FROM Stock_In si 
            JOIN products p ON si.PartID = p.PartID
        `);
        res.status(200).json(rows);
    } catch (error) {
        console.error('Error fetching stock in records:', error);
        res.status(500).json({ message: 'Failed to retrieve stock in records.', error: error.message });
    } finally {
        if (connection) connection.release();
    }
});

// GET /api/stock_in/:id - Get a single Stock In record by ID (Read One)
app.get('/api/stock_in/:id', async (req, res) => {
    const { id } = req.params;
    let connection;
    try {
        connection = await pool.getConnection();
        const [rows] = await connection.execute('SELECT * FROM Stock_In WHERE StockInID = ?', [id]);
        if (rows.length === 0) {
            return res.status(404).json({ message: 'Stock In record not found.' });
        }
        res.status(200).json(rows[0]);
    } catch (error) {
        console.error('Error fetching stock in record by ID:', error);
        res.status(500).json({ message: 'Failed to retrieve stock in record.', error: error.message });
    } finally {
        if (connection) connection.release();
    }
});

// --- API Endpoints for Stock_Out ---

// POST /api/stock_out - Record a Stock Out transaction (Create)
app.post('/api/stock_out', async (req, res) => {
    const { PartID, StockOutQuantity, selling_price, StockOutDate } = req.body;

    // Basic validation
    if (!PartID || StockOutQuantity === undefined || selling_price === undefined || !StockOutDate) {
        return res.status(400).json({ message: 'PartID, StockOutQuantity, selling_price, and StockOutDate are required.' });
    }
    if (StockOutQuantity <= 0 || selling_price < 0) {
        return res.status(400).json({ message: 'StockOutQuantity must be positive and selling_price cannot be negative.' });
    }

    let connection;
    try {
        connection = await pool.getConnection();
        await connection.beginTransaction(); // Start a transaction for atomicity

        // Check current quantity before allowing stock out
        const [partRows] = await connection.execute(
            'SELECT Quantity, Name FROM products WHERE PartID = ? FOR UPDATE', // Lock row
            [PartID]
        );

        if (partRows.length === 0) {
            await connection.rollback();
            return res.status(404).json({ message: `Product with PartID ${PartID} not found.` });
        }

        const currentQuantity = partRows[0].Quantity;
        const partName = partRows[0].Name;
        if (currentQuantity < StockOutQuantity) {
            await connection.rollback();
            return res.status(400).json({ message: `Insufficient quantity for PartID ${PartID}. Available: ${currentQuantity}, Requested: ${StockOutQuantity}` });
        }

        // 1. Insert into Stock_Out table
        const [stockOutResult] = await connection.execute(
            'INSERT INTO Stock_Out (PartID, StockOutQuantity, selling_price, StockOutDate) VALUES (?, ?, ?, ?)',
            [PartID, StockOutQuantity, selling_price, StockOutDate]
        );

        // 2. Update Quantity in products table
        await connection.execute(
            'UPDATE products SET Quantity = Quantity - ? WHERE PartID = ?',
            [StockOutQuantity, PartID]
        );

        // 3. Generate/upgrade low stock alert if below threshold
        const [[updated]] = await connection.query('SELECT Quantity, COALESCE(lowstock_threshold, 5) AS threshold FROM products WHERE PartID = ?', [PartID]);
        const newQty = updated ? updated.Quantity : null;
        const usedThreshold = updated ? updated.threshold : 5;
        if (newQty !== null && newQty <= usedThreshold) {
            const level = newQty <= 2 ? 'critical' : 'warning';
            const message = `Low stock for ${partName} (ID ${PartID}). Quantity: ${newQty}`;

            // Check existing open alert for this part
            const [existingAlerts] = await connection.execute(
                `SELECT id, level FROM alerts WHERE PartID = ? AND type = 'LOW_STOCK' AND status = 'open' ORDER BY id DESC LIMIT 1`,
                [PartID]
            );

            if (existingAlerts.length === 0) {
                await connection.execute(
                    `INSERT INTO alerts (PartID, type, level, message, quantity, threshold, status) VALUES (?, 'LOW_STOCK', ?, ?, ?, ?, 'open')`,
                    [PartID, level, message, newQty, usedThreshold]
                );
            } else {
                const existing = existingAlerts[0];
                if (existing.level !== level) {
                    await connection.execute(
                        `UPDATE alerts SET level = ?, message = ?, quantity = ?, threshold = ?, created_at = CURRENT_TIMESTAMP WHERE id = ?`,
                        [level, message, newQty, usedThreshold, existing.id]
                    );
                } else {
                    await connection.execute(
                        `UPDATE alerts SET message = ?, quantity = ?, threshold = ? WHERE id = ?`,
                        [message, newQty, usedThreshold, existing.id]
                    );
                }
            }
        } else {
            // If quantity recovered above threshold, resolve any open low stock alerts
            await connection.execute(
                `UPDATE alerts SET status = 'resolved', resolved_at = CURRENT_TIMESTAMP WHERE PartID = ? AND type = 'LOW_STOCK' AND status = 'open'`,
                [PartID]
            );
        }

        await connection.commit(); // Commit the transaction

        res.status(201).json({
            message: 'Stock Out recorded and item quantity updated successfully.',
            stockOutId: stockOutResult.insertId,
            data: req.body
        });
    } catch (error) {
        if (connection) await connection.rollback(); // Rollback on error
        console.error('Error recording stock out:', error);
        res.status(500).json({ message: 'Failed to record stock out.', error: error.message });
    } finally {
        if (connection) connection.release();
    }
});

// GET /api/stock_out - Get all Stock Out records (Read All)
app.get('/api/stock_out', async (req, res) => {
    let connection;
    try {
        connection = await pool.getConnection();
        const [rows] = await connection.execute(`
            SELECT so.*, p.Name AS PartName 
            FROM Stock_Out so 
            JOIN products p ON so.PartID = p.PartID
        `);
        res.status(200).json(rows);
    } catch (error) {
        console.error('Error fetching stock out records:', error);
        res.status(500).json({ message: 'Failed to retrieve stock out records.', error: error.message });
    } finally {
        if (connection) connection.release();
    }
});

// GET /api/stock_out/:id - Get a single Stock Out record by ID (Read One)
app.get('/api/stock_out/:id', async (req, res) => {
    const { id } = req.params;
    let connection;
    try {
        connection = await pool.getConnection();
        const [rows] = await connection.execute('SELECT * FROM Stock_Out WHERE StockOutID = ?', [id]);
        if (rows.length === 0) {
            return res.status(404).json({ message: 'Stock Out record not found.' });
        }
        res.status(200).json(rows[0]);
    } catch (error) {
        console.error('Error fetching stock out record by ID:', error);
        res.status(500).json({ message: 'Failed to retrieve stock out record.', error: error.message });
    } finally {
        if (connection) connection.release();
    }
});

// Alerts APIs
app.get('/api/alerts', async (req, res) => {
    const status = req.query.status; // optional: 'open' or 'resolved'
    const clauses = [];
    const values = [];
    if (status === 'open' || status === 'resolved') {
        clauses.push('a.status = ?');
        values.push(status);
    }
    const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';

    let connection;
    try {
        connection = await pool.getConnection();
        const [rows] = await connection.execute(
            `SELECT a.*, p.Name AS PartName FROM alerts a JOIN products p ON a.PartID = p.PartID ${where} ORDER BY a.created_at DESC`,
            values
        );
        res.status(200).json(rows);
    } catch (error) {
        console.error('Error fetching alerts:', error);
        res.status(500).json({ message: 'Failed to retrieve alerts.', error: error.message });
    } finally {
        if (connection) connection.release();
    }
});

app.get('/api/alerts/count', async (req, res) => {
    let connection;
    try {
        connection = await pool.getConnection();
        const [[row]] = await connection.query(`SELECT COUNT(*) AS cnt FROM alerts WHERE status = 'open'`);
        res.status(200).json({ count: row ? row.cnt : 0 });
    } catch (error) {
        console.error('Error counting alerts:', error);
        res.status(500).json({ message: 'Failed to count alerts.', error: error.message });
    } finally {
        if (connection) connection.release();
    }
});

app.post('/api/alerts/resolve/:id', async (req, res) => {
    const { id } = req.params;
    let connection;
    try {
        connection = await pool.getConnection();
        const [result] = await connection.execute(
            `UPDATE alerts SET status = 'resolved', resolved_at = CURRENT_TIMESTAMP WHERE id = ?`,
            [id]
        );
        if (result.affectedRows === 0) {
            return res.status(404).json({ message: 'Alert not found.' });
        }
        res.status(200).json({ message: 'Alert resolved.' });
    } catch (error) {
        console.error('Error resolving alert:', error);
        res.status(500).json({ message: 'Failed to resolve alert.', error: error.message });
    } finally {
        if (connection) connection.release();
    }
});

// GET /api/low_stock - Get products at or below the low stock threshold
app.get('/api/low_stock', async (req, res) => {
    const threshold = parseInt(req.query.threshold, 10);
    const globalThreshold = Number.isFinite(threshold) ? threshold : null; // if null, use per-product lowstock_threshold

    let connection;
    try {
        connection = await pool.getConnection();
        let rows;
        if (globalThreshold !== null) {
            [rows] = await connection.execute(`
                SELECT p.*, c.name AS category_name, m.name AS manufacturer_name
                FROM products p
                LEFT JOIN categories c ON p.Category = c.id
                LEFT JOIN manufacturers m ON p.manufacturer_id = m.id
                WHERE p.deleted = "notDeleted" AND p.Quantity <= ?
            `, [globalThreshold]);
        } else {
            [rows] = await connection.execute(`
                SELECT p.*, c.name AS category_name, m.name AS manufacturer_name,
                       COALESCE(p.lowstock_threshold, 5) AS threshold
                FROM products p
                LEFT JOIN categories c ON p.Category = c.id
                LEFT JOIN manufacturers m ON p.manufacturer_id = m.id
                WHERE p.deleted = "notDeleted" AND p.Quantity <= COALESCE(p.lowstock_threshold, 5)
            `);
        }
        res.status(200).json(rows);
    } catch (error) {
        console.error('Error fetching low stock products:', error);
        res.status(500).json({ message: 'Failed to retrieve low stock products.', error: error.message });
    } finally {
        if (connection) connection.release();
    }
});

// POST /api/alerts/check - Manual check to generate alerts for all low stock products
app.post('/api/alerts/check', async (req, res) => {
    let connection;
    try {
        connection = await pool.getConnection();
        await connection.beginTransaction();

        // Get all products with low stock
        const [lowStockProducts] = await connection.execute(`
            SELECT PartID, Name, Quantity, COALESCE(lowstock_threshold, 5) AS threshold
            FROM products 
            WHERE deleted = "notDeleted" AND Quantity <= COALESCE(lowstock_threshold, 5)
        `);

        let alertsCreated = 0;
        let alertsUpdated = 0;

        for (const product of lowStockProducts) {
            const { PartID, Name, Quantity, threshold } = product;
            const level = Quantity <= 2 ? 'critical' : 'warning';
            const message = `Low stock for ${Name} (ID ${PartID}). Quantity: ${Quantity}`;

            // Check existing open alert for this part
            const [existingAlerts] = await connection.execute(
                `SELECT id, level FROM alerts WHERE PartID = ? AND type = 'LOW_STOCK' AND status = 'open' ORDER BY id DESC LIMIT 1`,
                [PartID]
            );

            if (existingAlerts.length === 0) {
                await connection.execute(
                    `INSERT INTO alerts (PartID, type, level, message, quantity, threshold, status) VALUES (?, 'LOW_STOCK', ?, ?, ?, ?, 'open')`,
                    [PartID, level, message, Quantity, threshold]
                );
                alertsCreated++;
            } else {
                const existing = existingAlerts[0];
                if (existing.level !== level) {
                    await connection.execute(
                        `UPDATE alerts SET level = ?, message = ?, quantity = ?, threshold = ?, created_at = CURRENT_TIMESTAMP WHERE id = ?`,
                        [level, message, Quantity, threshold, existing.id]
                    );
                    alertsUpdated++;
                } else {
                    await connection.execute(
                        `UPDATE alerts SET message = ?, quantity = ?, threshold = ? WHERE id = ?`,
                        [message, Quantity, threshold, existing.id]
                    );
                    alertsUpdated++;
                }
            }
        }

        // Resolve alerts for products that are no longer low stock
        const [resolvedCount] = await connection.execute(`
            UPDATE alerts a 
            JOIN products p ON a.PartID = p.PartID 
            SET a.status = 'resolved', a.resolved_at = CURRENT_TIMESTAMP 
            WHERE a.type = 'LOW_STOCK' AND a.status = 'open' 
            AND p.Quantity > COALESCE(p.lowstock_threshold, 5)
        `);

        await connection.commit();

        res.status(200).json({
            message: 'Alert check completed',
            lowStockProducts: lowStockProducts.length,
            alertsCreated,
            alertsUpdated,
            alertsResolved: resolvedCount.affectedRows || 0
        });
    } catch (error) {
        if (connection) await connection.rollback();
        console.error('Error checking alerts:', error);
        res.status(500).json({ message: 'Failed to check alerts.', error: error.message });
    } finally {
        if (connection) connection.release();
    }
});

// GET /api/stock_out/:id - Get a single Stock Out record by ID (Read One)
app.get('/api/stock_out/:id', async (req, res) => {
    const { id } = req.params;
    let connection;
    try {
        connection = await pool.getConnection();
        const [rows] = await connection.execute('SELECT * FROM Stock_Out WHERE StockOutID = ?', [id]);
        if (rows.length === 0) {
            return res.status(404).json({ message: 'Stock Out record not found.' });
        }
        res.status(200).json(rows[0]);
    } catch (error) {
        console.error('Error fetching stock out record by ID:', error);
        res.status(500).json({ message: 'Failed to retrieve stock out record.', error: error.message });
    } finally {
        if (connection) connection.release();
    }
});

// POST /api/login - User Login
app.post('/api/login', async (req, res) => {
    const { email, password } = req.body;

    if (!email || !password) {
        return res.status(400).json({ message: 'Email and password are required.' });
    }

    let connection;
    try {
        connection = await pool.getConnection();
        // In a real application, you would hash the password and compare it securely
        const [rows] = await connection.execute(
            'SELECT id, email FROM users WHERE email = ? AND password = ?', // WARNING: Plain password comparison!
            [email, password]
        );

        if (rows.length > 0) {
            // User found, simulate token generation (in a real app, use JWTs)
            const user = rows[0];
            const token = `dummy_jwt_for_${user.id}_${Date.now()}`; // Dummy token
            res.status(200).json({ message: 'Login successful', token: token, user: { id: user.id, email: user.email } });
        } else {
            res.status(401).json({ message: 'Invalid credentials.' });
        }
    } catch (error) {
        console.error('Error during login:', error);
        res.status(500).json({ message: 'Server error during login.', error: error.message });
    } finally {
        if (connection) connection.release();
    }
});

// POST /api/sign-up - User Registration
app.post('/api/sign-up', async (req, res) => {
    const { email, name, password } = req.body;

    if (!email || !password) {
        return res.status(400).json({ message: 'Email and password are required.' });
    }

    let connection;
    try {
        connection = await pool.getConnection();
        // Check if user already exists
        const [existingUsers] = await connection.execute(
            'SELECT id FROM users WHERE email = ?',
            [email]
        );

        if (existingUsers.length > 0) {
            return res.status(409).json({ message: 'User with this email already exists.' });
        }

        // Insert new user (WARNING: Plain password storage!)
        const [result] = await connection.execute(
            'INSERT INTO users (email, name, password) VALUES (?, ?, ?)',
            [email, name, password]
        );
        res.status(201).json({ message: 'User registered successfully.', userId: result.insertId });
    } catch (error) {
        console.error('Error during sign-up:', error);
        res.status(500).json({ message: 'Server error during registration.', error: error.message });
    } finally {
        if (connection) connection.release();
    }
});

// --- User Management API Endpoints ---

// GET /api/users - Get all users
app.get('/api/users', async (req, res) => {
    let connection;
    try {
        connection = await pool.getConnection();
        
        // Check if role and created_at columns exist
        const [columns] = await connection.query(
            `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME IN ('role', 'created_at')`
        );
        
        const hasRole = columns.some(col => col.COLUMN_NAME === 'role');
        const hasCreatedAt = columns.some(col => col.COLUMN_NAME === 'created_at');
        
        let query = `SELECT id, name, email, ${hasRole ? 'role' : "'user' as role"}, ${hasCreatedAt ? 'created_at' : 'NOW() as created_at'}, 'active' as status FROM users WHERE deleted = 'notDeleted' ORDER BY id DESC`;
        
        const [rows] = await connection.execute(query);
        res.status(200).json(rows);
    } catch (error) {
        console.error('Error fetching users:', error);
        res.status(500).json({ message: 'Failed to retrieve users.', error: error.message });
    } finally {
        if (connection) connection.release();
    }
});

// POST /api/users - Create a new user
app.post('/api/users', async (req, res) => {
    const { name, email, password, role } = req.body;

    if (!name || !email || !password) {
        return res.status(400).json({ message: 'Name, email, and password are required.' });
    }

    const validRoles = ['admin', 'manager', 'user'];
    const userRole = validRoles.includes(role) ? role : 'user';

    let connection;
    try {
        connection = await pool.getConnection();
        
        // Check if email already exists
        const [existing] = await connection.execute('SELECT id FROM users WHERE email = ? AND deleted = "notDeleted"', [email]);
        if (existing.length > 0) {
            return res.status(400).json({ message: 'Email already exists.' });
        }

        // Check if role column exists
        const [columns] = await connection.query(
            `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'role'`
        );
        const hasRole = columns.length > 0;

        let insertQuery, insertValues;
        if (hasRole) {
            insertQuery = 'INSERT INTO users (name, email, password, role, deleted) VALUES (?, ?, ?, ?, "notDeleted")';
            insertValues = [name, email, password, userRole];
        } else {
            insertQuery = 'INSERT INTO users (name, email, password, deleted) VALUES (?, ?, ?, "notDeleted")';
            insertValues = [name, email, password];
        }

        const [result] = await connection.execute(insertQuery, insertValues);

        res.status(201).json({
            message: 'User created successfully.',
            userId: result.insertId,
            data: { name, email, role: userRole }
        });
    } catch (error) {
        console.error('Error creating user:', error);
        res.status(500).json({ message: 'Failed to create user.', error: error.message });
    } finally {
        if (connection) connection.release();
    }
});

// PUT /api/users/:id - Update a user
app.put('/api/users/:id', async (req, res) => {
    const { id } = req.params;
    const { name, email, role } = req.body;

    if (!name || !email) {
        return res.status(400).json({ message: 'Name and email are required.' });
    }

    const validRoles = ['admin', 'manager', 'user'];
    const userRole = validRoles.includes(role) ? role : 'user';

    let connection;
    try {
        connection = await pool.getConnection();
        
        // Check if email exists for other users
        const [existing] = await connection.execute('SELECT id FROM users WHERE email = ? AND id != ? AND deleted = "notDeleted"', [email, id]);
        if (existing.length > 0) {
            return res.status(400).json({ message: 'Email already exists for another user.' });
        }

        // Check if role column exists
        const [columns] = await connection.query(
            `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'role'`
        );
        const hasRole = columns.length > 0;

        let updateQuery, updateValues;
        if (hasRole) {
            updateQuery = 'UPDATE users SET name = ?, email = ?, role = ? WHERE id = ? AND deleted = "notDeleted"';
            updateValues = [name, email, userRole, id];
        } else {
            updateQuery = 'UPDATE users SET name = ?, email = ? WHERE id = ? AND deleted = "notDeleted"';
            updateValues = [name, email, id];
        }

        const [result] = await connection.execute(updateQuery, updateValues);

        if (result.affectedRows === 0) {
            return res.status(404).json({ message: 'User not found.' });
        }

        res.status(200).json({ message: 'User updated successfully.' });
    } catch (error) {
        console.error('Error updating user:', error);
        res.status(500).json({ message: 'Failed to update user.', error: error.message });
    } finally {
        if (connection) connection.release();
    }
});

// DELETE /api/users/:id - Delete a user
app.delete('/api/users/:id', async (req, res) => {
    const { id } = req.params;

    let connection;
    try {
        connection = await pool.getConnection();
        // Soft delete by setting deleted flag
        const [result] = await connection.execute('UPDATE users SET deleted = "deleted" WHERE id = ? AND deleted = "notDeleted"', [id]);

        if (result.affectedRows === 0) {
            return res.status(404).json({ message: 'User not found.' });
        }

        res.status(200).json({ message: 'User deleted successfully.' });
    } catch (error) {
        console.error('Error deleting user:', error);
        res.status(500).json({ message: 'Failed to delete user.', error: error.message });
    } finally {
        if (connection) connection.release();
    }
});

// Basic route for testing server status
app.get('/', (req, res) => {
    res.send('SIMS Backend is running!');
});

// Start the server
app.listen(port, () => {
    console.log(`SIMS Backend listening at http://localhost:${port}`);
});

// Handle graceful shutdown
process.on('SIGINT', async () => {
    console.log('Shutting down server...');
    if (pool) {
        await pool.end(); // Close the connection pool
        console.log('MySQL connection pool closed.');
    }
    process.exit(0);
});
