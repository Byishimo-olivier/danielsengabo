// app.js
// This file sets up an Express.js backend for the SIMS database.
// It provides API endpoints for CRUD operations on Spare_Part and Read operations for Stock_In/Stock_Out.

// Import necessary modules
const cors = require('cors');
const express = require('express');
const mongoose = require('mongoose');
require('dotenv').config();

// Initialize the Express application
const app = express();
const port = process.env.PORT || 5050; // Define the port, default to 3000

// Middleware to parse JSON request bodies
app.use(cors());
app.use(express.json());

// MongoDB Connection
mongoose.connect(process.env.DB_URL)
    .then(() => {
        console.log('MongoDB connected successfully.');
    })
    .catch((error) => {
        console.error('MongoDB connection failed:', error);
        process.exit(1);
    });

// Define MongoDB Schemas
const productSchema = new mongoose.Schema({
    Name: String,
    Category: String,
    manufacturer_id: String,
    Quantity: { type: Number, default: 0 },
    buying_price: Number,
    selling_price: Number,
    lowstock_threshold: { type: Number, default: 5 },
    deleted: { type: String, default: 'notDeleted' },
    createdAt: { type: Date, default: Date.now }
});

const stockInSchema = new mongoose.Schema({
    PartID: String,
    StockInQuantity: Number,
    buying_price: Number,
    StockInDate: Date,
    createdAt: { type: Date, default: Date.now }
});

const stockOutSchema = new mongoose.Schema({
    PartID: String,
    StockOutQuantity: Number,
    selling_price: Number,
    StockOutDate: Date,
    createdAt: { type: Date, default: Date.now }
});

const alertSchema = new mongoose.Schema({
    PartID: String,
    type: { type: String, enum: ['LOW_STOCK'], default: 'LOW_STOCK' },
    level: { type: String, enum: ['warning', 'critical'] },
    message: String,
    quantity: Number,
    threshold: Number,
    status: { type: String, enum: ['open', 'resolved'], default: 'open' },
    createdAt: { type: Date, default: Date.now },
    resolvedAt: Date
});

const categorySchema = new mongoose.Schema({
    name: String,
    deleted: { type: String, default: 'notDeleted' },
    createdAt: { type: Date, default: Date.now }
});

const manufacturerSchema = new mongoose.Schema({
    name: String,
    location: String,
    description: String,
    deleted: { type: String, default: 'notDeleted' },
    createdAt: { type: Date, default: Date.now }
});

const userSchema = new mongoose.Schema({
    name: String,
    email: { type: String, unique: true },
    password: String,
    role: { type: String, enum: ['admin', 'manager', 'user'], default: 'user' },
    deleted: { type: String, default: 'notDeleted' },
    createdAt: { type: Date, default: Date.now }
});

const Product = mongoose.model('Product', productSchema);
const StockIn = mongoose.model('StockIn', stockInSchema);
const StockOut = mongoose.model('StockOut', stockOutSchema);
const Alert = mongoose.model('Alert', alertSchema);
const Category = mongoose.model('Category', categorySchema);
const Manufacturer = mongoose.model('Manufacturer', manufacturerSchema);
const User = mongoose.model('User', userSchema);

// --- Categories API ---
app.post('/api/categories', async (req, res) => {
    try {
        const { name } = req.body;
        if (!name) return res.status(400).json({ message: 'Category name is required.' });
        
        const category = await Category.create({ name });
        res.status(201).json({ message: 'Category added successfully!', id: category._id });
    } catch (error) {
        res.status(500).json({ message: 'Failed to add category.', error: error.message });
    }
});

// --- Low Stock API ---
app.get('/api/low_stock', async (req, res) => {
    try {
        const products = await Product.find({
            deleted: 'notDeleted',
            $expr: { $lte: ['$Quantity', '$lowstock_threshold'] }
        });
        res.status(200).json(products);
    } catch (error) {
        res.status(500).json({ message: 'Failed to retrieve low stock products.', error: error.message });
    }
});

// ...existing code...
app.listen(port, () => {
    console.log(`SIMS Backend listening at http://localhost:${port}`);
});

app.get('/api/categories', async (req, res) => {
    try {
        const categories = await Category.find({ deleted: 'notDeleted' }).sort({ name: 1 });
        res.status(200).json(categories);
    } catch (error) {
        res.status(500).json({ message: 'Failed to retrieve categories.', error: error.message });
    }
});

app.delete('/api/categories/:id', async (req, res) => {
    try {
        const result = await Category.updateOne({ _id: req.params.id }, { deleted: 'deleted' });
        if (result.matchedCount === 0) return res.status(404).json({ message: 'Category not found.' });
        res.status(200).json({ message: 'Category deleted successfully.' });
    } catch (error) {
        res.status(500).json({ message: 'Failed to delete category.', error: error.message });
    }
});

// --- Manufacturers API ---
app.post('/api/manufacturers', async (req, res) => {
    try {
        const { name, location, description } = req.body;
        if (!name || !location) return res.status(400).json({ message: 'Name and location are required.' });
        
        const manufacturer = await Manufacturer.create({ name, location, description });
        res.status(201).json({ message: 'Manufacturer added successfully!', id: manufacturer._id });
    } catch (error) {
        res.status(500).json({ message: 'Failed to add manufacturer.', error: error.message });
    }
});

app.get('/api/manufacturers', async (req, res) => {
    try {
        const manufacturers = await Manufacturer.find({ deleted: 'notDeleted' }).sort({ name: 1 });
        res.status(200).json(manufacturers);
    } catch (error) {
        res.status(500).json({ message: 'Failed to retrieve manufacturers.', error: error.message });
    }
});

app.delete('/api/manufacturers/:id', async (req, res) => {
    try {
        const result = await Manufacturer.updateOne({ _id: req.params.id }, { deleted: 'deleted' });
        if (result.matchedCount === 0) return res.status(404).json({ message: 'Manufacturer not found.' });
        res.status(200).json({ message: 'Manufacturer deleted successfully.' });
    } catch (error) {
        res.status(500).json({ message: 'Failed to delete manufacturer.', error: error.message });
    }
});

// --- Spare Parts API ---
app.post('/api/spare_parts', async (req, res) => {
    try {
        const { Name, Category, Manufacturer, Quantity, buying_price, selling_price, lowstock_threshold } = req.body;
        if (!Name || Quantity === undefined) return res.status(400).json({ message: 'Name and Quantity are required.' });
        if (Quantity < 0) return res.status(400).json({ message: 'Quantity cannot be negative.' });
        
        const product = await Product.create({
            Name,
            Category,
            manufacturer_id: Manufacturer,
            Quantity,
            buying_price,
            selling_price,
            lowstock_threshold: lowstock_threshold || 5
        });
        res.status(201).json({ message: 'Product added successfully.', productId: product._id });
    } catch (error) {
        res.status(500).json({ message: 'Failed to add product.', error: error.message });
    }
});

app.get('/api/spare_parts', async (req, res) => {
    try {
        const products = await Product.find({ deleted: 'notDeleted' });
        res.status(200).json(products);
    } catch (error) {
        res.status(500).json({ message: 'Failed to retrieve products.', error: error.message });
    }
});

app.get('/api/spare_parts/:id', async (req, res) => {
    try {
        const product = await Product.findOne({ _id: req.params.id, deleted: 'notDeleted' });
        if (!product) return res.status(404).json({ message: 'Product not found.' });
        res.status(200).json(product);
    } catch (error) {
        res.status(500).json({ message: 'Failed to retrieve product.', error: error.message });
    }
});

app.put('/api/spare_parts/:id', async (req, res) => {
    try {
        const { Name, Category, Manufacturer, Quantity, buying_price, selling_price, lowstock_threshold } = req.body;
        const updates = {};
        if (Name) updates.Name = Name;
        if (Category) updates.Category = Category;
        if (Manufacturer) updates.manufacturer_id = Manufacturer;
        if (Quantity !== undefined) updates.Quantity = Quantity;
        if (buying_price !== undefined) updates.buying_price = buying_price;
        if (selling_price !== undefined) updates.selling_price = selling_price;
        if (lowstock_threshold !== undefined) updates.lowstock_threshold = lowstock_threshold;
        
        const result = await Product.updateOne({ _id: req.params.id }, updates);
        if (result.matchedCount === 0) return res.status(404).json({ message: 'Product not found.' });
        res.status(200).json({ message: 'Product updated successfully.' });
    } catch (error) {
        res.status(500).json({ message: 'Failed to update product.', error: error.message });
    }
});

app.delete('/api/spare_parts/:id', async (req, res) => {
    try {
        const result = await Product.updateOne({ _id: req.params.id }, { deleted: 'deleted' });
        if (result.matchedCount === 0) return res.status(404).json({ message: 'Product not found.' });
        res.status(200).json({ message: 'Product deleted successfully.' });
    } catch (error) {
        res.status(500).json({ message: 'Failed to delete product.', error: error.message });
    }
});

// --- Stock In API ---
app.post('/api/stock_in', async (req, res) => {
    try {
        const { PartID, StockInQuantity, buying_price, StockInDate } = req.body;
        if (!PartID || StockInQuantity === undefined || !StockInDate) return res.status(400).json({ message: 'PartID, StockInQuantity, and StockInDate are required.' });
        if (StockInQuantity <= 0) return res.status(400).json({ message: 'StockInQuantity must be positive.' });
        
        await StockIn.create({ PartID, StockInQuantity, buying_price, StockInDate });
        await Product.updateOne({ _id: PartID }, { $inc: { Quantity: StockInQuantity } });
        
        res.status(201).json({ message: 'Stock In recorded successfully.' });
    } catch (error) {
        res.status(500).json({ message: 'Failed to record stock in.', error: error.message });
    }
});

app.get('/api/stock_in', async (req, res) => {
    try {
        const records = await StockIn.find();
        res.status(200).json(records);
    } catch (error) {
        res.status(500).json({ message: 'Failed to retrieve stock in records.', error: error.message });
    }
});

app.get('/api/stock_in/:id', async (req, res) => {
    try {
        const record = await StockIn.findById(req.params.id);
        if (!record) return res.status(404).json({ message: 'Stock In record not found.' });
        res.status(200).json(record);
    } catch (error) {
        res.status(500).json({ message: 'Failed to retrieve stock in record.', error: error.message });
    }
});

// --- Stock Out API ---
app.post('/api/stock_out', async (req, res) => {
    try {
        const { PartID, StockOutQuantity, selling_price, StockOutDate } = req.body;
        if (!PartID || StockOutQuantity === undefined || selling_price === undefined || !StockOutDate) return res.status(400).json({ message: 'All fields are required.' });
        if (StockOutQuantity <= 0 || selling_price < 0) return res.status(400).json({ message: 'Invalid quantities.' });
        
        const product = await Product.findById(PartID);
        if (!product) return res.status(404).json({ message: 'Product not found.' });
        if (product.Quantity < StockOutQuantity) return res.status(400).json({ message: `Insufficient quantity. Available: ${product.Quantity}` });
        
        await StockOut.create({ PartID, StockOutQuantity, selling_price, StockOutDate });
        await Product.updateOne({ _id: PartID }, { $inc: { Quantity: -StockOutQuantity } });
        
        res.status(201).json({ message: 'Stock Out recorded successfully.' });
    } catch (error) {
        res.status(500).json({ message: 'Failed to record stock out.', error: error.message });
    }
});

app.get('/api/stock_out', async (req, res) => {
    try {
        const records = await StockOut.find();
        res.status(200).json(records);
    } catch (error) {
        res.status(500).json({ message: 'Failed to retrieve stock out records.', error: error.message });
    }
});

app.get('/api/stock_out/:id', async (req, res) => {
    try {
        const record = await StockOut.findById(req.params.id);
        if (!record) return res.status(404).json({ message: 'Stock Out record not found.' });
        res.status(200).json(record);
    } catch (error) {
        res.status(500).json({ message: 'Failed to retrieve stock out record.', error: error.message });
    }
});

// --- Alerts API ---
app.get('/api/alerts', async (req, res) => {
    try {
        const { status } = req.query;
        const filter = status ? { status } : {};
        const alerts = await Alert.find(filter).sort({ createdAt: -1 });
        res.status(200).json(alerts);
    } catch (error) {
        res.status(500).json({ message: 'Failed to retrieve alerts.', error: error.message });
    }
});

app.get('/api/alerts/count', async (req, res) => {
    try {
        const count = await Alert.countDocuments({ status: 'open' });
        res.status(200).json({ count });
    } catch (error) {
        res.status(500).json({ message: 'Failed to count alerts.', error: error.message });
    }
});

app.post('/api/alerts/resolve/:id', async (req, res) => {
    try {
        const result = await Alert.updateOne({ _id: req.params.id }, { status: 'resolved', resolvedAt: new Date() });
        if (result.matchedCount === 0) return res.status(404).json({ message: 'Alert not found.' });
        res.status(200).json({ message: 'Alert resolved.' });
    } catch (error) {
        res.status(500).json({ message: 'Failed to resolve alert.', error: error.message });
    }
});

// --- Users API ---
app.post('/api/login', async (req, res) => {
    try {
        const { email, password } = req.body;
        if (!email || !password) return res.status(400).json({ message: 'Email and password are required.' });
        
        const user = await User.findOne({ email, deleted: 'notDeleted' });
        if (!user || user.password !== password) return res.status(401).json({ message: 'Invalid credentials.' });
        
        res.status(200).json({ message: 'Login successful', user: { id: user._id, email: user.email } });
    } catch (error) {
        res.status(500).json({ message: 'Server error during login.', error: error.message });
    }
});

app.post('/api/sign-up', async (req, res) => {
    try {
        const { email, name, password } = req.body;
        if (!email || !password) return res.status(400).json({ message: 'Email and password are required.' });
        
        const existing = await User.findOne({ email });
        if (existing) return res.status(409).json({ message: 'User already exists.' });
        
        const user = await User.create({ email, name, password });
        res.status(201).json({ message: 'User registered successfully.', userId: user._id });
    } catch (error) {
        res.status(500).json({ message: 'Server error during registration.', error: error.message });
    }
});

app.get('/api/users', async (req, res) => {
    try {
        const users = await User.find({ deleted: 'notDeleted' }).select('-password').sort({ _id: -1 });
        res.status(200).json(users);
    } catch (error) {
        res.status(500).json({ message: 'Failed to retrieve users.', error: error.message });
    }
});

app.post('/api/users', async (req, res) => {
    try {
        const { name, email, password, role } = req.body;
        if (!name || !email || !password) return res.status(400).json({ message: 'Name, email, and password are required.' });
        
        const existing = await User.findOne({ email });
        if (existing) return res.status(400).json({ message: 'Email already exists.' });
        
        const user = await User.create({ name, email, password, role: role || 'user' });
        res.status(201).json({ message: 'User created successfully.', userId: user._id });
    } catch (error) {
        res.status(500).json({ message: 'Failed to create user.', error: error.message });
    }
});

app.put('/api/users/:id', async (req, res) => {
    try {
        const { name, email, role } = req.body;
        if (!name || !email) return res.status(400).json({ message: 'Name and email are required.' });
        
        const result = await User.updateOne({ _id: req.params.id }, { name, email, role });
        if (result.matchedCount === 0) return res.status(404).json({ message: 'User not found.' });
        res.status(200).json({ message: 'User updated successfully.' });
    } catch (error) {
        res.status(500).json({ message: 'Failed to update user.', error: error.message });
    }
});

app.delete('/api/users/:id', async (req, res) => {
    try {
        const result = await User.updateOne({ _id: req.params.id }, { deleted: 'deleted' });
        if (result.matchedCount === 0) return res.status(404).json({ message: 'User not found.' });
        res.status(200).json({ message: 'User deleted successfully.' });
    } catch (error) {
        res.status(500).json({ message: 'Failed to delete user.', error: error.message });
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
    await mongoose.connection.close();
    process.exit(0);
});
