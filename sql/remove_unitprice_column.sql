-- SQL script to remove the UnitPrice column from the products table
-- This script should be run on your MySQL database after the application changes

-- Remove the UnitPrice column from the products table
ALTER TABLE products 
DROP COLUMN UnitPrice;

-- Show the updated table structure
DESCRIBE products;
