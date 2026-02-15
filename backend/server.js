const express = require('express');
const mysql = require('mysql2');
const cors = require('cors');
require('dotenv').config();

const app = express();

// Middleware
app.use(cors());
app.use(express.json({ limit: '50mb' })); // Important pour les fichiers Base64

// Database connection avec .env
const db = mysql.createPool({
    host: process.env.DB_HOST,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
}).promise();

// Helper function for initials
const getInitials = (fullName) => {
    return fullName.split(' ').map(n => n[0]).join('').toUpperCase().substring(0, 2);
};

// ============= LOGIN =============
app.post('/api/auth/login', async (req, res) => {
    try {
        const { fullName, email } = req.body;
        
        if (!fullName || !email) {
            return res.status(400).json({ success: false, message: 'Name and email required' });
        }

        const initials = getInitials(fullName);

        // Check if user exists
        const [existingUsers] = await db.query('SELECT * FROM users WHERE email = ?', [email]);
        
        let userId;
        if (existingUsers.length > 0) {
            // Update existing user
            await db.query(
                'UPDATE users SET full_name = ?, initials = ?, last_login = NOW() WHERE email = ?',
                [fullName, initials, email]
            );
            userId = existingUsers[0].id;
        } else {
            // Insert new user
            const [result] = await db.query(
                'INSERT INTO users (full_name, email, initials, last_login) VALUES (?, ?, ?, NOW())',
                [fullName, email, initials]
            );
            userId = result.insertId;
        }

        const [users] = await db.query('SELECT id, full_name, email, initials FROM users WHERE id = ?', [userId]);

        //methode pour envoyer la reponse du backend au frontend
        res.json({ 
            success: true, 
            data: {
                id: users[0].id,
                fullName: users[0].full_name,
                email: users[0].email,
                initials: users[0].initials
            }
        });

    } catch (error) {
        console.error('Login error:', error);
        res.status(500).json({ success: false, message: error.message });
    }
});

// ============= SUBJECTS =============

// GET all subjects
app.get('/api/subjects', async (req, res) => {
    try {
        const userId = req.headers['user-id'];
        if (!userId) return res.status(400).json({ success: false, message: 'user-id required' });

        const [subjects] = await db.query(`
            SELECT s.*, u.full_name as created_by_name 
            FROM subjects s
            LEFT JOIN users u ON s.created_by = u.id
            ORDER BY s.name
        `);
        
        res.json({ success: true, data: subjects });

    } catch (error) {
        console.error('Error fetching subjects:', error);
        res.status(500).json({ success: false, message: error.message });
    }
});

// POST new subject
app.post('/api/subjects', async (req, res) => {
    try {
        const { name, code, description, color, userId } = req.body;
        
        if (!name || !code) {
            return res.status(400).json({ success: false, message: 'Name and code required' });
        }

        const [result] = await db.query(
            `INSERT INTO subjects (name, code, description, color, created_by) 
             VALUES (?, ?, ?, ?, ?)`,
            [name, code, description || '', color || 'color-1', userId || null]
        );

        const [newSubject] = await db.query(
            `SELECT s.*, u.full_name as created_by_name
             FROM subjects s
             LEFT JOIN users u ON s.created_by = u.id
             WHERE s.id = ?`,
            [result.insertId]
        );

        res.status(201).json({ success: true, data: newSubject[0] });

    } catch (error) {
        console.error('Error adding subject:', error);
        res.status(500).json({ success: false, message: error.message });
    }
});

// ============= RESOURCES =============

// GET all resources
app.get('/api/resources', async (req, res) => {
    try {
        const userId = req.headers['user-id'];
        if (!userId) return res.status(400).json({ success: false, message: 'user-id required' });

        const [resources] = await db.query(`
            SELECT 
                r.id, r.title, r.type, r.file_name, r.file_size, 
                r.description, r.created_at,
                s.name as subject_name,
                u.full_name as created_by_name,
                -- Ne pas envoyer le contenu Base64 dans la liste (trop lourd)
                NULL as file_content
            FROM resources r
            JOIN subjects s ON r.subject_id = s.id
            LEFT JOIN users u ON r.created_by = u.id
            ORDER BY r.created_at DESC
        `);
        
        res.json({ success: true, data: resources });

    } catch (error) {
        console.error('Error fetching resources:', error);
        res.status(500).json({ success: false, message: error.message });
    }
});

// GET single resource with file content
app.get('/api/resources/:id', async (req, res) => {
    try {
        const resourceId = req.params.id;

        const [resources] = await db.query(`
            SELECT 
                r.*, 
                s.name as subject_name,
                u.full_name as created_by_name
            FROM resources r
            JOIN subjects s ON r.subject_id = s.id
            LEFT JOIN users u ON r.created_by = u.id
            WHERE r.id = ?
        `, [resourceId]);

        if (resources.length === 0) {
            return res.status(404).json({ success: false, message: 'Resource not found' });
        }

        res.json({ success: true, data: resources[0] });

    } catch (error) {
        console.error('Error fetching resource:', error);
        res.status(500).json({ success: false, message: error.message });
    }
});

// POST new resource with Base64 file
app.post('/api/resources', async (req, res) => {
    try {
        const { subjectId, title, type, description, userId, file } = req.body;
        
        console.log('Received upload request:', { subjectId, title, type, userId });

        if (!subjectId || !title) {
            return res.status(400).json({ success: false, message: 'Subject and title required' });
        }

        if (!file) {
            return res.status(400).json({ success: false, message: 'File required' });
        }

        // file contient: { name, type, size, content (Base64), dataURL }
        const fileContent = file.content || file.dataURL;
        const fileName = file.name;
        const fileSize = file.size < 1024 * 1024 
            ? Math.round(file.size / 1024) + " KB"
            : (file.size / (1024 * 1024)).toFixed(1) + " MB";

        // Save to database with file content as Base64
        const [result] = await db.query(
            `INSERT INTO resources 
             (subject_id, title, type, file_name, file_size, file_content, description, created_by) 
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
            [subjectId, title, type || 'PDF', fileName, fileSize, fileContent, description || '', userId || null]
        );

        // Get the newly created resource (without file content for response)
        const [newResource] = await db.query(`
            SELECT 
                r.id, r.title, r.type, r.file_name, r.file_size, 
                r.description, r.created_at,
                s.name as subject_name,
                u.full_name as created_by_name
            FROM resources r
            JOIN subjects s ON r.subject_id = s.id
            LEFT JOIN users u ON r.created_by = u.id
            WHERE r.id = ?
        `, [result.insertId]);

        console.log('Resource saved successfully:', newResource[0]);

        res.status(201).json({ success: true, data: newResource[0] });

    } catch (error) {
        console.error('Error adding resource:', error);
        res.status(500).json({ success: false, message: error.message });
    }
});

// GET /api/resources/:id/view - View file
app.get('/api/resources/:id/view', async (req, res) => {
    try {
        const resourceId = req.params.id;

        // Get resource info from database
        const [resources] = await db.query(
            'SELECT * FROM resources WHERE id = ?',
            [resourceId]
        );

        if (resources.length === 0) {
            return res.status(404).json({ success: false, message: 'Resource not found' });
        }

        const resource = resources[0];
        
        // Check if file_content exists
        if (!resource.file_content) {
            return res.status(404).json({ success: false, message: 'File content not found in database' });
        }

        // Extract Base64 content
        let base64Data = resource.file_content;
        
        // Handle data URLs
        if (base64Data.includes('base64,')) {
            base64Data = base64Data.split('base64,')[1];
        }

        // Convert Base64 to buffer
        const fileBuffer = Buffer.from(base64Data, 'base64');

        // Set appropriate content type
        const ext = resource.file_name.split('.').pop().toLowerCase();
        let contentType = 'application/octet-stream';
        
        const contentTypes = {
            'pdf': 'application/pdf',
            'mp4': 'video/mp4',
            'webm': 'video/webm',
            'ogg': 'video/ogg',
            'jpg': 'image/jpeg',
            'jpeg': 'image/jpeg',
            'png': 'image/png',
            'gif': 'image/gif',
            'mp3': 'audio/mpeg',
            'txt': 'text/plain',
            'doc': 'application/msword',
            'docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
        };

        if (contentTypes[ext]) {
            contentType = contentTypes[ext];
        }

        // Send file
        res.writeHead(200, {
            'Content-Type': contentType,
            'Content-Length': fileBuffer.length,
            'Content-Disposition': 'inline'
        });
        
        res.end(fileBuffer);

    } catch (error) {
        console.error('Error viewing file:', error);
        res.status(500).json({ success: false, message: error.message });
    }
});

// GET /api/resources/:id/download - Download file
app.get('/api/resources/:id/download', async (req, res) => {
    try {
        const resourceId = req.params.id;

        // Get resource info from database
        const [resources] = await db.query(
            'SELECT * FROM resources WHERE id = ?',
            [resourceId]
        );

        if (resources.length === 0) {
            return res.status(404).json({ success: false, message: 'Resource not found' });
        }

        const resource = resources[0];
        
        // Check if file_content exists
        if (!resource.file_content) {
            return res.status(404).json({ success: false, message: 'File content not found in database' });
        }

        // Extract Base64 content
        let base64Data = resource.file_content;
        
        // Handle data URLs
        if (base64Data.includes('base64,')) {
            base64Data = base64Data.split('base64,')[1];
        }

        // Convert Base64 to buffer
        const fileBuffer = Buffer.from(base64Data, 'base64');

        // Send file as download
        res.setHeader('Content-Type', 'application/octet-stream');
        res.setHeader('Content-Disposition', `attachment; filename="${resource.file_name}"`);
        res.setHeader('Content-Length', fileBuffer.length);
        
        res.end(fileBuffer);

    } catch (error) {
        console.error('Error downloading file:', error);
        res.status(500).json({ success: false, message: error.message });
    }
});

// Setup endpoint to add file_content column if it doesn't exist
app.get('/api/setup', async (req, res) => {
    try {
        // Check if file_content column exists
        const [columns] = await db.query('SHOW COLUMNS FROM resources LIKE "file_content"');
        
        if (columns.length === 0) {
            // Add file_content column (LONGTEXT for Base64)
            await db.query('ALTER TABLE resources ADD COLUMN file_content LONGTEXT AFTER file_size');
            res.json({ success: true, message: 'Database updated: added file_content column' });
        } else {
            res.json({ success: true, message: 'Database already up to date' });
        }
    } catch (error) {
        console.error('Setup error:', error);
        res.status(500).json({ success: false, message: error.message });
    }
});

// Test endpoint
app.get('/api/test', (req, res) => {
    res.json({ 
        success: true, 
        message: 'Server is running with Base64 file storage',
        database: process.env.DB_NAME
    });
});

// ============= START SERVER =============
const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
    console.log(`🚀 Server running on port ${PORT}`);
    console.log(`📦 Database: ${process.env.DB_NAME}`);
    console.log(`💾 Files stored as Base64 in database`);
});