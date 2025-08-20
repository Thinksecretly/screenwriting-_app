const express = require('express');
const cors = require('cors');
const bodyParser = require('body-parser');
const fs = require('fs');
const path = require('path');
const pdf = require('pdf-parse'); // Import pdf-parse
const multer = require('multer'); // Import multer
const http = require('http'); // Import http module
const { Server } = require('socket.io'); // Import Server from socket.io

const app = express();
const server = http.createServer(app); // Create HTTP server
const io = new Server(server, {
    cors: {
        origin: '*', // Allow all origins for WebSocket
        methods: ['GET', 'POST']
    }
});
const PORT = 3001; // Using a different port than the frontend (Vite's default is 5173)

// Middleware
app.use(cors()); // Enable CORS for all origins
app.use(bodyParser.json()); // Parse JSON request bodies

// Configure Multer for file uploads
const UPLOADS_DIR = path.join(__dirname, 'uploads');
if (!fs.existsSync(UPLOADS_DIR)) {
    fs.mkdirSync(UPLOADS_DIR);
}
const upload = multer({ dest: UPLOADS_DIR }); // Temporary directory for uploads

// Directory to store screenplay files
const DATA_DIR = path.join(__dirname, 'data');
const PROJECTS_FILE = path.join(DATA_DIR, 'projects.json');

// Ensure data directories exist
if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR);
}
const DOCUMENTS_DIR = path.join(DATA_DIR, 'documents');
if (!fs.existsSync(DOCUMENTS_DIR)) {
    fs.mkdirSync(DOCUMENTS_DIR);
}

// Initialize projects file if it doesn't exist
if (!fs.existsSync(PROJECTS_FILE)) {
    fs.writeFileSync(PROJECTS_FILE, JSON.stringify([]));
}

// Helper to read projects
const readProjects = () => {
    const data = fs.readFileSync(PROJECTS_FILE, 'utf8');
    return JSON.parse(data);
};

// Helper to write projects
const writeProjects = (projects) => {
    fs.writeFileSync(PROJECTS_FILE, JSON.stringify(projects, null, 2));
};

// API to get all projects
app.get('/projects', (req, res) => {
    try {
        const projects = readProjects();
        res.status(200).json(projects);
    } catch (error) {
        console.error('Error getting projects:', error);
        res.status(500).json({ message: 'Failed to retrieve projects.' });
    }
});

// API to create a new project
app.post('/projects', (req, res) => {
    const { name } = req.body;
    if (!name) {
        return res.status(400).json({ message: 'Project name is required.' });
    }
    const projects = readProjects();
    const newProject = {
        id: `proj-${Date.now()}`,
        name,
        documents: [],
        createdAt: new Date().toISOString(),
    };
    projects.push(newProject);
    writeProjects(projects);

    // Create project-specific document directory
    const projectDocDir = path.join(DOCUMENTS_DIR, newProject.id);
    if (!fs.existsSync(projectDocDir)) {
        fs.mkdirSync(projectDocDir);
    }

    io.emit('projectCreated', newProject); // Emit event
    res.status(201).json(newProject);
});

// API to upload and parse PDF, then create a new document
app.post('/upload-pdf/:projectId', upload.single('pdfFile'), async (req, res) => {
    const { projectId } = req.params;
    const projects = readProjects();
    const projectIndex = projects.findIndex(p => p.id === projectId);

    if (projectIndex === -1) {
        return res.status(404).json({ message: 'Project not found.' });
    }

    if (!req.file) {
        return res.status(400).json({ message: 'No PDF file uploaded.' });
    }

    try {
        const dataBuffer = fs.readFileSync(req.file.path);
        const data = await pdf(dataBuffer);
        const extractedText = data.text;

        // Convert extracted text to TipTap JSON format (basic paragraphs)
        const tiptapContent = {
            type: 'doc',
            content: extractedText.split('\n')
                .map(line => line.trim()) // Trim each line
                .filter(line => line.length > 0) // Filter out empty lines
                .map(line => ({
                    type: 'paragraph',
                    content: [{ type: 'text', text: line }],
                })),
        };

        const docName = req.file.originalname.replace(/\.pdf$/i, ''); // Use filename as doc name
        const newDocumentId = `doc-${Date.now()}`;
        const documentFilePath = path.join(DOCUMENTS_DIR, projectId, `${newDocumentId}.json`);

        const initialContent = {
            id: newDocumentId,
            projectId,
            name: docName,
            content: tiptapContent,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
        };

        fs.writeFileSync(documentFilePath, JSON.stringify(initialContent, null, 2));

        projects[projectIndex].documents.push(newDocumentId);
        writeProjects(projects);

        // Clean up the uploaded file
        fs.unlinkSync(req.file.path);

        const newDocMetadata = { id: newDocumentId, name: docName, projectId, createdAt: initialContent.createdAt, updatedAt: initialContent.updatedAt };
        io.emit('documentCreated', newDocMetadata); // Emit event
        res.status(201).json(newDocMetadata);

    } catch (error) {
        console.error('Error processing PDF:', error);
        // Clean up the uploaded file even if there's an error
        if (req.file && fs.existsSync(req.file.path)) {
            fs.unlinkSync(req.file.path);
        }
        res.status(500).json({ message: 'Failed to process PDF and create document.' });
    }
});

// API to get documents for a specific project
app.get('/projects/:projectId/documents', (req, res) => {
    const { projectId } = req.params;
    const projects = readProjects();
    const project = projects.find(p => p.id === projectId);

    if (!project) {
        return res.status(404).json({ message: 'Project not found.' });
    }

    // Read document metadata from project object
    const documents = project.documents.map(docId => {
        const docPath = path.join(DOCUMENTS_DIR, projectId, `${docId}.json`);
        if (fs.existsSync(docPath)) {
            const docContent = JSON.parse(fs.readFileSync(docPath, 'utf8'));
            return { id: docId, name: docContent.name, projectId: projectId, createdAt: docContent.createdAt, updatedAt: docContent.updatedAt };
        }
        return null;
    }).filter(Boolean); // Filter out nulls if files are missing

    res.status(200).json(documents);
});

// API to create a new document within a project
app.post('/projects/:projectId/documents', (req, res) => {
    const { projectId } = req.params;
    const { name, content } = req.body; // content is optional for new doc
    if (!name) {
        return res.status(400).json({ message: 'Document name is required.' });
    }

    const projects = readProjects();
    const projectIndex = projects.findIndex(p => p.id === projectId);

    if (projectIndex === -1) {
        return res.status(404).json({ message: 'Project not found.' });
    }

    const newDocumentId = `doc-${Date.now()}`;
    const documentFilePath = path.join(DOCUMENTS_DIR, projectId, `${newDocumentId}.json`);
    const initialContent = {
        id: newDocumentId,
        projectId,
        name,
        content: content || { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Start writing your screenplay here...' }] }] },
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
    };

    fs.writeFileSync(documentFilePath, JSON.stringify(initialContent, null, 2));

    projects[projectIndex].documents.push(newDocumentId);
    writeProjects(projects);

    const newDocMetadata = { id: newDocumentId, name, projectId, createdAt: initialContent.createdAt, updatedAt: initialContent.updatedAt };
    io.emit('documentCreated', newDocMetadata); // Emit event
    res.status(201).json(newDocMetadata);
});

// API to save a specific document
app.post('/documents/:documentId/save', (req, res) => {
    const { documentId } = req.params;
    const { content } = req.body;
    if (!content) {
        return res.status(400).json({ message: 'Content is required.' });
    }

    const projects = readProjects();
    let foundDocument = null;
    let projectId = null;

    // Find the project and document
    for (const project of projects) {
        if (project.documents.includes(documentId)) {
            foundDocument = project.documents.find(doc => doc === documentId);
            projectId = project.id;
            break;
        }
    }

    if (!foundDocument || !projectId) {
        return res.status(404).json({ message: 'Document not found.' });
    }

    const documentFilePath = path.join(DOCUMENTS_DIR, projectId, `${documentId}.json`);

    if (!fs.existsSync(documentFilePath)) {
        return res.status(404).json({ message: 'Document file not found.' });
    }

    const existingDoc = JSON.parse(fs.readFileSync(documentFilePath, 'utf8'));
    existingDoc.content = content;
    existingDoc.updatedAt = new Date().toISOString();

    fs.writeFileSync(documentFilePath, JSON.stringify(existingDoc, null, 2));
    io.emit('documentUpdated', { id: documentId, projectId: projectId, updatedAt: existingDoc.updatedAt }); // Emit event
    res.status(200).json({ message: 'Document saved successfully.' });
});

// API to load a specific document
app.get('/documents/:documentId/load', (req, res) => {
    const { documentId } = req.params;

    const projects = readProjects();
    let projectId = null;

    // Find the project that contains this document
    for (const project of projects) {
        if (project.documents.includes(documentId)) {
            projectId = project.id;
            break;
        }
    }

    if (!projectId) {
        return res.status(404).json({ message: 'Document not found.' });
    }

    const documentFilePath = path.join(DOCUMENTS_DIR, projectId, `${documentId}.json`);

    fs.readFile(documentFilePath, 'utf8', (err, data) => {
        if (err) {
            if (err.code === 'ENOENT') {
                return res.status(404).json({ message: 'Document file not found.' });
            }
            console.error('Error loading document:', err);
            return res.status(500).json({ message: 'Failed to load document.' });
        }
        const doc = JSON.parse(data);
        res.status(200).json({ content: doc.content, name: doc.name, projectId: doc.projectId });
    });
});

// API to delete a specific document
app.delete('/projects/:projectId/documents/:documentId', (req, res) => {
    const { projectId, documentId } = req.params;
    const projects = readProjects();
    const projectIndex = projects.findIndex(p => p.id === projectId);

    if (projectIndex === -1) {
        return res.status(404).json({ message: 'Project not found.' });
    }

    const documentFilePath = path.join(DOCUMENTS_DIR, projectId, `${documentId}.json`);

    if (!fs.existsSync(documentFilePath)) {
        return res.status(404).json({ message: 'Document file not found.' });
    }

    try {
        fs.unlinkSync(documentFilePath); // Delete the document file

        // Remove document from project's documents array
        projects[projectIndex].documents = projects[projectIndex].documents.filter(docId => docId !== documentId);
        writeProjects(projects);

        io.emit('documentDeleted', { projectId, documentId }); // Emit event
        res.status(200).json({ message: 'Document deleted successfully.' });
    } catch (error) {
        console.error('Error deleting document:', error);
        res.status(500).json({ message: 'Failed to delete document.' });
    }
});

// Start the server
server.listen(PORT, () => {
    console.log(`Backend server running on http://localhost:${PORT}`);
});

io.on('connection', (socket) => {
    console.log('a user connected');
    socket.on('disconnect', () => {
        console.log('user disconnected');
    });
});
