import React, { useState, useEffect } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faFileAlt, faPlus, faFolderPlus, faUpload, faDownload, faFilePdf, faTimes } from '@fortawesome/free-solid-svg-icons';

interface Document {
  id: string;
  name: string;
  projectId: string;
}

interface Project {
  id: string;
  name: string;
  documents: string[]; // Array of document IDs
}

interface SidebarProps {
  onDocumentSelect: (documentId: string) => void;
  onNewDocument: (projectId: string, name: string) => void;
  onNewProject: (name: string) => void;
  onImportDocument: (projectId: string, name: string, content: any, fileExtension: string) => void; // Added fileExtension
  onDeleteDocument: (projectId: string, documentId: string) => void;
  currentDocumentId: string | null;
  isOpen: boolean;
  onProjectSelect: (project: Project | null) => void;
  selectedProject: Project | null;
  refreshTrigger: number; // Add refreshTrigger prop
}

const API_URL = 'http://localhost:3001';

const Sidebar: React.FC<SidebarProps> = ({ onDocumentSelect, onNewDocument, onNewProject, onImportDocument, onDeleteDocument, currentDocumentId, isOpen, onProjectSelect, selectedProject, refreshTrigger }) => {
  const [projects, setProjects] = useState<Project[]>([]);
  const [documents, setDocuments] = useState<Document[]>([]);
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  useEffect(() => {
    fetchProjects();
  }, [refreshTrigger]); // Add refreshTrigger to dependency array

  useEffect(() => {
    if (selectedProject) {
      fetchDocuments(selectedProject.id);
    } else if (projects.length > 0 && !selectedProject) {
      // Automatically select the first project if none is selected and projects are loaded
      onProjectSelect(projects[0]);
    }
  }, [selectedProject, projects, onProjectSelect, refreshTrigger]); // Add refreshTrigger to dependency array

  const fetchProjects = async () => {
    try {
      const response = await fetch(`${API_URL}/projects`);
      const data = await response.json();
      setProjects(data);
    } catch (error) {
      console.error('Error fetching projects:', error);
    }
  };

  const fetchDocuments = async (projectId: string) => {
    try {
      const response = await fetch(`${API_URL}/projects/${projectId}/documents`);
      const data = await response.json();
      setDocuments(data);
    } catch (error) {
      console.error(`Error fetching documents for project ${projectId}:`, error);
    }
  };

  const handleAddDocument = async () => {
    if (selectedProject) {
      const docName = prompt('Enter new document name:');
      if (docName) {
        onNewDocument(selectedProject.id, docName);
        // Re-fetch documents to update the list
        fetchDocuments(selectedProject.id);
      }
    } else {
      alert('Please select or create a project first.');
    }
  };

  const handleNewProject = async () => {
    const projectName = prompt('Enter new project name:');
    if (projectName) {
      onNewProject(projectName);
      // Re-fetch projects to update the list
      fetchProjects();
    }
  };

  const handleImportClick = () => {
    fileInputRef.current?.click(); // Trigger hidden file input click
  };

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file || !selectedProject) {
      alert('Please select a project and a file to import.');
      return;
    }

    const docName = file.name.split('.').slice(0, -1).join('.'); // Use filename as doc name
    const fileExtension = file.name.split('.').pop()?.toLowerCase() || ''; // Provide default empty string

    if (file.type === 'application/pdf') {
      // Handle PDF import
      const formData = new FormData();
      formData.append('pdfFile', file);

      try {
        const response = await fetch(`${API_URL}/upload-pdf/${selectedProject.id}`, {
          method: 'POST',
          body: formData,
        });
        const data = await response.json();
        if (response.ok) {
          alert(`PDF "${data.name}" imported successfully!`);
          onDocumentSelect(data.id); // Select the newly imported document
          // No need to fetchDocuments here, App.tsx will handle it via refreshTrigger
        } else {
          alert(`Error importing PDF: ${data.message}`);
        }
      } catch (error) {
        console.error('Error uploading PDF:', error);
        alert('Failed to upload PDF. Check console for details.');
      }
    } else if (file.type === 'application/json') {
      // Handle JSON import
      const reader = new FileReader();
      reader.onload = (e) => {
        try {
          const content = JSON.parse(e.target?.result as string);
          onImportDocument(selectedProject.id, docName, content, fileExtension); // Pass fileExtension
          // No need to fetchDocuments here, App.tsx will handle it via refreshTrigger
        } catch (error) {
          alert('Failed to parse file content as JSON. Please ensure it\'s a valid JSON file.');
          console.error('Error parsing imported file:', error);
        }
      };
      reader.readAsText(file);
    } else if (fileExtension === 'fountain' || fileExtension === 'fountain.txt' || fileExtension === 'txt' || file.type === 'text/plain') {
      // Handle Fountain/TXT import
      const reader = new FileReader();
      reader.onload = (e) => {
        const content = e.target?.result as string;
        onImportDocument(selectedProject.id, docName, content, fileExtension); // Pass fileExtension
        // No need to fetchDocuments here, App.tsx will handle it via refreshTrigger
      };
      reader.readAsText(file);
    } else {
      alert('Unsupported file type. Please select a PDF, JSON, TXT, or Fountain file.');
    }
  };

  return (
    <div className={`sidebar ${isOpen ? '' : 'sidebar-closed'}`}>
      <div className="sidebar-header">
        <h2>Projects</h2>
        <button onClick={handleNewProject} title="New Project">
          <FontAwesomeIcon icon={faFolderPlus} />
        </button>
      </div>

      <div className="project-selector">
        {projects.map(project => (
          <button
            key={project.id}
            className={`project-button ${selectedProject?.id === project.id ? 'active' : ''}`}
            onClick={() => onProjectSelect(project)}
          >
            {project.name}
          </button>
        ))}
      </div>

      {selectedProject && (
        <div className="project-documents">
          <h3>Project Documents ({selectedProject.name})</h3>
          <ul>
            {documents.map(doc => (
              <li
                key={doc.id}
                className={currentDocumentId === doc.id ? 'active' : ''}
              >
                <div className="document-item" onClick={() => onDocumentSelect(doc.id)}>
                  <FontAwesomeIcon icon={faFileAlt} /> {doc.name}
                </div>
                <button
                  className="delete-document-button"
                  onClick={(e) => {
                    e.stopPropagation(); // Prevent document selection when clicking delete
                    if (selectedProject) {
                      onDeleteDocument(selectedProject.id, doc.id);
                    }
                  }}
                  title="Delete Document"
                >
                  <FontAwesomeIcon icon={faTimes} />
                </button>
              </li>
            ))}
          </ul>
          <button onClick={handleAddDocument} className="add-document-button">
            <FontAwesomeIcon icon={faPlus} /> Add Document
          </button>
        </div>
      )}

      <div className="sidebar-actions">
        <input
          type="file"
          ref={fileInputRef}
          style={{ display: 'none' }}
          onChange={handleFileChange}
          accept=".json,.txt,.pdf,.fountain" // Accept JSON, TXT, PDF, or Fountain files
        />
        <button onClick={handleImportClick}><FontAwesomeIcon icon={faUpload} /> Import</button>
        <button><FontAwesomeIcon icon={faDownload} /> Export</button>
        <button><FontAwesomeIcon icon={faFilePdf} /> Quick Export (PDF)</button>
      </div>
    </div>
  );
};

export default Sidebar;
