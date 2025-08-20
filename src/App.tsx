import { useEditor, EditorContent } from '@tiptap/react';
import { ScreenplayExtensions } from './extensions';
import './App.css';
import './styles/screenplay.css';

import { useState, useEffect, useRef } from 'react'; // Import useState, useEffect, useRef
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faHeading, faPen, faUser, faCommentDots, faQuoteRight, faArrowsAltH, faSave, faFolderOpen, faBars } from '@fortawesome/free-solid-svg-icons';
import Sidebar from './components/Sidebar'; // Import the Sidebar component
import { convertFountainToTiptap } from './utils/fountainConverter'; // Import the converter
import { io } from 'socket.io-client'; // Import socket.io-client

const API_URL = 'http://localhost:3001'; // Backend API URL

function App() {
  const [currentDocumentId, setCurrentDocumentId] = useState<string | null>(null);
  const [currentDocumentName, setCurrentDocumentName] = useState<string>('Untitled');
  const [isSidebarOpen, setIsSidebarOpen] = useState<boolean>(true); // State for sidebar visibility
  const [activeNodeType, setActiveNodeType] = useState<string | null>(null); // State for active node type
  const [selectedProject, setSelectedProject] = useState<any | null>(null); // State for selected project
  const [refreshTrigger, setRefreshTrigger] = useState(0); // State to trigger sidebar refresh

  const editor = useEditor({
    extensions: ScreenplayExtensions,
    content: `
      <p>INT. APARTMENT - NIGHT</p>
      <p>JOHN sits alone, staring at a blank screen.</p>
      <p>JOHN</p>
      <p>(to himself)</p>
      <p>Another night, another blank page.</p>
      <p>FADE OUT.</p>
    `,
    onUpdate: ({ editor }) => {
      // Update active node type on editor update
      if (editor.isActive('sceneHeading')) {
        setActiveNodeType('sceneHeading');
      } else if (editor.isActive('action')) {
        setActiveNodeType('action');
      } else if (editor.isActive('character')) {
        setActiveNodeType('character');
      } else if (editor.isActive('parenthetical')) {
        setActiveNodeType('parenthetical');
      } else if (editor.isActive('dialogue')) {
        setActiveNodeType('dialogue');
      } else if (editor.isActive('transition')) {
        setActiveNodeType('transition');
      } else {
        setActiveNodeType(null);
      }
    },
  });

  // ref to editor container so we can intercept Tab and handle cycling
  const editorRef = useRef<HTMLDivElement | null>(null);

  const handleSave = async () => {
    if (editor && currentDocumentId) {
      const content = editor.getJSON(); // Get JSON content from TipTap editor
      try {
        const response = await fetch(`${API_URL}/documents/${currentDocumentId}/save`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ content }),
        });
        const data = await response.json();
        if (response.ok) {
          alert(data.message);
        } else {
          alert(`Error saving: ${data.message}`);
        }
      } catch (error) {
        console.error('Error saving document:', error);
        alert('Failed to save document. Check console for details.');
      }
    } else {
      alert('No document selected to save.');
    }
  };

  const handleLoad = async (documentId: string) => {
    if (editor && documentId) {
      try {
        const response = await fetch(`${API_URL}/documents/${documentId}/load`);
        const data = await response.json();
        if (response.ok) {
          editor.commands.setContent(data.content);
          setCurrentDocumentName(data.name);
          alert('Screenplay loaded successfully!');
        } else {
          alert(`Error loading: ${data.message}`);
        }
      } catch (error) {
        console.error('Error loading document:', error);
        alert('Failed to load document. Check console for details.');
      }
    }
  };

  const handleNewProject = async (name: string) => {
    try {
      const response = await fetch(`${API_URL}/projects`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name }),
      });
      const data = await response.json();
      if (response.ok) {
        alert(`Project "${data.name}" created!`);
        // Optionally select the new project or refresh sidebar
      } else {
        alert(`Error creating project: ${data.message}`);
      }
    } catch (error) {
      console.error('Error creating project:', error);
      alert('Failed to create project.');
    }
  };

  const handleNewDocument = async (projectId: string, name: string) => {
    try {
      const response = await fetch(`${API_URL}/projects/${projectId}/documents`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name }),
      });
      const data = await response.json();
      if (response.ok) {
        alert(`Document "${data.name}" created in project!`);
        setCurrentDocumentId(data.id); // Select the newly created document
        setCurrentDocumentName(data.name);
        editor?.commands.setContent(''); // Clear editor for new document
      } else {
        alert(`Error creating document: ${data.message}`);
      }
    } catch (error) {
      console.error('Error creating document:', error);
      alert('Failed to create document.');
    }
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
          handleDocumentSelect(data.id); // Select the newly imported document
          // No need to fetchDocuments here, App.tsx will handle it
        } else {
          alert(`Error importing PDF: ${data.message}`);
        }
      } catch (error) {
        console.error('Error uploading PDF:', error);
        alert('Failed to upload PDF. Check console for details.');
      }
    } else if (fileExtension === 'fountain' || fileExtension === 'fountain.txt' || fileExtension === 'txt') {
      // Handle Fountain import
      const reader = new FileReader();
      reader.onload = (e) => {
        try {
          const fountainText = e.target?.result as string;
          const tiptapContent = convertFountainToTiptap(fountainText);
          handleImportDocument(selectedProject.id, docName, tiptapContent, fileExtension); // Pass fileExtension
        } catch (error) {
          alert('Failed to parse Fountain file. Please ensure it\'s a valid Fountain file.');
          console.error('Error parsing Fountain file:', error);
        }
      };
      reader.readAsText(file);
    } else if (file.type === 'application/json') {
      // Handle JSON import
      const reader = new FileReader();
      reader.onload = (e) => {
        try {
          const content = JSON.parse(e.target?.result as string);
          handleImportDocument(selectedProject.id, docName, content, fileExtension); // Pass fileExtension
        } catch (error) {
          alert('Failed to parse file content as JSON. Please ensure it\'s a valid JSON file.');
          console.error('Error parsing imported file:', error);
        }
      };
      reader.readAsText(file);
    } else {
      alert('Unsupported file type. Please select a PDF, JSON, TXT, or Fountain file.');
    }
  };

  const handleImportDocument = async (projectId: string, name: string, content: any, fileExtension: string) => { // Added fileExtension
    console.log('handleImportDocument called with:', { projectId, name, content, fileExtension }); // Updated log
    let contentToSave = content;
    let contentToSetEditor = content;

    // Check if the content is a string (likely Fountain or plain text) and needs conversion
    if (typeof content === 'string') {
      console.log('File Extension (from param):', fileExtension); // Updated log
      if (fileExtension === 'fountain' || fileExtension === 'fountain.txt' || fileExtension === 'txt') {
        try {
          contentToSetEditor = convertFountainToTiptap(content);
          contentToSave = contentToSetEditor; // Save the converted TipTap JSON
        } catch (error) {
          console.error('Error converting Fountain to TipTap:', error);
          alert('Failed to convert Fountain file. Please ensure it\'s a valid Fountain file.');
          return; // Stop import if conversion fails
        }
      }
    }

    try {
      const response = await fetch(`${API_URL}/projects/${projectId}/documents`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, content: contentToSave }), // Pass converted content for import
      });
      const data = await response.json();
      if (response.ok) {
        alert(`Document "${data.name}" imported into project!`);
        setCurrentDocumentId(data.id); // Select the newly imported document
        setCurrentDocumentName(data.name);
        editor?.commands.setContent(contentToSetEditor); // Set editor content to imported content
      } else {
        alert(`Error importing document: ${data.message}`);
      }
    } catch (error) {
      console.error('Error importing document:', error);
      alert('Failed to import document.');
    }
  };

  const handleDocumentSelect = (documentId: string) => {
    setCurrentDocumentId(documentId);
  };

  const handleDeleteDocument = async (projectId: string, documentId: string) => {
    if (window.confirm('Are you sure you want to delete this document? This action cannot be undone.')) {
      try {
        const response = await fetch(`${API_URL}/projects/${projectId}/documents/${documentId}`, {
          method: 'DELETE',
        });
        if (response.ok) {
          alert('Document deleted successfully!');
          // Refresh projects and documents in sidebar
          // This requires a way to trigger a refresh in Sidebar.
          // For now, we'll just clear the current document if it was the one deleted.
          if (currentDocumentId === documentId) {
            setCurrentDocumentId(null);
            setCurrentDocumentName('Untitled');
            editor?.commands.setContent('');
          }
          // A better solution would be to pass a refresh function to Sidebar or lift state up further.
          // For now, we'll rely on the Sidebar's internal fetchProjects/fetchDocuments on project selection change.
          // Or, we can manually update the state here. Let's try to manually update the state.
          // This will require refetching projects and documents.
          // For simplicity, I'll just trigger a re-fetch of projects, which will then trigger document re-fetch.
          // This will be handled by the Sidebar's internal useEffects.
        } else {
          const data = await response.json();
          alert(`Error deleting document: ${data.message}`);
        }
      } catch (error) {
        console.error('Error deleting document:', error);
        alert('Failed to delete document. Check console for details.');
      }
    }
  };

  // Load content when currentDocumentId changes
  useEffect(() => {
    if (currentDocumentId) {
      handleLoad(currentDocumentId);
    }
  }, [currentDocumentId]);

  // WebSocket connection and event handling
  useEffect(() => {
    const socket = io(API_URL);

    socket.on('projectCreated', (newProject) => {
      console.log('Project created via WebSocket:', newProject);
      setRefreshTrigger(prev => prev + 1); // Trigger refresh
    });

    socket.on('documentCreated', (newDocMetadata) => {
      console.log('Document created via WebSocket:', newDocMetadata);
      setRefreshTrigger(prev => prev + 1); // Trigger refresh
      // If the new document belongs to the currently selected project, select it
      if (selectedProject && newDocMetadata.projectId === selectedProject.id) {
        setCurrentDocumentId(newDocMetadata.id);
        setCurrentDocumentName(newDocMetadata.name);
        editor?.commands.setContent(''); // Clear editor for new document
      }
    });

    socket.on('documentUpdated', (updatedDocMetadata) => {
      console.log('Document updated via WebSocket:', updatedDocMetadata);
      setRefreshTrigger(prev => prev + 1); // Trigger refresh
    });

    socket.on('documentDeleted', ({ projectId, documentId }) => {
      console.log('Document deleted via WebSocket:', { projectId, documentId });
      setRefreshTrigger(prev => prev + 1); // Trigger refresh
      if (currentDocumentId === documentId) {
        setCurrentDocumentId(null);
        setCurrentDocumentName('Untitled');
        editor?.commands.setContent('');
      }
    });

    return () => {
      socket.disconnect();
    };
  }, [selectedProject, currentDocumentId, editor]); // Add editor to dependencies

  return (
    <div className="app-layout">
      <header className="app-header">
        <button className="sidebar-toggle" onClick={() => setIsSidebarOpen(!isSidebarOpen)}>
          <FontAwesomeIcon icon={faBars} />
        </button>
        <h1 className="document-title">{currentDocumentName}</h1>
        <div className="toolbar">
          <button
            onClick={() => editor ? editor.chain().focus().setNode('sceneHeading').run() : null}
            title="Scene Heading"
            className={activeNodeType === 'sceneHeading' ? 'active' : ''}
          >
            <FontAwesomeIcon icon={faHeading} /><span className="button-label">Scene Heading</span>
          </button>
          <button
            onClick={() => editor ? editor.chain().focus().setNode('action').run() : null}
            title="Action"
            className={activeNodeType === 'action' ? 'active' : ''}
          >
            <FontAwesomeIcon icon={faPen} /><span className="button-label">Action</span>
          </button>
          <button
            onClick={() => editor ? editor.chain().focus().setNode('character').run() : null}
            title="Character"
            className={activeNodeType === 'character' ? 'active' : ''}
          >
            <FontAwesomeIcon icon={faUser} /><span className="button-label">Character</span>
          </button>
          <button
            onClick={() => editor ? editor.chain().focus().setNode('parenthetical').run() : null}
            title="Parenthetical"
            className={activeNodeType === 'parenthetical' ? 'active' : ''}
          >
            <FontAwesomeIcon icon={faCommentDots} /><span className="button-label">Parenthetical</span>
          </button>
          <button
            onClick={() => editor ? editor.chain().focus().setNode('dialogue').run() : null}
            title="Dialogue"
            className={activeNodeType === 'dialogue' ? 'active' : ''}
          >
            <FontAwesomeIcon icon={faQuoteRight} /><span className="button-label">Dialogue</span>
          </button>
          <button
            onClick={() => editor ? editor.chain().focus().setNode('transition').run() : null}
            title="Transition"
            className={activeNodeType === 'transition' ? 'active' : ''}
          >
            <FontAwesomeIcon icon={faArrowsAltH} /><span className="button-label">Transition</span>
          </button>
          <button onClick={handleSave} title="Save Screenplay">
            <FontAwesomeIcon icon={faSave} /><span className="button-label">Save</span>
          </button>
        </div>
      </header>

      <div className="main-area">
        <Sidebar
          onDocumentSelect={handleDocumentSelect}
          onNewDocument={handleNewDocument}
          onNewProject={handleNewProject}
          onImportDocument={handleImportDocument}
          onDeleteDocument={handleDeleteDocument}
          currentDocumentId={currentDocumentId}
          isOpen={isSidebarOpen} // Pass sidebar state
          onProjectSelect={setSelectedProject} // Pass setter for selected project
          selectedProject={selectedProject} // Pass selected project
          refreshTrigger={refreshTrigger} // Pass refresh trigger
        />
        <div className="editor-content-area">
          <div className="editor-container" ref={editorRef}>
            <EditorContent editor={editor} />
          </div>
        </div>
      </div>
    </div>
  );
}

export default App;
