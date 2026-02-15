import React, { useState, useEffect } from "react";
import "./App.css";

const API_BASE_URL = 'http://localhost:5000/api';

function App() {
  const [user, setUser] = useState(null);              // Logged in user info
  const [showLoginModal, setShowLoginModal] = useState(false); // Show/hide login popup
  const [loginForm, setLoginForm] = useState({ fullName: "", email: "" }); // Login form data
  const [loading, setLoading] = useState(false);       // Loading spinner status
  const [initialLoad, setInitialLoad] = useState(true); // First time loading?
  const [previewError, setPreviewError] = useState(false); // Track if preview failed

  // Navigation
  const [activePage, setActivePage] = useState("home"); // Current page (home/subjects/resources)
  const [showSubjects, setShowSubjects] = useState(false); // Show subjects menu?

  // Data
  const [subjects, setSubjects] = useState([]);        // List of all subjects
  const [resources, setResources] = useState([]);      // List of all resources
  const [selectedSubject, setSelectedSubject] = useState(null); // Currently viewed subject
  const [subjectResources, setSubjectResources] = useState([]); // Resources for selected subject

  // Modal visibility
  const [showAddSubjectModal, setShowAddSubjectModal] = useState(false);
  const [showAddResourceModal, setShowAddResourceModal] = useState(false);
  const [showResourceDetailModal, setShowResourceDetailModal] = useState(false);
  const [selectedResource, setSelectedResource] = useState(null);
  
  //Forms for adding new items
  const [newSubject, setNewSubject] = useState({
    name: "", code: "", description: "",
    color: `color-${Math.floor(Math.random() * 5) + 1}`
  });// New subject form data

  const [newResource, setNewResource] = useState({
    subjectId: "", title: "", type: "PDF", file: null, fileName: "", description: "", url: ""
  });// New resource form data

  //Check if User is Already Logged In (Runs when app starts)
  useEffect(() => {
    const checkUser = async () => {
      const savedUser = localStorage.getItem('currentUser');
      if (savedUser) {
        try {
          const userData = JSON.parse(savedUser);
          setUser(userData);
          await fetchSharedData(userData.id);
        } catch (error) {
          setShowLoginModal(true);
        }
      } else {
        setShowLoginModal(true);
      }
      setInitialLoad(false);
    };
    checkUser();
  }, []);

  const fetchSharedData = async (userId) => {
    if (!userId) return;
    try {
      setLoading(true);
      const [subRes, resRes] = await Promise.all([
        fetch(`${API_BASE_URL}/subjects`, { headers: { 'user-id': userId } }),
        fetch(`${API_BASE_URL}/resources`, { headers: { 'user-id': userId } })
      ]);
      
      const subjectsData = await subRes.json();
      const resourcesData = await resRes.json();
      
      if (subjectsData.success) setSubjects(subjectsData.data || []);
      if (resourcesData.success) setResources(resourcesData.data || []);
    } catch (error) {
      console.error('Error fetching data:', error);
    } finally {
      setLoading(false);
    }
  };

  // Send name/email to server If OK, save user and show main app
  const handleLogin = async (e) => {
    e.preventDefault();
    if (!loginForm.fullName || !loginForm.email) {
      return alert("Please enter your full name and email");
    }
    try {
      setLoading(true);
      const res = await fetch(`${API_BASE_URL}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(loginForm)
      });
      const data = await res.json();
      if (data.success) {
        localStorage.setItem('currentUser', JSON.stringify(data.data));
        setUser(data.data);
        setShowLoginModal(false);
        await fetchSharedData(data.data.id);
        setLoginForm({ fullName: "", email: "" });
      }
    } catch (error) {
      alert('Error connecting to server');
    } finally {
      setLoading(false);
    }
  };

  const handleLogout = () => {
    if (window.confirm("Are you sure you want to logout?")) {
      localStorage.removeItem('currentUser');
      // set default values
      setUser(null);
      setShowLoginModal(true);
      setSubjects([]);
      setResources([]);
      setSelectedSubject(null);
      setActivePage("home");
    }
  };

  // CORRECTED: Handle Add Resource with FormData for file upload
  const handleAddResource = async () => {
    if (!newResource.title || !newResource.subjectId || !newResource.file) {
      return alert("Please fill all required fields (title, subject, and file)");
    }
    try {
      setLoading(true);
      
      // Create FormData object for file upload
      const formData = new FormData();
      formData.append('subjectId', newResource.subjectId);
      formData.append('title', newResource.title);
      formData.append('type', newResource.type);
      formData.append('description', newResource.description || '');
      formData.append('userId', user.id);
      formData.append('file', newResource.file);

      const res = await fetch(`${API_BASE_URL}/resources`, {
        method: 'POST',
        headers: {
          'user-id': user.id
          // Don't set Content-Type header, let browser set it with boundary
        },
        body: formData
      });

      const data = await res.json();
      if (data.success) {
        setResources([...resources, data.data]);
        if (selectedSubject && parseInt(data.data.subjectId) === parseInt(selectedSubject.id)) {
          setSubjectResources([...subjectResources, data.data]);
        }
        // Reset form
        setNewResource({ 
          subjectId: "", 
          title: "", 
          type: "PDF", 
          file: null, 
          fileName: "", 
          description: "", 
          url: "" 
        });
        setShowAddResourceModal(false);
        alert("✅ Resource added successfully!");
      } else {
        alert("❌ Error adding resource: " + (data.message || "Unknown error"));
      }
    } catch (error) {
      console.error('Error:', error);
      alert("❌ Error connecting to server");
    } finally {
      setLoading(false);
    }
  };

  // Send new subject to server
  const handleAddSubject = async () => {
    if (!newSubject.name || !newSubject.code) {
      return alert("Please fill all required fields (name and code)");
    }
    try {
      setLoading(true);
      //Send data to server
      const res = await fetch(`${API_BASE_URL}/subjects`, {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json', 
          'user-id': user.id 
        },
        body: JSON.stringify({ 
          userId: user.id, 
          ...newSubject 
        })
      });

      const data = await res.json();
      if (data.success) {
        setSubjects([...subjects, data.data]);
        setNewSubject({ 
          name: "", 
          code: "", 
          description: "", 
          color: `color-${Math.floor(Math.random() * 5) + 1}` 
        });
        setShowAddSubjectModal(false);
        alert("✅ Subject added successfully!");
      }
    } catch (error) {
      console.error('Error:', error);
      alert("❌ Error adding subject");
    } finally {
      setLoading(false);
    }
  };

  const openSubject = (subject) => {
    setSelectedSubject(subject);
    setSubjectResources(resources.filter(r => Number(r.subjectId) === Number(subject.id)));
    setActivePage("subject-detail");
  };

  const handleFileChange = (e) => {
    const file = e.target.files[0];
    if (file) {
      let type = "PDF";
      if (file.type.includes('video')) type = "Video";
      else if (file.type.includes('image')) type = "Image";
      else if (file.type.includes('word') || file.name.match(/\.docx?$/)) type = "Word";
      
      setNewResource({
        ...newResource,
        file, 
        fileName: file.name,
        url: URL.createObjectURL(file), 
        type
      });
    }
  };

  // Function to get file preview URL
  const getFilePreviewUrl = (resourceId) => {
    return `${API_BASE_URL}/resources/${resourceId}/view`;
  };

  // Function to get file download URL
  const getFileDownloadUrl = (resourceId) => {
    return `${API_BASE_URL}/resources/${resourceId}/download`;
  };

  // Handle preview error
  const handlePreviewError = () => {
    setPreviewError(true);
  };

  // Reset preview error when changing resource
  useEffect(() => {
    setPreviewError(false);
  }, [selectedResource]);

  // Render file preview based on resource type
  const renderFilePreview = (resource) => {
    if (!resource) return null;

    const previewUrl = getFilePreviewUrl(resource.id);

    // If preview failed, show download option only
    if (previewError) {
      return (
        <div className="file-preview-error">
          <i className="fas fa-exclamation-triangle" style={{ fontSize: '48px', color: '#ffc107', marginBottom: '10px' }}></i>
          <p>Preview unavailable. Please download the file to view it.</p>
          <a 
            href={getFileDownloadUrl(resource.id)} 
            className="btn btn-primary"
            download
          >
            <i className="fas fa-download"></i> Download File
          </a>
        </div>
      );
    }

    switch (resource.type) {
      case 'PDF':
        return (
          <div className="file-preview">
            <iframe 
              src={previewUrl}
              title={resource.title}
              width="100%"
              height="500px"
              style={{ border: '1px solid #ddd', borderRadius: '4px' }}
              onError={handlePreviewError}
            />
          </div>
        );
      

      
      case 'Word':
        return (
          <div className="file-preview word-preview">
            <div className="word-preview-message">
              <i className="fas fa-file-word" style={{ fontSize: '48px', color: '#2b5797', marginBottom: '10px' }}></i>
              <p>Word documents cannot be previewed directly.</p>
              <a 
                href={getFileDownloadUrl(resource.id)} 
                className="btn btn-primary"
                download
              >
                <i className="fas fa-download"></i> Download to View
              </a>
            </div>
          </div>
        );
      
      default:
        return (
          <div className="file-preview default-preview">
            <div className="default-preview-message">
              <i className="fas fa-file" style={{ fontSize: '48px', color: '#666', marginBottom: '10px' }}></i>
              <p>Preview not available for this file type.</p>
              <a 
                href={getFileDownloadUrl(resource.id)} 
                className="btn btn-primary"
                download
              >
                <i className="fas fa-download"></i> Download File
              </a>
            </div>
          </div>
        );
    }
  };

  if (initialLoad) {
    return (
      <div className="login-container">
        <div className="login-card" style={{ textAlign: 'center' }}>
          <i className="fas fa-spinner fa-spin" style={{ fontSize: '3rem', color: '#4361ee' }}></i>
          <p style={{ marginTop: '1rem' }}>Loading...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="login-container">
        <div className="login-card">
          <div className="login-header">
            <i className="fas fa-graduation-cap login-logo"></i>
            <h1>StudrzHub</h1>
            <p>Welcome! Please log in to continue</p>
          </div>
          <form onSubmit={handleLogin}>
            <div className="form-group">
              <label>Full Name</label>
              <input type="text" placeholder="e.g., Emma Harhouri"
                value={loginForm.fullName}
                onChange={(e) => setLoginForm({...loginForm, fullName: e.target.value})}
                disabled={loading}
              />
            </div>
            <div className="form-group">
              <label>Email Address</label>
              <input type="email" placeholder="e.g., emma@university.edu"
                value={loginForm.email}
                onChange={(e) => setLoginForm({...loginForm, email: e.target.value})}
                disabled={loading}
              />
            </div>
            <button type="submit" className="btn btn-primary btn-block" disabled={loading}>
              {loading ? <><i className="fas fa-spinner fa-spin"></i> Logging in...</> : <><i className="fas fa-sign-in-alt"></i> Login</>}
            </button>
          </form>
        </div>
      </div>
    );
  }

  const stats = {
    subjects: subjects.length,
    resources: resources.length,
    videos: resources.filter(r => r.type === "Video").length
  };

  return (
    <div className="app">
      <div className="sidebar">
        <div className="sidebar-header">
          <div className="logo">
            <i className="fas fa-graduation-cap logo-icon"></i>
            <span className="logo-text">StudrzHub</span>
          </div>
        </div>

        <div className="nav-menu">
          <div className={`nav-item ${activePage === "home" ? "active" : ""}`}
            onClick={() => { setActivePage("home"); setSelectedSubject(null); }}>
            <div className="nav-item-content">
              <i className="fas fa-home nav-icon"></i>
              <span className="nav-text">Home</span>
            </div>
          </div>

          <div className="nav-item has-submenu">
            <div className="nav-item-content" onClick={() => setShowSubjects(!showSubjects)}>
              <i className="fas fa-book nav-icon"></i>
              <span className="nav-text">Subjects</span>
              <span className="subject-count">{subjects.length}</span>
              <i className={`fas fa-chevron-${showSubjects ? 'down' : 'right'} submenu-icon`}></i>
            </div>
            
            {showSubjects && (
              <div className="submenu">
                <div className="submenu-item" onClick={() => { setActivePage("subjects"); setSelectedSubject(null); setShowSubjects(false); }}>
                  <i className="fas fa-layer-group"></i> All Subjects
                </div>
                {subjects.map(subject => (
                  <div key={subject.id} className="submenu-item" onClick={() => { openSubject(subject); setShowSubjects(false); }}>
                    <div className={`submenu-dot ${subject.color}`}></div>
                    <span>{subject.name}</span>
                  </div>
                ))}
                <div className="submenu-item add-new" onClick={() => { setShowAddSubjectModal(true); setShowSubjects(false); }}>
                  <i className="fas fa-plus-circle"></i> Add Subject
                </div>
              </div>
            )}
          </div>

          <div className={`nav-item ${activePage === "resources" ? "active" : ""}`}
            onClick={() => { setActivePage("resources"); setSelectedSubject(null); }}>
            <div className="nav-item-content">
              <i className="fas fa-folder nav-icon"></i>
              <span className="nav-text">All Resources</span>
              <span className="subject-count">{resources.length}</span>
            </div>
          </div>
        </div>

        <div className="sidebar-footer">
          <div className="nav-item" onClick={handleLogout}>
            <div className="nav-item-content">
              <i className="fas fa-sign-out-alt nav-icon"></i>
              <span className="nav-text">Logout</span>
            </div>
          </div>
        </div>
      </div>

      <div className="main-content">
        <div className="header">
          <h1 className="page-title">
            {loading && <i className="fas fa-spinner fa-spin" style={{ marginRight: '10px' }}></i>}
            {activePage === "home" && `Welcome, ${user.fullName.split(' ')[0]}!`}
            {activePage === "subjects" && "All Subjects"}
            {activePage === "resources" && "All Resources"}
            {activePage === "subject-detail" && selectedSubject?.name}
          </h1>
          
          <div className="user-profile" onClick={handleLogout} style={{ cursor: 'pointer' }}>
            <div className="avatar" title="Click to logout">{user.initials}</div>
            <div className="user-info">
              <div className="user-name">{user.fullName}</div>
              <div className="user-role">{user.email}</div>
            </div>
          </div>
        </div>

        {activePage === "home" && (
          <div className="home-page">
            <div className="welcome-section">
              <h2>Welcome back, {user.fullName}!</h2>
              <p>The community has <strong>{stats.subjects} subjects</strong> with <strong>{stats.resources} resources</strong>.</p>
            </div>

            <div className="quick-stats">
              <div className="stat-card"><div className="stat-icon color-1"><i className="fas fa-book"></i></div><div className="stat-info"><h3>{stats.subjects}</h3><p>Total Subjects</p></div></div>
              <div className="stat-card"><div className="stat-icon color-2"><i className="fas fa-file-alt"></i></div><div className="stat-info"><h3>{stats.resources}</h3><p>Total Resources</p></div></div>
              <div className="stat-card"><div className="stat-icon color-3"><i className="fas fa-video"></i></div><div className="stat-info"><h3>{stats.videos}</h3><p>Videos</p></div></div>
            </div>

            <h2>Recent Subjects</h2>
            <div className="subjects-grid">
              {subjects.slice(0, 3).map(subject => (
                <div key={subject.id} className="subject-card" onClick={() => openSubject(subject)}>
                  <div className={`subject-icon ${subject.color}`}><i className="fas fa-book"></i></div>
                  <h3>{subject.name}</h3>
                  <p>{subject.code}</p>
                </div>
              ))}
            </div>
          </div>
        )}

        {activePage === "subjects" && (
          <div className="subjects-page">
            <div className="page-header">
              <h2>All Subjects ({subjects.length})</h2>
              <button className="btn btn-primary" onClick={() => setShowAddSubjectModal(true)}>
                <i className="fas fa-plus"></i> Add Subject
              </button>
            </div>

            <div className="subjects-grid">
              {subjects.map(subject => (
                <div key={subject.id} className="subject-card" onClick={() => openSubject(subject)}>
                  <div className={`subject-icon ${subject.color}`}><i className="fas fa-book"></i></div>
                  <h3>{subject.name}</h3>
                  <p>{subject.code}</p>
                  <p className="subject-description">{subject.description}</p>
                </div>
              ))}
            </div>
          </div>
        )}

        {activePage === "subject-detail" && selectedSubject && (
          <div className="subject-detail-page">
            <div className="page-header">
              <div>
                <h2>{selectedSubject.name} - Resources</h2>
              </div>
              <button className="btn btn-primary" onClick={() => {
                setNewResource({...newResource, subjectId: selectedSubject.id});
                setShowAddResourceModal(true);
              }}>
                <i className="fas fa-plus"></i> Add Resource
              </button>
            </div>

            {subjectResources.length > 0 ? (
              <div className="resources-grid">
                {subjectResources.map(resource => (
                  <div key={resource.id} className="resource-card" onClick={() => {
                    setSelectedResource(resource);
                    setShowResourceDetailModal(true);
                  }}>
                    <div className="resource-card-header">
                      <div className={`resource-type-badge ${resource.color || (resource.type === 'Video' ? 'video-color' : 'pdf-color')}`}>
                        <i className={resource.type === 'Video' ? 'fas fa-video' : resource.type === 'Image' ? 'fas fa-image' : 'fas fa-file-pdf'}></i>
                        <span>{resource.type}</span>
                      </div>
                    </div>
                    <h3 className="resource-title">{resource.title}</h3>
                    <p className="resource-meta">
                      <span>{resource.file_name || resource.fileName}</span> • {resource.file_size || resource.fileSize}
                    </p>
                  </div>
                ))}
              </div>
            ) : (
              <div className="empty-state"><p>No resources yet. Be the first to add a resource!</p></div>
            )}
          </div>
        )}

        {activePage === "resources" && (
          <div className="resources-page">
            <div className="page-header">
              <h2>All Resources ({resources.length})</h2>
              <button className="btn btn-primary" onClick={() => setShowAddResourceModal(true)}>
                <i className="fas fa-plus"></i> Add Resource
              </button>
            </div>

            <div className="resources-grid">
              {resources.map(resource => (
                <div key={resource.id} className="resource-card" onClick={() => {
                  setSelectedResource(resource);
                  setShowResourceDetailModal(true);
                }}>
                  <div className="resource-card-header">
                    <div className={`resource-type-badge ${resource.color || (resource.type === 'Video' ? 'video-color' : resource.type === 'Image' ? 'image-color' : 'pdf-color')}`}>
                      <i className={resource.type === 'Video' ? 'fas fa-video' : resource.type === 'Image' ? 'fas fa-image' : 'fas fa-file-pdf'}></i>
                      <span>{resource.type}</span>
                    </div>
                    <span className="resource-subject">{resource.subject_name}</span>
                  </div>
                  <h3 className="resource-title">{resource.title}</h3>
                  <p className="resource-meta">
                    <span>{resource.file_name || resource.fileName}</span> • {resource.file_size || resource.fileSize}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      <div className="add-resource-btn" onClick={() => setShowAddResourceModal(true)}>
        <i className="fas fa-plus"></i>
      </div>

      {showAddSubjectModal && (
        <div className="modal-overlay" onClick={() => setShowAddSubjectModal(false)}>
          <div className="modal" onClick={e => e.stopPropagation()}>
            <h2>Add New Subject</h2>
            <div className="form-group">
              <label>Subject Name</label>
              <input type="text" placeholder="e.g., Mathematics"
                value={newSubject.name}
                onChange={(e) => setNewSubject({...newSubject, name: e.target.value})}
              />
            </div>
            <div className="form-group">
              <label>Subject Code</label>
              <input type="text" placeholder="e.g., MATH101"
                value={newSubject.code}
                onChange={(e) => setNewSubject({...newSubject, code: e.target.value})}
              />
            </div>
            <div className="form-group">
              <label>Description</label>
              <textarea placeholder="Description..."
                value={newSubject.description}
                onChange={(e) => setNewSubject({...newSubject, description: e.target.value})}
              />
            </div>
            <div className="modal-actions">
              <button className="btn btn-secondary" onClick={() => setShowAddSubjectModal(false)}>Cancel</button>
              <button className="btn btn-primary" onClick={handleAddSubject} disabled={loading}>
                {loading ? 'Adding...' : 'Add Subject'}
              </button>
            </div>
          </div>
        </div>
      )}

      {showAddResourceModal && (
        <div className="modal-overlay" onClick={() => setShowAddResourceModal(false)}>
          <div className="modal modal-large" onClick={e => e.stopPropagation()}>
            <h2>Add New Resource</h2>
            <div className="form-group">
              <label>Select Subject</label>
              <select value={newResource.subjectId}
                onChange={(e) => setNewResource({...newResource, subjectId: e.target.value})}>
                <option value="">Choose a subject</option>
                {subjects.map(subject => (
                  <option key={subject.id} value={subject.id}>{subject.name} ({subject.code})</option>
                ))}
              </select>
            </div>
            <div className="form-group">
              <label>Resource Title</label>
              <input type="text" placeholder="e.g., Course Notes"
                value={newResource.title}
                onChange={(e) => setNewResource({...newResource, title: e.target.value})}
              />
            </div>
            <div className="form-group">
              <label>File</label>
              <div className="file-input-wrapper">
                <input type="file" id="fileInput" onChange={handleFileChange} />
                <label htmlFor="fileInput" className="btn btn-outline"><i className="fas fa-folder-open"></i> Browse...</label>
              </div>
              {newResource.fileName && <p className="file-name">Selected: {newResource.fileName}</p>}
            </div>
            <div className="form-group">
              <label>Description (optional)</label>
              <textarea placeholder="Description..."
                value={newResource.description}
                onChange={(e) => setNewResource({...newResource, description: e.target.value})}
              />
            </div>
            <div className="modal-actions">
              <button className="btn btn-secondary" onClick={() => setShowAddResourceModal(false)}>Cancel</button>
              <button className="btn btn-primary" onClick={handleAddResource} disabled={loading}>
                {loading ? 'Adding...' : 'Add Resource'}
              </button>
            </div>
          </div>
        </div>
      )}

      {showResourceDetailModal && selectedResource && (
        <div className="modal-overlay" onClick={() => setShowResourceDetailModal(false)}>
          <div className="modal modal-large" onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <h2>{selectedResource.title}</h2>
              <button className="modal-close" onClick={() => setShowResourceDetailModal(false)}>
                <i className="fas fa-times"></i>
              </button>
            </div>
            
            <div className="resource-detail-info">
              <div className="resource-metadata">
                <p><strong>Subject:</strong> {selectedResource.subject_name}</p>
                <p><strong>Type:</strong> {selectedResource.type}</p>
                <p><strong>File:</strong> {selectedResource.file_name || selectedResource.fileName}</p>
                <p><strong>Size:</strong> {selectedResource.file_size || selectedResource.fileSize}</p>
                <p><strong>Added by:</strong> {selectedResource.created_by_name}</p>
                {selectedResource.description && <p><strong>Description:</strong> {selectedResource.description}</p>}
              </div>
            </div>

            {/* File Preview Section - Clean version without ugly error boxes */}
            <div className="file-preview-section">
              <h3>File Preview</h3>
              {renderFilePreview(selectedResource)}
            </div>
            
            <div className="modal-actions">
              <a 
                href={getFileDownloadUrl(selectedResource.id)} 
                className="btn btn-primary"
                target="_blank"
                rel="noopener noreferrer"
                download
              >
                <i className="fas fa-download"></i> Download
              </a>
              <button className="btn btn-secondary" onClick={() => setShowResourceDetailModal(false)}>
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;